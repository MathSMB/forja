import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { lerRfc, problemasDasRfcs } from "../skills/registrar-aprendizado/scripts/rfc.mjs";
import { aprovou, barrar, montarPlano, mostrarPlano, pedeTurno } from "../skills/tempo/scripts/tempo.mjs";

const item = (titulo, extra = {}) => ({ titulo, porque: "serve", tipo: "correcao", ...extra });
const plano = (extra = {}) => ({ horas: 2, objetivo: "vender", testes: "node --test", naoQuebrar: [], foraDeEscopo: [], dependeDeVoce: [], escolhasTecnicas: [], blocos: [{ pronto: "ok", itens: [item("Soma errada")] }], ...extra });

// Projeto com a skill instalada e os ganchos chamados à mão, como o Claude Code faz.
function projeto() {
  const d = mkdtempSync(join(tmpdir(), "forja-tempo-"));
  const git = (...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  const grava = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  git("init", "-q", "-b", "main"); git("config", "user.name", "Ana"); git("config", "user.email", "ana@exemplo.test");
  for (const s of ["tempo", "registrar-aprendizado", "spec"]) cpSync(`skills/${s}`, join(d, ".claude/skills", s), { recursive: true });
  grava("soma.mjs", "export const soma = (a, b) => a - b;\n");
  grava("base.test.mjs", "import { test } from 'node:test';\ntest('base', () => {});\n");
  git("add", "-A"); git("commit", "-qm", "chore: base"); git("checkout", "-qb", "feat/turno");
  // Pasta do usuário à parte: o gh de verdade grava nela, e no projeto isso viraria mudança solta.
  const casa = mkdtempSync(join(tmpdir(), "forja-casa-"));
  const env = { ...process.env, CLAUDE_PROJECT_DIR: d, HOME: casa, USERPROFILE: casa };
  delete env.NODE_TEST_CONTEXT;
  const S = join(d, ".claude/skills/tempo/scripts/tempo.mjs");
  const t = (...a) => { const r = spawnSync(process.execPath, [S, ...a], { cwd: d, env, encoding: "utf8" }); return { ...r, tudo: r.stdout + r.stderr }; };
  const gancho = (e) => spawnSync(process.execPath, [S, "gancho"], { cwd: d, env, encoding: "utf8", input: JSON.stringify({ cwd: d, ...e }) });
  const fala = (prompt) => gancho({ hook_event_name: "UserPromptSubmit", prompt }).stdout;
  const bash = (command) => gancho({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
  const arq = () => join(d, "docs/forja/tempo", readdirSync(join(d, "docs/forja/tempo")).find((f) => f.endsWith(".json")));
  const estado = () => JSON.parse(readFileSync(arq(), "utf8"));
  const mexer = (f) => { const e = estado(); f(e); writeFileSync(arq(), JSON.stringify(e)); };
  const planejar = (p = plano()) => { writeFileSync(join(d, ".git/plano.json"), JSON.stringify(p)); return t("planejar", ".git/plano.json"); };
  const abrir = (p) => { assert.equal(planejar(p).status, 0); fala("aprovado"); bash("node .claude/skills/tempo/scripts/tempo.mjs comecar"); const r = t("comecar"); assert.equal(r.status, 0, r.tudo); return r; };
  return { d, git, grava, t, gancho, fala, bash, estado, mexer, planejar, abrir };
}
const TESTE_SOMA = "import { test } from 'node:test';\nimport assert from 'node:assert';\nimport { soma } from './soma.mjs';\ntest('soma', () => assert.equal(soma(2, 2), 4));\n";
const REVISAO = ["--seguranca", "não abre rota nem dado novo", "--volume", "função pura, sem consulta", "--simultaneo", "sem estado compartilhado", "--arquitetura", "uma função só, sem repetição"];

test("plano: revisão a cada 3 itens e no fim do bloco; recusa o que não cabe ou não serve ao objetivo", () => {
  const t = montarPlano(plano({ blocos: [{ pronto: "ok", itens: ["a", "b", "c", "d"].map((x) => item(x)) }] }));
  assert.deepEqual(t.blocos[0].itens.map((i) => i.tipo), ["correcao", "correcao", "correcao", "revisao", "correcao", "revisao"]);
  const ruim = (p, r) => assert.throws(() => montarPlano(p), r);
  ruim(plano({ horas: 12 }), /máximo é 10/);
  ruim(plano({ horas: 3, blocos: [1, 2, 3].map((n) => ({ pronto: "ok", itens: [item(`i${n}`)] })) }), /não cabem em 3h/);
  ruim(plano({ blocos: [{ pronto: "ok", itens: [{ titulo: "Feriados" }] }] }), /falta "porque"/);
  ruim(plano({ testes: "" }), /testes/);
});

test("lê a fala do usuário: aprovação limpa e pedido de trabalho longo", () => {
  for (const s of ["aprovado", "Sim", "pode começar", "Aprovado, manda ver"]) assert.ok(aprovou(s), s);
  for (const s of ["não", "sim, mas troca o bloco 2", "aprovado?", "pode ir, só que antes tira os feriados", "que horas são"]) assert.ok(!aprovou(s), s);
  for (const s of ["desenvolve por 4 horas", "Você tem 2 horas, vai implementando", "fica 3h trabalhando sozinho"]) assert.ok(pedeTurno(s), s);
  for (const s of ["a loja abre 8 horas por dia", "implementa o login"]) assert.ok(!pedeTurno(s), s);
});

test("travas: merge, push na principal, push forçado e arquivo do turno; o resto passa", () => {
  const t = { estado: "aberto", blocos: [{ itens: [] }] };
  const b = (command) => barrar(t, { tool_name: "Bash", tool_input: { command } });
  for (const c of ["gh pr merge 5 --squash", "npm test | tail && gh api -X PUT repos/a/b/pulls/5/merge", "git push origin main", "git push origin HEAD:main", "git push -f origin feat/x", "git push --force-with-lease", "echo x > docs/forja/tempo/a.json", "sed -i s/a/b/ .claude/settings.json"]) assert.ok(b(c), c);
  for (const c of ["git push -u origin feat/main-menu", "git merge --no-edit FETCH_HEAD", "gh pr create --base main", "git fetch origin main", "cat docs/forja/tempo/a.json", "npm test"]) assert.equal(b(c), null, c);
  assert.ok(barrar(t, { tool_name: "mcp__github__merge_pull_request" }));
});

test("não começa sem aprovação do usuário, sem gancho vivo, na principal, nem com teste falhando", () => {
  const p = projeto();
  p.planejar();
  assert.match(p.t("comecar").tudo, /travas não estão ativas/);
  p.bash("node x/tempo.mjs comecar");
  assert.match(p.t("comecar").tudo, /ainda não aprovou/);
  p.fala("sim, mas muda o bloco 1");
  assert.equal(p.estado().aprovado, null);
  p.fala("aprovado");
  assert.ok(p.estado().aprovado);
  p.git("checkout", "-q", "main");
  assert.match(p.t("comecar").tudo, /branch de trabalho/);
  p.git("checkout", "-q", "feat/turno");
  p.grava("base.test.mjs", "import { test } from 'node:test';\ntest('base', () => { throw new Error('x'); });\n"); p.git("commit", "-qam", "test: quebra");
  assert.match(p.t("comecar").tudo, /já falham antes de começar/);
});

test("turno inteiro: teste antes do código, prova rodada pelo script, revisão, bloco e relatório", () => {
  const p = projeto();
  assert.match(p.abrir().stdout, /👉 teste[\s\S]*skill testes não está instalada/);
  const edita = (f) => p.gancho({ hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: join(p.d, f) } });
  assert.equal(edita("soma.mjs").status, 2);
  assert.equal(edita("soma.test.mjs").status, 0);
  assert.match(p.t("feito", "--comando", "node --test base.test.mjs").tudo, /Nenhum arquivo de teste mudou/);
  p.grava("soma.test.mjs", TESTE_SOMA);
  assert.match(p.t("feito", "--comando", "node --test base.test.mjs").tudo, /já passa sem o código/);
  assert.equal(p.t("feito", "--comando", "node --test soma.test.mjs | tail -3").status, 0, "o pipe não pode esconder a falha");
  assert.equal(edita("soma.mjs").status, 0);
  assert.match(p.t("feito").tudo, /tentativa 1 de 3/);
  p.grava("soma.mjs", "export const soma = (a, b) => a + b;\n");
  assert.match(p.t("feito").stdout, /👉 commit/);
  assert.match(p.t("feito").tudo, /mudança sem commit/);
  p.git("add", "soma.mjs", "soma.test.mjs"); p.git("commit", "-qm", "fix(soma): soma de verdade");
  assert.match(p.t("feito").stdout, /👉 revisao/);
  assert.match(p.t("estacionar", "cansei").tudo, /não se pula/);
  assert.match(p.t("feito", "--seguranca", "ok").tudo, /Falta --seguranca/);
  assert.match(p.t("feito", ...REVISAO).stdout, /fechar-bloco/);
  p.t("ideia", "modo escuro");
  assert.match(p.t("fechar-bloco").stdout, /Falta conferir o CI do PR/);
  assert.match(p.t("encerrar").tudo, /Falta conferir o CI/);
  assert.match(p.t("pr", "--sem", "projeto de teste, sem remoto").stdout, /encerrar/);
  assert.equal(p.t("encerrar").status, 1);
  assert.match(p.t("encerrar").tudo, /por preencher/);
  const md = join(p.d, "docs/forja/tempo", readdirSync(join(p.d, "docs/forja/tempo")).find((f) => f.endsWith(".md")));
  const r = readFileSync(md, "utf8");
  assert.match(r, /- Soma errada[\s\S]*modo escuro/);
  writeFileSync(md, r.replaceAll("<!-- preencher -->", "Nada."));
  assert.equal(p.t("encerrar").status, 0);
  assert.equal(p.gancho({ hook_event_name: "Stop" }).stdout, "");
});

test("três tentativas estacionam o item, e o próximo só vem com a árvore limpa", () => {
  const p = projeto();
  p.abrir(plano({ blocos: [{ pronto: "ok", itens: [item("Soma errada"), item("Outro")] }] }));
  p.grava("soma.test.mjs", TESTE_SOMA);
  p.t("feito", "--comando", "node --test soma.test.mjs");
  p.t("feito"); p.t("feito");
  assert.match(p.t("feito").tudo, /Pare de insistir/);
  assert.match(p.t("proximo").stdout, /git stash/);
  p.git("stash", "push", "-q", "-u", "-m", "x", "--", ".", ":!docs/forja/tempo", ":!docs/forja/diario.md");
  assert.match(p.t("proximo").stdout, /Item: Outro/);
});

test("teste apagado no meio do item não passa, nem bloco com menos testes", () => {
  const p = projeto();
  p.abrir();
  p.grava("soma.test.mjs", TESTE_SOMA);
  p.t("feito", "--comando", "node --test soma.test.mjs");
  p.grava("base.test.mjs", ""); p.grava("soma.mjs", "export const soma = (a, b) => a + b;\n");
  assert.match(p.t("feito").tudo, /1 teste\(s\) a menos/);
});

test("defeito grave passa na frente, e a revisão volta depois dele", () => {
  const p = projeto();
  p.abrir(plano({ blocos: [{ pronto: "ok", itens: [{ titulo: "x", tipo: "revisao" }, item("Depois")] }] }));
  assert.match(p.t("proximo").stdout, /👉 revisao/);
  assert.match(p.t("grave", "Vaza dado").stdout, /Item: Vaza dado/);
  assert.deepEqual(p.estado().blocos[0].itens.map((i) => i.estado).slice(0, 3), ["andando", "fila", "fila"]);
});

test("nos últimos 20% do bloco nada novo entra, mas a revisão continua", () => {
  const p = projeto();
  p.abrir(plano({ blocos: [{ pronto: "ok", itens: [item("Um"), item("Dois")] }] }));
  p.mexer((e) => { const b = e.blocos[0]; b.itens[0].estado = "feito"; b.inicio -= 100 * 60_000; b.fim -= 100 * 60_000; });
  assert.match(p.t("proximo").stdout, /Item: Revisar/);
  assert.equal(p.estado().blocos[0].itens[1].estado, "adiado");
});

test("ganchos: não deixa parar no meio, desiste depois de 3 sem avanço, pausa a pedido e lembra depois do resumo", () => {
  const p = projeto();
  assert.equal(p.gancho({ hook_event_name: "Stop" }).stdout, "");
  assert.match(p.fala("desenvolve por 4 horas"), /skill tempo/);
  assert.equal(p.fala("oi"), "");
  p.abrir();
  for (let n = 0; n < 3; n++) assert.equal(JSON.parse(p.gancho({ hook_event_name: "Stop" }).stdout).decision, "block");
  assert.equal(p.gancho({ hook_event_name: "Stop" }).stdout, "");
  assert.match(p.gancho({ hook_event_name: "SessionStart", source: "compact" }).stdout, /Objetivo: vender/);
  assert.doesNotMatch(p.fala("para mim falta o botão azul"), /em pausa/);
  assert.match(p.fala("pare agora"), /em pausa/);
  assert.equal(p.gancho({ hook_event_name: "Stop" }).stdout, "");
  p.mexer((e) => { e.pausadoEm -= 30 * 60_000; });
  const antes = p.estado().fim;
  p.t("retomar");
  assert.ok(p.estado().fim - antes >= 30 * 60_000);
});

test("o que a trava barra vai para o diário, e entrada ruim não quebra a sessão", () => {
  const p = projeto();
  p.grava("docs/forja/diario.md", "# Diário\n"); p.git("add", "-A"); p.git("commit", "-qm", "docs: diário");
  p.abrir();
  const r = p.bash("gh pr merge 5");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /merge na principal é do usuário/);
  assert.match(readFileSync(join(p.d, "docs/forja/diario.md"), "utf8"), /\| tempo \| travou \| o merge na principal/);
  const ruim = spawnSync(process.execPath, [join(p.d, ".claude/skills/tempo/scripts/tempo.mjs"), "gancho"], { cwd: p.d, input: "{", encoding: "utf8" });
  assert.equal(ruim.status + ruim.stdout + ruim.stderr, "0");
});

test("ligar põe os quatro ganchos uma vez e mantém os que já existem; o init liga sozinho", () => {
  const d = mkdtempSync(join(tmpdir(), "forja-tempo-"));
  spawnSync("git", ["init", "-q"], { cwd: d });
  mkdirSync(join(d, ".claude")); writeFileSync(join(d, ".claude/settings.json"), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "meu" }] }] } }));
  const init = (...a) => spawnSync(process.execPath, [resolve("bin/forja.mjs"), "init", "--blocos", "rotina", ...a], { cwd: d, encoding: "utf8" });
  assert.equal(init().status, 0); init();
  const h = JSON.parse(readFileSync(join(d, ".claude/settings.json"), "utf8")).hooks;
  assert.deepEqual([h.Stop.length, h.PreToolUse.length, h.UserPromptSubmit.length, h.SessionStart.length, h.PostToolUse.length], [2, 2, 2, 2, 2]); // com os da trava e do diário
  assert.equal(JSON.stringify(h.PreToolUse).split("tempo.mjs").length, 2);
  assert.equal(JSON.stringify(h.SessionStart).split("tempo.mjs").length, 2);
  const sem = mkdtempSync(join(tmpdir(), "forja-tempo-"));
  spawnSync(process.execPath, [resolve("bin/forja.mjs"), "init", "--blocos", "rotina", "--sem-tempo", "--sem-diario", "--sem-aviso", "--sem-trava"], { cwd: sem });
  assert.ok(!existsSync(join(sem, ".claude/settings.json")));
});

const TAB = "| Escolha | Recomendada | Prós | Resposta do usuário |\n| --- | :---: | --- | --- |\n";
const rfc = (status, corpo = "") => `# RFC-0001: x\n${status}\n\n## Contexto\nx\n${corpo}\n## Riscos\n| a | b |\n| - | - |\n| x | |\n`;
const SECAO = `## Escolhas técnicas\n${TAB}`;

test("RFC: lê status e respostas escritos de vários jeitos", () => {
  const sit = (s) => lerRfc("a", rfc(s)).situacao;
  for (const s of ["**Status:** Aprovada · **Data:** hoje", "- **Status:** Aprovada (o usuário delegou)", "| Status | Aprovada |", "", "**Status:** Aprovada, substitui a RFC-0000"]) assert.equal(sit(s), "vigor", s);
  for (const s of ["**Status:** Substituída pela RFC-2", "Status: Rejeitada"]) assert.equal(sit(s), "fora", s);
  for (const s of ["**Status**: Rascunho", "- Status: *Em revisão*"]) assert.equal(sit(s), "rascunho", s);
  const e = lerRfc("a", rfc("Status: Aprovada", `${SECAO}| **Banco** | A \\| B | bom | "sim" |\n|  Login | X | y |  |\n| PDF | X | y | - |\n| Fila | X | y | pendente |\n| Nuvem | X | y | "você decide" (delegada) |\n`)).escolhas;
  assert.deepEqual(e.map((x) => [x.escolha, Boolean(x.resposta)]), [["Banco", true], ["Login", false], ["PDF", false], ["Fila", false], ["Nuvem", true]]);
  assert.equal(e[0].opcao, "A | B");
});

test("RFC em vigor sem resposta ou sem a seção recusa; nenhuma escolha, rascunho e substituída seguem", () => {
  const p = (status, corpo) => problemasDasRfcs([lerRfc("RFC-0001-x", rfc(`Status: ${status}`, corpo))]).join();
  assert.match(p("Aprovada", `${SECAO}| Banco | X | y | |\n`), /RFC-0001-x\.md: "Banco" está sem resposta/);
  assert.match(p("Aprovada"), /não tem a seção/);
  assert.match(p("Aprovada", SECAO), /não tem a seção/, "tabela vazia não vale");
  assert.match(p("Aprovada", "```markdown\n## Escolhas técnicas\nNenhuma escolha difícil de trocar.\n```\n"), /não tem a seção/, "exemplo em bloco de código não vale");
  assert.equal(p("Aprovada", "## Escolhas técnicas\nNenhuma escolha difícil de trocar.\n"), "");
  for (const s of ["Rascunho", "Substituída"]) assert.equal(p(s, `${SECAO}| Banco | X | y | |\n`), "", s);
});

test("sem RFC o plano declara as escolhas, e o usuário vê todas antes de aprovar", () => {
  assert.throws(() => montarPlano(plano({ escolhasTecnicas: undefined })), /não tem RFC em vigor/);
  assert.throws(() => montarPlano(plano({ escolhasTecnicas: [{ escolha: "Banco", opcao: "X", resposta: "" }] })), /"Banco" precisa/);
  assert.match(mostrarPlano(montarPlano(plano())), /nenhuma difícil de trocar/);
  const boa = lerRfc("RFC-0001-x", rfc("Status: Aprovada", `${SECAO}| Banco | PostgreSQL | y | "pode ser" |\n`)), rasc = lerRfc("RFC-0002-y", rfc("Status: Rascunho"));
  const v = mostrarPlano(montarPlano(plano({ escolhasTecnicas: undefined }), [boa, rasc]));
  assert.match(v, /Banco: PostgreSQL · sua resposta: "pode ser" \(RFC-0001-x\)/);
  assert.match(v, /ainda não aprovada:\*\* RFC-0002-y/);
});

test("a trava vale ao planejar e de novo ao começar", () => {
  const p = projeto();
  const grava = (r) => { p.grava("docs/rfc/RFC-0001-x.md", rfc("Status: Aprovada", `${SECAO}| Banco | X | y | ${r} |\n`)); p.git("add", "-A"); p.git("commit", "-qm", "docs: rfc"); };
  grava("");
  assert.match(p.planejar().stderr, /"Banco" está sem resposta/);
  grava('"sim"');
  assert.equal(p.planejar().status, 0);
  p.fala("aprovado"); p.bash("node x/tempo.mjs comecar");
  grava("");
  assert.match(p.t("comecar").tudo, /"Banco" está sem resposta/);
});

test("o bloco fecha mostrando só as regras novas da IA, sem parar, e o relatório leva as não confirmadas", () => {
  const p = projeto(), TABR = "| Código | Regra | Origem | Situação |\n| - | - | - | - |\n| PED-01 | antiga | IA, a confirmar | faz |\n";
  cpSync("skills/regras-de-negocio", join(p.d, ".claude/skills/regras-de-negocio"), { recursive: true });
  p.grava("docs/regras-de-negocio.md", TABR); p.git("add", "-A"); p.git("commit", "-qm", "docs: regras");
  const bloco = () => ({ pronto: "ok", itens: [{ titulo: "x", tipo: "revisao" }] });
  p.abrir(plano({ horas: 4, blocos: [bloco(), bloco()] }));
  p.grava("docs/regras-de-negocio.md", `${TABR}| PED-02 | nova | IA, a confirmar | faz |\n| PED-03 | dita | usuário | faz |\n`); p.git("commit", "-qam", "docs: regra nova");
  p.t("feito", ...REVISAO);
  const um = p.t("fechar-bloco");
  assert.equal(um.status, 0, um.tudo);
  assert.match(um.stdout, /- PED-02: nova/);
  assert.doesNotMatch(um.stdout, /PED-01|PED-03/);
  assert.match(um.stdout, /👉 revisao/, "o turno segue");
  p.t("feito", ...REVISAO);
  assert.doesNotMatch(p.t("fechar-bloco").stdout, /PED-02/, "não repete no bloco seguinte");
  p.t("pr", "--sem", "projeto de teste, sem remoto"); p.t("encerrar");
  const md = readdirSync(join(p.d, "docs/forja/tempo")).find((f) => f.endsWith(".md"));
  assert.match(readFileSync(join(p.d, "docs/forja/tempo", md), "utf8"), /## Regras de negócio que a IA criou[\s\S]*- PED-02: nova/);
});

test("código que já veio pronto: o script tira, vê o teste falhar e devolve igual", () => {
  const p = projeto();
  p.abrir();
  const BOM = "export const soma = (a, b) => a + b;\n", NOVO = "export const dobro = (a) => a * 2;\n";
  p.grava("soma.mjs", BOM); p.grava("dobro.mjs", NOVO);
  p.grava("soma.test.mjs", `${TESTE_SOMA}import { dobro } from './dobro.mjs';\ntest('dobro', () => assert.equal(dobro(2), 4));\n`);
  const com = (...a) => p.t("feito", "--comando", "node --test soma.test.mjs", ...a);
  assert.match(com().tudo, /--ja-existe/);
  assert.match(com("--ja-existe", "soma.test.mjs").tudo, /não é código do produto/);
  assert.match(com("--ja-existe", "base.mjs").tudo, /não é um arquivo criado ou mudado/);
  assert.match(p.t("feito", "--comando", "node --test base.test.mjs", "--ja-existe", "soma.mjs").tudo, /passa até sem esse código/);
  const r = com("--ja-existe", "soma.mjs, ./dobro.mjs");
  assert.equal(r.status, 0, r.tudo);
  assert.match(r.stdout, /o código foi devolvido/);
  assert.equal(readFileSync(join(p.d, "soma.mjs"), "utf8") + readFileSync(join(p.d, "dobro.mjs"), "utf8"), BOM + NOVO);
  assert.match(p.t("feito").stdout, /👉 commit/);
});

test("interrompido no meio, o código volta ao lugar no comando seguinte", () => {
  const p = projeto(), g = join(p.d, ".git/forja-tempo-guarda");
  p.abrir();
  mkdirSync(g); writeFileSync(join(g, "0"), "codigo guardado"); writeFileSync(join(g, "lista.json"), JSON.stringify({ pid: 2 ** 30, arquivos: ["novo/a.mjs"] }));
  assert.match(p.t("status").stdout, /Devolvi os arquivos/);
  assert.equal(readFileSync(join(p.d, "novo/a.mjs"), "utf8"), "codigo guardado");
  assert.ok(!existsSync(g));
  mkdirSync(g); writeFileSync(join(g, "0"), "x"); writeFileSync(join(g, "lista.json"), JSON.stringify({ pid: process.pid, arquivos: ["novo/a.mjs"] }));
  p.t("status");
  assert.equal(readFileSync(join(p.d, "novo/a.mjs"), "utf8"), "codigo guardado", "não mexe enquanto o outro ainda roda");
});

test("tempo esgotado não conta como falha; estaciona, e o item pode voltar uma vez só", () => {
  const p = projeto();
  p.abrir(plano({ blocos: [{ pronto: "ok", itens: [item("Soma errada"), item("Outro")] }] }));
  p.grava("soma.test.mjs", TESTE_SOMA); p.grava("lento.sh", "echo 'Test timed out in 5000ms'; exit 1\n");
  assert.match(p.t("feito", "--comando", "sh lento.sh").tudo, /não mostra que ele falha pelo motivo certo/);
  p.t("feito", "--comando", "node --test soma.test.mjs");
  p.mexer((e) => { e.blocos[0].itens[0].comando = "sh lento.sh"; });
  assert.match(p.t("feito").tudo, /Não conta como teste que falhou/);
  assert.equal(p.estado().blocos[0].itens[0].falhas, 0);
  p.t("feito");
  assert.match(p.t("feito").tudo, /devolver soma-errada/);
  p.git("stash", "push", "-q", "-u", "--", ".", ":!docs/forja/tempo");
  assert.match(p.t("devolver", "soma-errada", "x").tudo, /o que mudou/);
  assert.match(p.t("devolver", "nao-tem", "a máquina ficou livre").tudo, /Os que há: soma-errada/);
  assert.match(p.t("devolver", "soma-errada", "a máquina ficou livre").stdout, /Item: Outro/);
  assert.deepEqual(p.estado().blocos[0].itens.map((i) => i.id), ["outro", "soma-errada", "revisao-1"]);
  p.mexer((e) => { e.blocos[0].itens[1].estado = "estacionado"; });
  assert.match(p.t("devolver", "soma-errada", "tentar de novo agora").tudo, /já voltou uma vez/);
});

test("o CI do PR é lido pelo script: rodando, vermelho com conserto, verde", { skip: process.platform === "win32" }, () => {
  const p = projeto(), bin = join(p.d, ".git/bin"), resp = join(p.d, ".git/ci.json");
  p.abrir(plano({ blocos: [{ pronto: "ok", itens: [{ titulo: "x", tipo: "revisao" }] }] }));
  p.t("feito", ...REVISAO); p.t("fechar-bloco");
  assert.match(p.t("pr").tudo, /Não consegui ler o CI|ainda não começou/);
  mkdirSync(bin); writeFileSync(join(bin, "gh"), `#!/bin/sh\ncat ${resp}\n`, { mode: 0o755 });
  const antes = process.env.PATH, ci = (...rs) => writeFileSync(resp, JSON.stringify({ check_runs: rs.map(([name, status, conclusion]) => ({ name, status, conclusion })) }));
  const pr = () => { const r = spawnSync(process.execPath, [join(p.d, ".claude/skills/tempo/scripts/tempo.mjs"), "pr"], { cwd: p.d, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${antes}` } }); return r.stdout + r.stderr; };
  ci(["testes", "in_progress", null]);
  assert.match(pr(), /ainda está rodando/);
  ci(["testes", "completed", "success"], ["lint", "completed", "failure"]);
  assert.match(pr(), /CI vermelho \(1 de 3\): lint/);
  assert.match(pr(), /1 de 3/, "o mesmo commit conta uma vez");
  assert.match(p.t("ci", "lint reprovou a soma").stdout, /👉 ci/);
  assert.equal(p.gancho({ hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: join(p.d, "soma.mjs") } }).status, 0);
  p.grava("soma.mjs", "export const soma = (a, b) => a + b;\n");
  assert.match(p.t("feito").stdout, /👉 commit/);
  p.git("commit", "-qam", "fix(soma): atende o lint"); p.t("feito");
  assert.match(p.t("fechar-bloco").stdout, /Bloco fechado/);
  ci(["testes", "completed", "success"], ["lint", "completed", "skipped"]);
  assert.match(pr(), /CI verde: 2/);
  assert.deepEqual(p.estado().blocos.map((b) => b.ci.estado), ["verde", "verde"]);
});
