import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { lerRegras, regrasCitadas } from "../skills/regras-de-negocio/scripts/regras.mjs";

const SCRIPT = resolve("skills/regras-de-negocio/scripts/regras.mjs"), DOC = "docs/regras-de-negocio.md";
const TAB = "| Código | Regra | Origem | Situação |\n| --- | --- | --- | --- |\n";
const env = { ...process.env }; delete env.CLAUDE_PROJECT_DIR;

function repo() {
  const d = mkdtempSync(join(tmpdir(), "forja-regras-"));
  const git = (...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Ana", "-c", "user.email=ana@exemplo.test", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  const commit = (m, arqs) => { for (const [f, t] of Object.entries(arqs)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } git("add", "-A"); git("commit", "-qm", m); };
  const roda = (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { cwd: d, env, encoding: "utf8" }); return r.stdout + r.stderr; };
  const gancho = () => spawnSync(process.execPath, [SCRIPT, "gancho"], { cwd: d, env, encoding: "utf8", input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh pr create" }, cwd: d }) }).stdout;
  const init = (...a) => { const r = spawnSync(process.execPath, [resolve("bin/forja.mjs"), "init", ...a], { cwd: d, env, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  git("init", "-q", "-b", "main"); commit("chore: base", { "a.md": "a" });
  return { d, git, commit, roda, gancho, init, le: (f) => readFileSync(join(d, f), "utf8") };
}

test("o modelo vem vazio, com todas as seções", () => {
  const m = readFileSync("skills/regras-de-negocio/references/modelo.md", "utf8");
  assert.deepEqual(lerRegras(m), []);
  for (const s of ["Regras do negócio", "Normas externas", "Diferenças a corrigir", "O que falta receber", "Códigos retirados", "Histórico"]) assert.ok(m.includes(`\n## ${s}\n`), s);
});

test("criar faz o documento uma vez, e aproveita o que o projeto já tinha", () => {
  const a = repo();
  assert.match(a.roda("criar"), /Criei docs\/regras-de-negocio\.md/);
  assert.match(a.roda("criar"), /já tem/);
  const b = repo();
  b.commit("docs: regras", { "docs/produto/regras_de_negócio.md": "minhas regras" });
  assert.match(b.roda("criar"), /docs\/produto\/regras_de_negócio\.md: use esse/);
  assert.ok(!existsSync(join(b.d, DOC)));
});

test("lê só tabela que define regra; citação e exemplo em bloco de código não contam", () => {
  const t = `${TAB}| **PED-01** | A \\| B | usuário | faz |\n\n| Código | O que o sistema faz hoje | O que deveria |\n| - | - | - |\n| PED-01 | x | y |\n\n\`\`\`\n${TAB}| PED-02 | x | y | z |\n\`\`\`\n`;
  assert.deepEqual(lerRegras(t), [{ codigo: "PED-01", regra: "A | B", origem: "usuário" }]);
  assert.deepEqual(regrasCitadas("## Impact\nRFC/ADR: ADR-0004.\n\n**Regras:** PED-01, `CLI-02`"), { nenhuma: false, codigos: ["PED-01", "CLI-02"] });
  assert.equal(regrasCitadas("Regras: sem regra de negócio").nenhuma, true);
  assert.equal(regrasCitadas("as regras do carrinho mudam"), null);
});

test("conferir avisa código repetido, código que não existe e spec sem regra; não olha spec antiga", () => {
  const r = repo();
  r.commit("docs: regras", { [DOC]: `${TAB}| PED-01 | a | usuário | faz |\n`, "openspec/changes/velha/proposal.md": "sem linha" });
  r.git("checkout", "-qb", "feat/x");
  assert.match(r.roda("conferir"), /batem/);
  r.commit("feat: x", { [DOC]: `${TAB}| PED-01 | a | usuário | faz |\n| PED-01 | b | usuário | faz |\n`, "openspec/changes/um/proposal.md": "Regras: PED-01, PED-09", "openspec/changes/dois/proposal.md": "nada", "openspec/changes/tres/proposal.md": "Regras: sem regra de negócio" });
  const s = r.roda("conferir");
  assert.match(s, /PED-01 aparece em mais de uma/);
  assert.match(s, /um cita PED-09/);
  assert.match(s, /spec dois não diz/);
  assert.doesNotMatch(s, /tres|velha/);
});

test("pendentes: só as da IA sem confirmação, e só as novas quando se diz desde onde", () => {
  const r = repo();
  const l = (n, o) => `| PED-0${n} | regra ${n} | ${o} | faz |\n`;
  r.commit("docs: regras", { [DOC]: TAB + l(1, "IA, a confirmar") + l(2, "usuário (26/12/2026)") });
  r.git("checkout", "-qb", "feat/x");
  r.commit("feat: x", { [DOC]: TAB + l(1, "IA, a confirmar") + l(2, "usuário (26/12/2026)") + l(3, "IA, a confirmar") + l(4, "IA, confirmada pelo usuário") + l(5, "não confirmada") });
  assert.deepEqual(JSON.parse(r.roda("pendentes", "--json")).map((x) => x.codigo), ["PED-01", "PED-03"]);
  assert.deepEqual(JSON.parse(r.roda("pendentes", "--desde", "main", "--json")).map((x) => x.codigo), ["PED-03"]);
  const g = JSON.parse(r.gancho()).hookSpecificOutput.additionalContext;
  assert.match(g, /PED-03: regra 3/);
  assert.doesNotMatch(g, /PED-01|É aviso/);
});

test("projeto sem o documento, ou com tudo certo, não recebe nada ao abrir PR", () => {
  const r = repo();
  r.git("checkout", "-qb", "feat/x");
  r.commit("feat: x", { "openspec/changes/um/proposal.md": "nada" });
  assert.equal(r.gancho(), "");
  r.commit("docs: regras", { [DOC]: `${TAB}| PED-01 | a | usuário | faz |\n`, "openspec/changes/um/proposal.md": "Regras: PED-01" });
  assert.equal(r.gancho(), "");
});

test("init liga a instrução uma vez, sem mexer no texto do usuário, e só com a skill no projeto", () => {
  const r = repo();
  writeFileSync(join(r.d, "CLAUDE.md"), "# Minhas regras\n\nnão mexa\n");
  assert.match(r.init("--blocos", "4,5"), /Já funciona sozinho:.*Registro de regras de negócio/);
  const c = r.le("CLAUDE.md");
  assert.ok(c.startsWith("# Minhas regras\n\nnão mexa\n"));
  r.init("--blocos", "4,5");
  assert.equal(r.le("CLAUDE.md"), c);
  for (const f of ["CLAUDE.md", "AGENTS.md"]) assert.equal(r.le(f).split("forja:regras:inicio").length, 2, f);
  assert.equal(r.le(".claude/settings.json").split("regras.mjs").length, 2);
  assert.ok(!existsSync(join(r.d, DOC)), "o documento nasce com a primeira regra");
  const s = repo(); s.init("--blocos", "5");
  assert.doesNotMatch(s.le("CLAUDE.md"), /forja:regras/);
  const n = repo(); n.init("--blocos", "4", "--sem-regras");
  assert.doesNotMatch(n.le("CLAUDE.md"), /forja:regras/); assert.match(n.le("CLAUDE.md"), /forja:trilho/);
  const t = repo(); t.init("--blocos", "4", "--sem-regras", "--sem-trilho", "--sem-diario");
  assert.ok(!existsSync(join(t.d, "CLAUDE.md")));
});
