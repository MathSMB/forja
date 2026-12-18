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

test("release: o instalador preenche branch, tipo e versão e não deixa placeholder", { skip: process.platform === "win32" }, () => {
  const d = nova();
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  git("init", "-q", "-b", "trunk");
  appendFileSync(join(d, "package.json"), '{"name":"app","version":"1.4.2"}');
  git("add", "."); git("commit", "-qm", "chore: inicio"); git("tag", "1.4.2");
  const r = spawnSync("bash", [resolve("skills/release/scripts/instalar.sh")], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const cfg = JSON.parse(readFileSync(join(d, "release-please-config.json"), "utf8"));
  assert.equal(cfg.packages["."]["release-type"], "node");
  assert.equal(cfg["include-v-in-tag"], false);
  assert.match(cfg["bootstrap-sha"], /^[0-9a-f]{40}$/);
  assert.deepEqual(JSON.parse(readFileSync(join(d, ".release-please-manifest.json"), "utf8")), { ".": "1.4.2" });
  assert.match(readFileSync(join(d, ".github/workflows/release.yml"), "utf8"), /branches: \[trunk\]/);
  for (const f of ["release-please-config.json", ".release-please-manifest.json", ".github/workflows/release.yml", ".github/workflows/titulo-do-pr.yml"])
    assert.doesNotMatch(readFileSync(join(d, f), "utf8"), /__[A-Z_]+__/, f);
  assert.match(spawnSync("bash", [resolve("skills/release/scripts/instalar.sh")], { cwd: d, encoding: "utf8" }).stdout, /NÃO mexi \(4\)/);
});
