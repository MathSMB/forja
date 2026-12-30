import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const git = (d, ...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Ana", "-c", "user.email=ana@exemplo.test", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };

// Uma Forja local, que dá para "lançar versão", e um projeto que a instalou.
function cenario() {
  const forja = mkdtempSync(join(tmpdir(), "forja-origem-")), d = mkdtempSync(join(tmpdir(), "forja-proj-"));
  for (const p of ["bin", "skills", "catalogo.json", "package.json"]) cpSync(p, join(forja, p), { recursive: true });
  git(forja, "init", "-q", "-b", "main"); git(forja, "add", "-A"); git(forja, "commit", "-qm", "v1");
  git(d, "init", "-q", "-b", "main");
  const env = { ...process.env, FORJA_REPO: forja, CLAUDE_PROJECT_DIR: d };
  const init = (...a) => spawnSync(process.execPath, [join(forja, "bin/forja.mjs"), "init", ...a], { cwd: d, env, encoding: "utf8" });
  assert.equal(init("--blocos", "rotina", "--ia", "claude").status, 0);
  git(d, "add", "-A"); git(d, "commit", "-qm", "chore: forja");
  const S = join(d, ".claude/skills/registrar-aprendizado/scripts/atualizar.mjs");
  const roda = (cmd, input = "") => { const r = spawnSync(process.execPath, [S, cmd], { cwd: d, env, encoding: "utf8", input }); return { status: r.status, tudo: r.stdout + r.stderr }; };
  const abre = (source = "startup") => roda("gancho", JSON.stringify({ hook_event_name: "SessionStart", source, cwd: d })).tudo;
  const arq = join(d, "docs/forja/versao.json");
  const versao = () => JSON.parse(readFileSync(arq, "utf8"));
  const envelhecer = () => writeFileSync(arq, JSON.stringify({ ...versao(), instaladaEm: "2020-01-01" }));
  const lancar = () => { writeFileSync(join(forja, "skills/commit/SKILL.md"), `${readFileSync(join(forja, "skills/commit/SKILL.md"), "utf8")}\nnovidade\n`); git(forja, "commit", "-qam", "v2"); };
  return { d, forja, env, init, roda, abre, versao, envelhecer, lancar };
}

test("o init guarda versão, blocos e IAs, e soma os blocos de uma segunda instalação", () => {
  const c = cenario();
  assert.equal(c.versao().commit, git(c.forja, "rev-parse", "HEAD"));
  assert.deepEqual([c.versao().blocos, c.versao().ias], [[5], ["claude"]]);
  c.init("--blocos", "4", "--ia", "claude");
  assert.deepEqual(c.versao().blocos, [4, 5]);
  const hooks = JSON.parse(readFileSync(join(c.d, ".claude/settings.json"), "utf8")).hooks.SessionStart;
  assert.equal(JSON.stringify(hooks).split("atualizar.mjs").length, 2);
});

test("só pergunta depois de 30 dias, com versão nova, em sessão nova e uma vez por dia", () => {
  const c = cenario();
  c.lancar();
  assert.equal(c.abre(), "", "instalada hoje");
  c.envelhecer();
  assert.equal(c.abre("compact"), "", "contexto resumido não é sessão nova");
  assert.match(c.abre(), /Quer atualizar este projeto/);
  assert.equal(c.abre(), "", "já perguntou hoje");
});

test("não pergunta sem versão nova, sem rede ou no meio de um turno da tempo", () => {
  const igual = cenario(); igual.envelhecer();
  assert.equal(igual.abre(), "");
  const semRede = cenario(); semRede.lancar(); semRede.envelhecer(); semRede.env.FORJA_REPO = join(tmpdir(), "nao-existe");
  assert.equal(semRede.abre(), "");
  semRede.env.FORJA_REPO = semRede.forja;
  mkdirSync(join(semRede.d, "docs/forja/tempo"), { recursive: true });
  writeFileSync(join(semRede.d, "docs/forja/tempo/a.json"), '{"estado":"aberto"}');
  assert.equal(semRede.abre(), "");
  writeFileSync(join(semRede.d, "docs/forja/tempo/a.json"), '{"estado":"encerrado"}');
  assert.match(semRede.abre(), /Quer atualizar/, "falha de rede não conta como consulta do dia");
});

test("adiar empurra 30 dias; aplicar troca tudo, até skill mexida, e zera o adiamento", () => {
  const c = cenario();
  c.lancar(); c.envelhecer();
  assert.equal(c.roda("adiar").status, 0);
  assert.equal(c.abre(), "");
  const skill = join(c.d, ".claude/skills/commit/SKILL.md");
  writeFileSync(skill, "mudei aqui");
  assert.match(c.roda("aplicar").tudo, /sem commit/);
  assert.equal(readFileSync(skill, "utf8"), "mudei aqui");
  git(c.d, "commit", "-qam", "chore: muda skill");
  assert.match(c.roda("aplicar").tudo, /Trocadas: commit/);
  assert.match(readFileSync(skill, "utf8"), /novidade/);
  assert.equal(c.versao().commit, git(c.forja, "rev-parse", "HEAD"));
  assert.equal(c.versao().perguntarEm, undefined);
  assert.match(c.roda("aplicar").tudo, /já está na versão atual/);
});

test("com o quality gate, quem atualiza é o usuário; --sem-aviso não liga o gancho", () => {
  const c = cenario();
  c.lancar();
  mkdirSync(join(c.d, "quality")); writeFileSync(join(c.d, "quality/gate.config.json"), "{}");
  assert.match(c.roda("aplicar").tudo, /Quem roda é o usuário/);
  const d = mkdtempSync(join(tmpdir(), "forja-proj-"));
  spawnSync(process.execPath, [join(c.forja, "bin/forja.mjs"), "init", "--blocos", "rotina", "--sem-aviso", "--sem-tempo", "--sem-diario", "--sem-trava"], { cwd: d, env: c.env });
  assert.ok(!existsSync(join(d, ".claude/settings.json")));
});
