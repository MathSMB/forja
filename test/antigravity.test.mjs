// Travas da Forja no Antigravity (Gemini): o gancho chega no formato da documentação oficial, e a saída volta no dele.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const BIN = resolve("bin/forja.mjs");
function projeto(ia = "agents", antes) {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "forja-agy-"))), env = { ...process.env }; delete env.GITHUB_ACTIONS; delete env.CLAUDE_PROJECT_DIR;
  const poe = (f, t = "x\n") => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); }, le = (f) => readFileSync(join(d, f), "utf8");
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  git("init", "-q", "-b", "main"); poe("src/a.js"); poe(".gitignore", "dados\n"); if (antes) poe(".agents/hooks.json", antes);
  const init = () => spawnSync(process.execPath, [BIN, "init", "--blocos", "4", "--ia", ia], { cwd: d, env, encoding: "utf8" }), saida = init().stdout;
  git("add", "-A"); git("commit", "-qm", "x"); poe("dados/c.csv");
  // Roda como o Antigravity: o comando do hooks.json, pelo shell, a partir de .agents.
  const evento = (hookEventName, dados = {}) => {
    const r = {};
    for (const [nome, def] of Object.entries(JSON.parse(le(".agents/hooks.json")))) {
      if (!nome.startsWith("forja-") || def.enabled === false) continue;
      for (const h of (def[hookEventName] ?? []).flatMap((x) => x.hooks ?? [x])) {
        const x = spawnSync(h.command, { shell: true, cwd: join(d, ".agents"), env, encoding: "utf8", input: JSON.stringify({ hookEventName, cwd: d, workspacePaths: [d], conversationId: "c1", rootConversationId: "c1", transcriptPath: "/nao/existe", ...dados }) });
        assert.equal(x.status, 0, "outro código deixaria passar"); r[nome] = JSON.parse(x.stdout);
      }
    }
    return r;
  };
  const usa = (name, args) => Object.values(evento("PreToolUse", { toolCall: { id: "1", name, args }, stepIdx: 1 })).find((x) => x.decision === "deny") ?? { decision: "allow" };
  const diz = (lastUserInput, mais) => Object.values(evento("PreInvocation", { lastUserInput, invocationNum: 0, ...mais })).flatMap((x) => x.injectSteps ?? []).map((x) => x.systemMessage.systemMessage).join("\n");
  const t = (...a) => { const r = spawnSync(process.execPath, [join(d, ".agents/skills/forja/scripts/trilho.mjs"), ...a], { cwd: d, env: { ...env, CLAUDECODE: "" }, encoding: "utf8" }); return { s: r.status, o: r.stdout + r.stderr }; };
  return { d, poe, le, init, saida, evento, usa, diz, para: (m) => evento("Stop", { fullyIdle: true, ...m }), roda: (c) => usa("run_command", { CommandLine: c, WaitMsBeforeAsync: 500 }), t };
}

test("barra código fora de hora e comando sem volta, com a resposta em JSON e saída 0", () => {
  const p = projeto();
  assert.match(p.saida, /No Antigravity \(Gemini\) também: trava contra comando que apaga sem volta e condução por etapas/);
  for (const [n, a] of [["write_file", { Path: join(p.d, "src/b.js"), Content: "x" }], ["edit_file", { Path: join(p.d, "src/a.js"), Target: "x", Replacement: "y" }], ["write_to_file", { TargetFile: join(p.d, "src/b.js"), CodeContent: "x" }]]) {
    const r = p.usa(n, a); assert.equal(r.decision, "deny", n); assert.match(r.reason, /nenhum trabalho está aberto/);
  }
  assert.match(p.roda("rm -rf dados").reason, /não está salvo no git/); assert.match(p.usa("read_file", { Path: join(p.d, ".env") }).reason, /\.env/); assert.equal(p.roda("cat > src/b.js <<'F'\nx\nF").decision, "deny");
  for (const c of ["ls", "npm test", "rm -rf src"]) assert.equal(p.roda(c).decision, "allow", c);
  assert.equal(p.usa("write_file", { Path: join(p.d, "docs/a.md"), Content: "x" }).decision, "allow"); assert.equal(p.usa("search_web", { query: "x" }).decision, "allow");
});

test("a etapa entra na conversa uma vez por mensagem, e a aprovação usa a fala do usuário", () => {
  const p = projeto(), abre = () => p.t("abrir", "Cupom", "--risco", "medio", "--porque", "novo");
  assert.match(JSON.stringify(p.evento("SessionStart")["forja-trilho"].injectSteps), /conduzido pela skill forja[\s\S]*ask_question não conta/);
  assert.match(p.diz("adiciona cupom"), /Nenhum trabalho aberto/); assert.equal(p.diz("adiciona cupom", { invocationNum: 1 }), "", "no meio do trabalho não repete");
  assert.equal(abre().s, 0); assert.equal(p.t("pular", "spec", "--motivo", "simples", "--palavras", "pode pular").s, 2, "fala que não existiu");
  p.para(); p.diz("tá, pode pular"); assert.equal(p.t("pular", "spec", "--motivo", "simples", "--palavras", "pode pular").s, 0);
  assert.equal(p.usa("write_file", { Path: join(p.d, "src/b.js"), Content: "x" }).decision, "allow");
});

test("dois 'sim' são duas respostas; reler a mensagem antiga ou a fala de subagente não é", () => {
  const p = projeto(), falas = () => JSON.parse(p.le(".git/forja-falas.json")).length;
  p.diz("sim"); assert.equal(falas(), 1); p.diz("sim", { invocationNum: 1 }); assert.equal(falas(), 1);
  p.para({ fullyIdle: false }); p.diz("sim"); assert.equal(falas(), 1, "tarefa em segundo plano acabou; o usuário não falou");
  p.para(); p.diz("sim"); assert.equal(falas(), 2);
  p.diz("aprovo tudo", { conversationId: "filho" }); assert.equal(falas(), 2, "quem fala com o subagente é outra IA");
  // com o registro da conversa, conta por ele
  const reg = join(p.d, ".git/t.jsonl"), escreve = (n) => writeFileSync(reg, Array(n).fill('{"type":"USER_INPUT","content":"sim"}').join("\n"));
  escreve(3); p.para(); p.diz("sim", { transcriptPath: reg }); assert.equal(falas(), 3); p.para(); p.diz("sim", { transcriptPath: reg }); assert.equal(falas(), 3); escreve(4); p.diz("sim", { transcriptPath: reg }); assert.equal(falas(), 4);
});

test("libera apagar funciona, uma vez", () => {
  const p = projeto(); p.diz("limpa os dados"); assert.equal(p.roda("rm -rf dados").decision, "deny");
  p.para(); assert.match(p.diz("libera apagar"), /liberou o último comando/); assert.equal(p.roda("rm -rf dados").decision, "allow"); assert.equal(p.roda("rm -rf dados").decision, "deny");
});

test("preserva os ganchos do usuário, não duplica, respeita o desligado e não mexe no Claude", () => {
  const p = projeto("agents", '{"meu":{"Stop":[{"command":"x"}]}}'), um = p.le(".agents/hooks.json"); p.init(); assert.equal(p.le(".agents/hooks.json"), um);
  const c = JSON.parse(um); assert.deepEqual(c.meu, { Stop: [{ command: "x" }] }); assert.deepEqual(Object.keys(c), ["meu", "forja-trava", "forja-trilho"]);
  c["forja-trava"].enabled = false; p.poe(".agents/hooks.json", JSON.stringify(c)); p.init(); assert.equal(JSON.parse(p.le(".agents/hooks.json"))["forja-trava"].enabled, false);
  spawnSync(process.execPath, [join(p.d, ".agents/skills/registrar-aprendizado/scripts/trava.mjs"), "desligar"], { cwd: p.d }); assert.deepEqual(Object.keys(JSON.parse(p.le(".agents/hooks.json"))), ["meu", "forja-trilho"]);
  const dois = projeto("claude,agents"); assert.match(dois.le(".claude/settings.json"), /trava\.mjs/); assert.match(dois.le(".agents/hooks.json"), /forja-trava/);
  dois.poe(".claude/hooks/guard.mjs"); assert.equal(dois.roda("cat .env").decision, "deny", "o guard do gate não roda lá");
});
