import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const BIN = resolve("bin/forja.mjs");
const nova = () => mkdtempSync(join(tmpdir(), "forja-teste-"));
const roda = (cwd, ...a) => spawnSync(process.execPath, [BIN, ...a], { cwd, encoding: "utf8" });
const { blocos } = JSON.parse(readFileSync("catalogo.json", "utf8"));

test("toda skill do catálogo existe, e toda pasta está no catálogo", () => {
  const noCatalogo = [...new Set(blocos.flatMap((b) => b.skills ?? []))].sort();
  assert.deepEqual(readdirSync("skills").sort(), noCatalogo);
  for (const s of noCatalogo) {
    const nome = readFileSync(join("skills", s, "SKILL.md"), "utf8").match(/^name:\s*"?([\w-]+)"?\s*$/m)?.[1];
    assert.equal(nome, s);
  }
});

test("instala só o bloco pedido, nas duas pastas, com a grill ao lado", () => {
  const d = nova();
  const r = roda(d, "init", "--blocos", "decisao");
  assert.equal(r.status, 0, r.stderr);
  for (const p of [".claude/skills", ".agents/skills"])
    assert.deepEqual(readdirSync(join(d, p)).sort(), ["brainstorm", "features", "grill", "rfc"]);
});

test("--ia limita o destino e _gitignore volta a ser .gitignore", () => {
  const d = nova();
  assert.equal(roda(d, "init", "--blocos", "2,3", "--ia", "agents").status, 0);
  assert.ok(!existsSync(join(d, ".claude")));
  const painel = join(d, ".agents/skills/observabilidade/templates/repo/observabilidade/painel");
  assert.ok(existsSync(join(painel, ".gitignore")));
  assert.ok(!existsSync(join(painel, "_gitignore")));
  assert.match(roda(d, "init", "--blocos", "2", "--ia", "agents").stdout, /observabilidade: igual/);
});

test("não mexe em skill alterada sem --forcar", () => {
  const d = nova();
  roda(d, "init", "--blocos", "5");
  const f = join(d, ".claude/skills/commit/SKILL.md");
  appendFileSync(f, "minha mudança");
  assert.match(roda(d, "init", "--blocos", "5").stdout, /commit: mantida/);
  assert.match(readFileSync(f, "utf8"), /minha mudança/);
  roda(d, "init", "--blocos", "5", "--forcar");
  assert.doesNotMatch(readFileSync(f, "utf8"), /minha mudança/);
});

test("--simular não grava nada", () => {
  const d = nova();
  assert.equal(roda(d, "init", "--blocos", "4", "--simular").status, 0);
  assert.deepEqual(readdirSync(d), []);
});

test("erros de uso saem com código 2 e sem gravar", () => {
  const d = nova();
  for (const a of [["init"], ["init", "--blocos", "9"], ["init", "--blocos", ""], ["init", "--tudo", "--ia", "x"], ["init", "--xyz"], ["nada"]])
    assert.equal(roda(d, ...a).status, 2, a.join(" "));
  assert.deepEqual(readdirSync(d), []);
});

test("o bloco 1 vem de dentro do kit, sem baixar nada, e aponta a Forja como repositório da skill", () => {
  const d = nova();
  const r = roda(d, "init", "--blocos", "qualidade", "--ia", "claude");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readdirSync(join(d, ".claude/skills")).sort(),
    ["babysit-pr", "registrar-aprendizado", "seguranca", "setup-quality-gate", "testes"]);
  const cfg = JSON.parse(readFileSync(join(d, ".claude/skills/setup-quality-gate/templates/quality/gate.config.json"), "utf8"));
  assert.equal(cfg.skillRepo, "MathSMB/forja");
  assert.ok(existsSync(join(d, ".claude/skills/setup-quality-gate/templates/.github/workflows/quality-gate.yml")));
});
