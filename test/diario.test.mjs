import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { abriuPr } from "../skills/registrar-aprendizado/scripts/diario.mjs";

const SCRIPT = resolve("skills/registrar-aprendizado/scripts/diario.mjs");
const GUARD = resolve("skills/setup-quality-gate/templates/.claude/hooks/guard.mjs");
const DIARIO = "docs/forja/diario.md";
// HOME vazio: as skills instaladas no computador de quem roda não podem mudar o resultado.
const HOME = mkdtempSync(join(tmpdir(), "forja-home-"));
const env = { ...process.env, HOME, USERPROFILE: HOME };
delete env.CLAUDE_PROJECT_DIR;

function repo() {
  const d = mkdtempSync(join(tmpdir(), "forja-diario-"));
  const git = (...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  git("init", "-q", "-b", "main"); git("config", "user.name", "Ana"); git("config", "user.email", "ana@exemplo.test");
  const grava = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  const commit = (m, arquivos = {}) => { for (const [f, t] of Object.entries(arquivos)) grava(f, t); git("add", "-A"); git("commit", "-qm", m); };
  const roda = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: d, env, encoding: "utf8" });
  const diario = () => (existsSync(join(d, DIARIO)) ? readFileSync(join(d, DIARIO), "utf8") : "");
  commit("chore: inicio", { "src/a.ts": "1", "src/a.test.ts": "test('um', () => {})\ntest('dois', () => {})\n" });
  return { d, git, grava, commit, roda, diario };
}
const comSkill = (d) => cpSync("skills/registrar-aprendizado", join(d, ".claude/skills/registrar-aprendizado"), { recursive: true });

test("anotar cria o diário e não deixa o texto quebrar a tabela", () => {
  const r = repo();
  assert.equal(r.roda("anotar", "--skill", "spec", "--tipo", "atrapalhou", "--o-que", "pediu | sim\nde novo", "--feito", "segui").status, 0);
  assert.match(r.diario(), /\| main \| spec \| atrapalhou \| pediu \/ sim de novo \| segui \| IA \|\n$/);
});

test("anotar recusa dado pessoal, segredo e tipo desconhecido, sem gravar", () => {
  const r = repo();
  for (const t of ["mande para ana@empresa.com", "cpf 123.456.789-09", "ligue (11) 91234-5678", "usei ghp_abcdefghijklmnop", "senha: abc123"])
    assert.equal(r.roda("anotar", "--skill", "spec", "--tipo", "falhou", "--o-que", t).status, 2, t);
  assert.equal(r.roda("anotar", "--skill", "spec", "--tipo", "xis", "--o-que", "a").status, 2);
  assert.equal(r.diario(), "");
});

test("conferir: branch certa não anota nada", () => {
  const r = repo();
  r.git("checkout", "-qb", "feat/x");
  r.commit("feat(x): soma", { "src/b.ts": "1", "src/b.test.ts": "it('soma', () => {})\n" });
  const s = r.roda("conferir");
  assert.equal(s.status, 0, s.stderr);
  assert.doesNotMatch(s.stdout, /❌/);
  assert.equal(r.diario(), "");
});

test("conferir acha código sem teste, spec ausente, título fora do padrão e IA como coautora, uma vez por branch", () => {
  const r = repo();
  r.commit("chore: skills", { ".claude/skills/spec/SKILL.md": "x" });
  r.git("checkout", "-qb", "feat/y");
  r.commit("feat: tela", { "src/c.ts": "1" });
  r.commit("arrumei\n\nCo-Authored-By: Claude <noreply@anthropic.com>", { "src/c.ts": "2" });
  r.roda("conferir"); r.roda("conferir");
  const linhas = r.diario().split("\n").filter((l) => l.endsWith("| script |"));
  assert.equal(linhas.length, 4, r.diario());
  for (const t of ["Código mudou sem nenhum teste", "sem spec", "fora do padrão", "IA como autora"]) assert.ok(linhas.some((l) => l.includes(t)), t);
});

test("arquivar uma spec antiga não vale como spec da funcionalidade nova", () => {
  const r = repo();
  r.commit("chore: skills", { ".claude/skills/spec/SKILL.md": "x", "openspec/changes/velha/proposal.md": "velha" });
  r.git("checkout", "-qb", "feat/w");
  mkdirSync(join(r.d, "openspec/changes/archive"), { recursive: true });
  r.git("mv", "openspec/changes/velha", "openspec/changes/archive/velha");
  r.commit("feat: w", { "src/w.ts": "1", "src/w.test.ts": "it('w', () => {})\n" });
  assert.match(r.roda("conferir").stdout, /❌ Funcionalidade nova sem spec \(0 spec/);
  r.commit("docs(spec): w", { "openspec/changes/nova/proposal.md": "nova" });
  assert.match(r.roda("conferir").stdout, /✅ 1 spec\(s\) para 1 commit/);
});

test("conferir acha teste que sumiu, mesmo com outro no lugar, e teste pulado", () => {
  const r = repo();
  r.git("checkout", "-qb", "fix/z");
  r.commit("fix: a", { "src/a.ts": "2", "src/a.test.ts": "test.skip('novo', () => {})\n" });
  const s = r.roda("conferir").stdout;
  assert.match(s, /menos testes do que começou \(2 a menos\)/);
  assert.match(s, /pulado ou com \.only/);
});

test("conferir sem branch de origem avisa e sai com erro", () => {
  const r = repo();
  const s = r.roda("conferir", "--base", "nao-existe");
  assert.equal(s.status, 2);
  assert.match(s.stdout, /--base/);
});

test("relatório junta os repetidos de vários projetos, com o mais espalhado em cima", () => {
  const a = repo(), b = repo();
  const anota = (r, o, tipo = "nao-cobre") => r.roda("anotar", "--skill", "spec", "--tipo", tipo, "--o-que", o);
  anota(a, "Só aqui"); anota(a, "Só aqui"); anota(a, "Só aqui"); anota(a, "Nos dois."); anota(b, "nos dois"); anota(b, "Foi bem", "funcionou");
  const s = a.roda("relatorio", a.d, b.d).stdout;
  assert.match(s, /6 anotação\(ões\), 3 assunto/);
  assert.ok(s.indexOf("| 2 | `spec` | nao-cobre | Nos dois") < s.indexOf("| 3 | `spec` | nao-cobre | Só aqui"), s);
  assert.ok(s.indexOf("## O que funcionou") > s.indexOf("Só aqui"));
});

test("o gancho só reconhece abertura de PR", () => {
  const bash = (command) => abriuPr({ tool_name: "Bash", tool_input: { command } });
  for (const c of ["gh pr create --fill", "git push && gh pr create", "gh api repos/a/b/pulls -f title=x -f head=y", "gh api -X POST 'repos/a/b/pulls' --input p.json"]) assert.ok(bash(c), c);
  for (const c of ["gh pr view 1", "gh api repos/a/b/pulls", "gh api repos/a/b/pulls/3 -X PATCH -f body=x", "gh api repos/a/b/pulls/3/merge -X PUT -f m=x", "gh api -X GET repos/a/b/pulls -f state=all"]) assert.ok(!bash(c), c);
  assert.ok(abriuPr({ tool_name: "mcp__github__create_pull_request" }));
});

test("o gancho devolve a conferência para a IA, e fica quieto sem diário ou com entrada ruim", () => {
  const r = repo();
  r.git("checkout", "-qb", "feat/g");
  r.commit("feat: g", { "src/g.ts": "1" });
  const gancho = (input) => spawnSync(process.execPath, [SCRIPT, "gancho"], { cwd: r.d, env, encoding: "utf8", input });
  const pr = JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh pr create" }, cwd: r.d });
  assert.equal(gancho(pr).stdout, "");
  r.grava(DIARIO, "# Diário\n");
  const saida = JSON.parse(gancho(pr).stdout).hookSpecificOutput;
  assert.equal(saida.hookEventName, "PostToolUse");
  assert.match(saida.additionalContext, /Código mudou sem nenhum teste/);
  const ruim = gancho("não é json");
  assert.equal(ruim.status + ruim.stdout + ruim.stderr, "0");
});

test("instalar preserva o que já existe, liga o gancho uma vez e funciona de ponta a ponta", () => {
  const r = repo();
  comSkill(r.d);
  r.grava("CLAUDE.md", "# Regras\n\nminha regra\n");
  r.grava(".claude/settings.json", JSON.stringify({ permissions: { deny: ["Read(./.env)"] }, hooks: { PostToolUse: [{ matcher: "Edit", hooks: [] }] } }));
  assert.equal(r.roda("instalar").status, 0);
  const antes = readFileSync(join(r.d, "CLAUDE.md"), "utf8");
  assert.match(r.roda("instalar").stdout, /já estava ligado/);
  const cfg = JSON.parse(readFileSync(join(r.d, ".claude/settings.json"), "utf8"));
  assert.deepEqual(cfg.permissions.deny, ["Read(./.env)"]);
  assert.equal(cfg.hooks.PostToolUse.length, 2);
  assert.ok(antes.startsWith("# Regras\n\nminha regra\n"));
  assert.equal(readFileSync(join(r.d, "CLAUDE.md"), "utf8"), antes);
  assert.ok(!existsSync(join(r.d, "AGENTS.md")));
});

test("instalar para antes de gravar se o settings.json está quebrado", () => {
  const r = repo();
  comSkill(r.d);
  r.grava(".claude/settings.json", "{ quebrado");
  assert.equal(r.roda("instalar").status, 2);
  assert.equal(readFileSync(join(r.d, ".claude/settings.json"), "utf8"), "{ quebrado");
  assert.ok(!existsSync(join(r.d, DIARIO)) && !existsSync(join(r.d, "CLAUDE.md")));
});

test("forja init liga o diário, menos com --sem-diario ou --simular", () => {
  const init = (...a) => { const r = repo(); const s = spawnSync(process.execPath, [resolve("bin/forja.mjs"), "init", "--blocos", "rotina", ...a], { cwd: r.d, env, encoding: "utf8" }); assert.equal(s.status, 0, s.stderr); return r; };
  const r = init();
  for (const f of [DIARIO, "CLAUDE.md", "AGENTS.md", ".claude/settings.json"]) assert.ok(existsSync(join(r.d, f)), f);
  assert.match(readFileSync(join(r.d, "AGENTS.md"), "utf8"), /node \.agents\/skills\/registrar-aprendizado/);
  for (const a of ["--sem-diario", "--simular"]) assert.ok(!existsSync(join(init(a).d, DIARIO)), a);
});

test("o guard anota o que barrou, sem o comando, e barra igual sem diário", () => {
  const r = repo();
  const guard = () => spawnSync(process.execPath, [GUARD], { cwd: r.d, env: { ...env, CLAUDE_PROJECT_DIR: r.d }, encoding: "utf8", input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh pr merge 7 --body 'cliente fulano'" } }) });
  assert.equal(guard().status, 2);
  assert.equal(r.diario(), "");
  r.grava(DIARIO, "# Diário\n");
  assert.equal(guard().status, 2);
  assert.match(r.diario(), /travou \| merge é feito só pelo robô de merge \| Barrado \| guard \|/);
  assert.doesNotMatch(r.diario(), /fulano/);
});

test("fuga que já tinha acontecido vira pergunta, mesmo com a branch de mesmo nome, até o usuário aceitar", () => {
  const r = repo();
  const pr = () => JSON.parse(spawnSync(process.execPath, [SCRIPT, "gancho"], { cwd: r.d, env, encoding: "utf8", input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh pr create" }, cwd: r.d }) }).stdout).hookSpecificOutput.additionalContext;
  const rodada = (n) => { r.git("checkout", "-qB", "claude/x", "main"); r.commit(`fix: ${n}`, { [`src/${n}.ts`]: "1" }); };
  const entra = () => { r.git("add", "-A"); r.git("commit", "-qm", "docs: diário"); r.git("checkout", "-q", "main"); r.git("merge", "-q", "--ff-only", "claude/x"); };
  r.commit("docs: diário", { [DIARIO]: "# Diário\n" });
  rodada("um");
  assert.doesNotMatch(pr(), /PARE/);
  assert.doesNotMatch(pr(), /PARE/, "o mesmo PR conferido de novo não é repetição");
  entra(); rodada("dois");
  assert.match(pr(), /PARE ANTES DO PRÓXIMO PR[\s\S]*--tipo aceito --o-que "Código mudou sem nenhum teste junto"/);
  assert.equal(r.diario().split("sem nenhum teste").length - 1, 2);
  r.roda("anotar", "--skill", "testes", "--tipo", "aceito", "--o-que", "Código mudou sem nenhum teste junto", "--feito", "é só um protótipo");
  const depois = pr();
  assert.doesNotMatch(depois, /PARE/);
  assert.match(depois, /❌ Código mudou/);
  assert.match(r.roda("relatorio").stdout, /## O usuário escolheu seguir assim/);
});

test("RFC aprovada na branch com tecnologia sem resposta é fuga; antiga ou em rascunho, não", () => {
  const r = repo(), rfc = (st, resp) => `# x\n**Status:** ${st}\n\n## Escolhas técnicas\n| Escolha | Resposta do usuário |\n| - | - |\n| Banco | ${resp} |\n`;
  r.commit("docs: rfc", { "docs/rfc/RFC-0001-a.md": rfc("Aprovada", "") });
  r.git("checkout", "-qb", "docs/x");
  r.commit("docs: outra", { "docs/rfc/RFC-0002-b.md": rfc("Rascunho", "") });
  assert.doesNotMatch(r.roda("conferir").stdout, /Tecnologia da RFC/);
  r.commit("docs: aprova", { "docs/rfc/RFC-0002-b.md": rfc("Aprovada", "") });
  assert.match(r.roda("conferir").stdout, /❌ RFC aprovada com tecnologia sem resposta do usuário \(docs\/rfc\/RFC-0002-b\.md: "Banco"/);
  r.commit("docs: resposta", { "docs/rfc/RFC-0002-b.md": rfc("Aprovada", '"sim"') });
  assert.match(r.roda("conferir").stdout, /Tecnologia da RFC tem resposta do usuário \| `rfc` \| ✅/);
});
