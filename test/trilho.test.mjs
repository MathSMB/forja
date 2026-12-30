// Trilho da skill forja: ordem das etapas, aprovação com fala de verdade e travas de código.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { caminhoDe } from "../skills/forja/scripts/trilho.mjs";

const RFC = (resposta, status = "Rascunho", mais = "") => `# RFC-0001 Agenda\n\n**Status:** ${status}\n\n## Escolhas técnicas\n| Escolha | Recomendada | Alternativas | Prós | Contras | Custo | Trocar depois | Resposta do usuário |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n| Banco | PostgreSQL | SQLite | Cresce | Servidor | Zero | Caro | ${resposta} |\n\n${mais}`;
const SPEC = "## Purpose\nAgendar horário sem conflito, para o dono da agenda e o cliente.\n\n## ADDED Requirements\n### Requirement: Agendar\nO sistema MUST agendar.\n\n#### Scenario: Livre\n- **WHEN** o horário está livre\n- **THEN** agenda\n\n#### Scenario: Ocupado\n- **WHEN** está ocupado\n- **THEN** avisa\n";

function projeto({ codigo = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), "forja-trilho-"));
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d, CLAUDECODE: "1" }; delete env.GITHUB_ACTIONS;
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  const poe = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  git("init", "-q", "-b", "main");
  for (const s of ["forja", "spec", "rfc", "registrar-aprendizado", "commit", "testes"]) cpSync(join("skills", s), join(d, ".claude/skills", s), { recursive: true });
  if (codigo) poe("src/app.js", "export const a = 1;\n");
  poe("README.md", "x\n"); git("add", "-A"); git("commit", "-qm", "chore: inicio");
  const S = join(d, ".claude/skills/forja/scripts/trilho.mjs");
  const t = (...a) => { const r = spawnSync(process.execPath, [S, ...a], { cwd: d, env, encoding: "utf8" }); return { s: r.status, o: r.stdout + r.stderr }; };
  const gancho = (e, mais = {}) => { const r = spawnSync(process.execPath, [S, "gancho"], { cwd: d, env: { ...env, ...mais }, input: JSON.stringify({ cwd: d, ...e }), encoding: "utf8" }); return { s: r.status, o: r.stdout + r.stderr }; };
  const usa = (tool_name, tool_input, mais) => gancho({ hook_event_name: "PreToolUse", tool_name, tool_input }, mais);
  return { d, t, git, poe, gancho, diz: (prompt) => gancho({ hook_event_name: "UserPromptSubmit", prompt }), usa,
    edita: (f, mais) => usa("Write", { file_path: join(d, f), content: "x" }, mais), roda: (command) => usa("Bash", { command }),
    ok: (...a) => { const r = t(...a); assert.equal(r.s, 0, `${a.join(" ")}\n${r.o}`); return r.o; }, nao: (re, ...a) => { const r = t(...a); assert.equal(r.s, 2, r.o); assert.match(r.o, re); } };
}

test("o caminho depende do risco", () => {
  assert.deepEqual(caminhoDe({ risco: "baixo" }), ["codigo", "pr"]);
  assert.deepEqual(caminhoDe({ risco: "medio", tela: true }), ["spec", "codigo", "pr"]);
  assert.deepEqual(caminhoDe({ risco: "alto", tela: true, novo: true }), ["ideia", "prd", "tecnologias", "rfc", "design", "spec", "codigo", "pr"]);
  assert.deepEqual(caminhoDe({ risco: "alto", tela: true, temVisual: true }), ["prd", "tecnologias", "rfc", "spec", "codigo", "pr"]);
  assert.deepEqual(caminhoDe({ risco: "alto", rfc: "x" }), ["spec", "codigo", "pr"]);
});

test("sem trabalho aberto, código é barrado por qualquer porta, e o resto passa", () => {
  const p = projeto();
  for (const f of ["src/b.js", "index.html", "db/schema.sql"]) assert.equal(p.edita(f).s, 2, f);
  for (const c of ["cat > src/b.js <<'F'\nx\nF", "echo x | tee -a src/b.js", "sed -i 's/1/2/' src/app.js"]) assert.equal(p.roda(c).s, 2, c);
  p.poe("src/b.js", "x\n");
  for (const c of ["git add src/b.js && git commit -m x", "git add -A && git commit -m x", "git add src/ && git commit -m x"]) assert.equal(p.roda(c).s, 2, c);
  p.poe("src/app.js", "y\n"); assert.equal(p.roda("git commit -am x").s, 2);
  for (const f of ["docs/a.md", "docs/prd/x.md", "design/direcoes.html", ".claude/skills/x/a.mjs", ".github/x.js", "README.md"]) assert.equal(p.edita(f).s, 0, f);
  for (const c of ["git add docs && git commit -m x", "npm test 2>&1 | tail", "node src/app.js > /tmp/x.js", "git status", "node -e 'a => b.js'"]) assert.equal(p.roda(c).s, 0, c);
  assert.equal(p.edita("../fora.js").s, 0);
});

test("alto: anda na ordem, tecnologia antes da RFC, e aprovação só com fala de verdade", () => {
  const p = projeto({ codigo: false });
  p.nao(/ainda não tem código/, "abrir", "App", "--risco", "baixo", "--porque", "x");
  p.diz("quero um app de agenda");
  p.ok("abrir", "Agenda", "--risco", "alto", "--porque", "projeto novo");
  assert.match(p.edita("src/a.js").o, /pesquisa da ideia/);
  p.nao(/A etapa da vez é "ideia"/, "pedir", "rfc", "--arquivo", "README.md");
  p.nao(/curto demais/, "feito", "ideia", "--arquivo", "README.md");
  p.poe("docs/brainstorm.md", "pesquisa ".repeat(60)); p.ok("feito", "ideia", "--arquivo", "docs/brainstorm.md");
  p.poe("docs/prd/PRD-1.md", "produto ".repeat(60)); p.ok("feito", "prd", "--arquivo", "docs/prd/PRD-1.md");
  // tecnologias
  const R = "docs/rfc/RFC-0001-agenda.md";
  p.poe(R, "# RFC\n"); p.nao(/não tem a tabela/, "pedir", "tecnologias", "--arquivo", R);
  p.poe(R, RFC("")); p.nao(/precisa da resposta/, "feito", "tecnologias");
  p.nao(/Rode antes: pedir/, "aprovar", "tecnologias", "--palavras", "quero um app");
  assert.match(p.ok("pedir", "tecnologias", "--arquivo", R), /Banco: recomendo PostgreSQL · SEM RESPOSTA/);
  p.nao(/Não achei/, "aprovar", "tecnologias", "--palavras", "quero um app de agenda"); // fala anterior ao pedido
  p.nao(/Não achei/, "aprovar", "tecnologias", "--palavras", "sim para todas");
  p.diz("Pode ser o Postgres sim!");
  p.nao(/Falta a resposta do usuário na tabela: Banco/, "aprovar", "tecnologias", "--palavras", "pode ser o postgres");
  p.poe(R, RFC('"pode ser o Postgres"')); p.ok("aprovar", "tecnologias", "--palavras", "pode ser o postgres");
  // RFC
  assert.match(p.usa("Edit", { file_path: join(p.d, R), new_string: "**Status:** Aprovada" }).o, /só vira Aprovada com a resposta/);
  p.nao(/ainda não é uma RFC/, "pedir", "rfc");
  p.poe(R, RFC('"pode ser o Postgres"', "Em revisão", "proposta ".repeat(200))); p.ok("pedir", "rfc");
  p.diz("aprovado, mas troca o nome");
  p.poe(R, RFC('"pode ser o Postgres"', "Em revisão", "outra ".repeat(300))); p.nao(/mudou depois que você mostrou/, "aprovar", "rfc", "--palavras", "aprovado");
  p.ok("pedir", "rfc"); p.gancho({ hook_event_name: "PostToolUse", tool_name: "AskUserQuestion", tool_response: { answers: { "Aprova?": "Aprovo a RFC" } } });
  p.ok("aprovar", "rfc", "--palavras", "Aprovo a RFC");
  assert.equal(p.usa("Edit", { file_path: join(p.d, R), new_string: "**Status:** Aprovada" }).s, 0);
  // spec
  assert.equal(p.edita("src/a.js").s, 2);
  const C = "openspec/changes/agendar";
  p.poe(`${C}/proposal.md`, "## Why\nx\n\n## What Changes\ny\n"); p.nao(/A spec tem problemas/, "pedir", "spec", "--arquivo", C);
  p.poe(`${C}/tasks.md`, "- [ ] 1.1 x\n"); p.poe(`${C}/specs/agenda/spec.md`, SPEC); p.ok("pedir", "spec", "--arquivo", C);
  p.diz("beleza, segue"); p.ok("aprovar", "spec", "--palavras", "beleza, segue");
  assert.equal(p.edita("src/a.js").s, 0); assert.equal(p.roda("cat > src/a.js").s, 0);
  p.nao(/Ainda falta: codigo/, "encerrar"); p.ok("feito", "codigo");
  p.nao(/Nenhum teste mudou/, "encerrar"); p.poe("test/a.test.js", "x"); p.ok("encerrar", "--pr", "http://pr/1");
  assert.match(readFileSync(join(p.d, "docs/forja/trilho.md"), "utf8"), /\| Agenda \| alto \| projeto novo \| - \| http:\/\/pr\/1 \|/);
  assert.equal(p.edita("src/a.js").s, 2, "encerrou, fecha de novo");
  // próxima funcionalidade da mesma RFC
  p.nao(/não está aprovada/, "abrir", "Lembrete", "--risco", "alto", "--porque", "x", "--rfc", R);
  p.poe(R, RFC('"pode ser o Postgres"', "Aprovada")); assert.match(p.ok("abrir", "Lembrete", "--risco", "alto", "--porque", "x", "--rfc", R), /▶ SPEC → codigo/);
});

test("sim com ajuste claro vale sem pedir um segundo sim, e só nesse caso", () => {
  const p = projeto(), C = "openspec/changes/agendar", V = `${C}/specs/agenda/spec.md`; p.diz("quero agendar");
  p.ok("abrir", "Agendar", "--risco", "medio", "--porque", "x");
  p.poe(`${C}/proposal.md`, "## Why\nx\n\n## What Changes\ny\n"); p.poe(`${C}/tasks.md`, "- [ ] 1.1 x\n"); p.poe(V, SPEC); p.ok("pedir", "spec", "--arquivo", C);
  const aprova = (fala, ...a) => ["aprovar", "spec", "--palavras", fala, ...a];
  p.diz("sim, mas avisa por e-mail"); p.nao(/ainda não mudou/, ...aprova("sim", "--com-ajuste", "avisa por e-mail"));
  p.poe(V, SPEC.replace("avisa", "avisa por e-mail")); p.nao(/mudou depois/, ...aprova("sim"));
  assert.match(p.ok(...aprova("sim", "--com-ajuste", "avisa por e-mail")), /em uma linha, como o ajuste ficou/); assert.equal(p.edita("src/b.js").s, 0);
  const q = projeto(); q.diz("quero agendar"); q.ok("abrir", "Agendar", "--risco", "medio", "--porque", "x");
  q.poe(`${C}/proposal.md`, "## Why\nx\n\n## What Changes\ny\n"); q.poe(`${C}/tasks.md`, "- [ ] 1.1 x\n"); q.poe(V, SPEC); q.ok("pedir", "spec", "--arquivo", C);
  q.diz("pode seguir"); q.poe(V, SPEC.replace("avisa", "outra coisa")); q.nao(/Esta não pede/, ...aprova("pode seguir", "--com-ajuste", "outra coisa"));
});

test("pular só com o sim do usuário, e fica registrado", () => {
  const p = projeto(); p.diz("adiciona cupom");
  p.ok("abrir", "Cupom", "--risco", "medio", "--porque", "novo"); assert.equal(p.edita("src/c.js").s, 2);
  p.nao(/Falta --motivo/, "pular", "spec", "--palavras", "pode pular"); p.nao(/Não achei/, "pular", "spec", "--motivo", "simples", "--palavras", "pode pular");
  p.diz("tá, pode pular"); p.ok("pular", "spec", "--motivo", "simples", "--palavras", "pode pular");
  assert.equal(p.edita("src/c.js").s, 0); p.nao(/não se pulam/, "pular", "codigo", "--motivo", "x", "--palavras", "pode pular");
  p.ok("feito", "codigo"); p.ok("encerrar", "--sem-teste", "só texto");
  assert.match(readFileSync(join(p.d, "docs/forja/trilho.md"), "utf8"), /spec: simples/);
});

test("risco baixo que cresce ou toca em área sensível precisa subir", () => {
  const p = projeto(); p.diz("arruma o botão"); p.poe("src/antigo.js", "x\n".repeat(400));
  p.ok("abrir", "Botão", "--risco", "baixo", "--porque", "cor");
  assert.equal(p.edita("src/botao.js").s, 0, "o que já estava solto não conta");
  assert.match(p.edita("src/auth/login.js").o, /área sensível/); assert.equal(p.edita("test/auth/login.test.js").s, 0);
  p.poe("src/grande.js", "x\n".repeat(250)); assert.match(p.edita("src/botao.js").o, /passa de 200 linhas/);
  p.nao(/já é baixo/, "subir", "baixo", "--porque", "x");
  p.ok("subir", "medio", "--porque", "cresceu"); assert.match(p.edita("src/botao.js").o, /spec da funcionalidade/);
});

test("a IA não mexe no trilho nem nas falas", () => {
  const p = projeto(); p.diz("oi"); p.ok("abrir", "X", "--risco", "medio", "--porque", "y");
  const f = readdirSync(join(p.d, "docs/forja/trilho"))[0];
  assert.equal(p.edita(`docs/forja/trilho/${f}`).s, 2); assert.equal(p.roda(`echo {} > docs/forja/trilho/${f}`).s, 2); assert.equal(p.roda(`rm docs/forja/trilho/${f}`).s, 2);
  assert.equal(p.roda("echo '[]' > .git/forja-falas.json").s, 2);
  assert.equal(p.git("status", "--porcelain").stdout.includes("falas"), false, "a fala do usuário não vai para o repositório");
});

test("cala com turno da tempo aberto e no GitHub Actions; conclusão de merge passa", () => {
  const p = projeto();
  assert.equal(p.edita("src/b.js", { GITHUB_ACTIONS: "true" }).s, 0);
  p.poe("docs/forja/tempo/2026.json", '{"estado":"aberto"}'); assert.equal(p.edita("src/b.js").s, 0); assert.equal(p.diz("oi").o, "");
  p.poe("docs/forja/tempo/2026.json", '{"estado":"encerrado"}'); assert.equal(p.edita("src/b.js").s, 2);
  p.poe("src/b.js", "x"); p.git("add", "-A"); assert.equal(p.roda("git commit -m x").s, 2);
  writeFileSync(join(p.d, ".git/MERGE_HEAD"), p.git("rev-parse", "HEAD").stdout); assert.equal(p.roda("git commit -m x").s, 0);
});

test("ao abrir a sessão, oferece o mapa e o que está desligado; recusar cala", () => {
  const p = projeto(), abre = () => p.gancho({ hook_event_name: "SessionStart" }).o;
  assert.match(abre(), /não tem mapa/); assert.match(abre(), /desligado: Testes conferidos/);
  p.diz("deixa os testes pra depois e não quero mapa agora");
  p.ok("ligar-depois", "testes", "--palavras", "deixa os testes pra depois"); p.ok("mapa", "--recusado", "--palavras", "não quero mapa agora");
  assert.doesNotMatch(abre(), /não tem mapa|Testes conferidos/);
  p.poe("docs/mapa-do-projeto.md", "# Mapa\n\n## O que o sistema faz\nAgenda.\n\n## Tecnologias\n## Dados\nx\n"); p.nao(/falta preencher Tecnologias, Como está organizado/, "mapa");
  assert.doesNotMatch(projeto({ codigo: false }).gancho({ hook_event_name: "SessionStart" }).o, /não tem mapa/);
});

test("ligar preserva o que existe, não duplica, e sem ganchos a aprovação fica marcada como não conferida", () => {
  const p = projeto(); p.poe(".claude/settings.json", '{"hooks":{"PreToolUse":[{"matcher":"X","hooks":[]}]},"a":1}'); p.poe("CLAUDE.md", "Minha regra\n");
  p.nao(/Nenhum trabalho aberto/, "largar", "x"); p.ok("ligar"); const um = readFileSync(join(p.d, ".claude/settings.json"), "utf8"); p.ok("ligar");
  assert.equal(readFileSync(join(p.d, ".claude/settings.json"), "utf8"), um); const c = JSON.parse(um); assert.equal(c.a, 1); assert.equal(c.hooks.PreToolUse.length, 2);
  assert.match(readFileSync(join(p.d, "CLAUDE.md"), "utf8"), /^Minha regra\n[\s\S]*forja:trilho/);
  p.ok("abrir", "X", "--risco", "medio", "--porque", "y"); p.nao(/abrir uma sessão nova/, "pular", "spec", "--motivo", "m", "--palavras", "sim");
  rmSync(join(p.d, ".claude/settings.json")); p.ok("pular", "spec", "--motivo", "m", "--palavras", "sim");
  const w = JSON.parse(readFileSync(join(p.d, "docs/forja/trilho", readdirSync(join(p.d, "docs/forja/trilho"))[0]), "utf8")); assert.equal(w.etapas.spec.conferida, false);
});
