import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { achar, julgar } from "../skills/seguranca/templates/.github/seguranca/pacotes.mjs";

const T = resolve("skills/seguranca/templates/.github");
const YML = readFileSync(join(T, "workflows/seguranca.yml"), "utf8");
// O texto do "run: |" de um passo do workflow, como o runner executa.
function passo(nome) {
  const b = YML.slice(YML.indexOf(`- name: ${nome}`)).split(/\n\n? {6}- name: /)[0];
  return b.slice(b.indexOf("run: |")).split("\n").slice(1).filter((l) => /^ {10}|^$/.test(l)).map((l) => l.slice(10)).join("\n");
}
const lock = (...ps) => JSON.stringify({ lockfileVersion: 3, packages: Object.fromEntries([["", {}], ...ps.map(([n, v, s]) => [`node_modules/${n}`, { version: v, ...(s ? { hasInstallScript: true } : {}) }])]) });

test("acha npm na raiz, npm em duas pastas, Java e Java com npm, sem olhar as skills instaladas", () => {
  assert.deepEqual(achar(["package-lock.json", "src/a.ts"]), { npm: ["."], osv: ["package-lock.json"], java: false, semLock: [] });
  assert.deepEqual(achar(["web/package-lock.json", "admin/package-lock.json"]).npm, ["admin", "web"]);
  assert.deepEqual(achar(["pom.xml", "src/A.java"]), { npm: [], osv: ["pom.xml"], java: true, semLock: [] });
  const misto = achar(["api/build.gradle.kts", "web/package-lock.json", ".claude/skills/x/package-lock.json", "web/node_modules/a/package-lock.json", ""]);
  assert.deepEqual(misto, { npm: ["web"], osv: ["web/package-lock.json"], java: true, semLock: ["api"] });
  assert.deepEqual(achar(["api/build.gradle", "api/gradle.lockfile"]).semLock, []);
});

test("OSV: malicioso reprova em qualquer stack; crítica reprova fora do npm, alta avisa", () => {
  const p = (ecosystem, max, id = "GHSA-1") => ({ package: { name: "x", version: "1", ecosystem }, vulnerabilities: [{ id }], groups: [{ ids: [id], max_severity: max }] });
  const j = (...ps) => julgar({ results: [{ packages: ps }] });
  assert.match(j(p("npm", "", "MAL-2026-1")).erros[0], /malicioso/);
  assert.match(j(p("Maven", "9.8")).erros[0], /crítica \(GHSA-1, nota 9\.8\)/);
  assert.deepEqual([j(p("Maven", "7.5")).erros.length, j(p("Maven", "7.5")).avisos.length], [0, 1]);
  assert.deepEqual(j(p("npm", "9.8")), { erros: [], avisos: [] }, "a do npm é do npm audit");
  assert.deepEqual(julgar({}), { erros: [], avisos: [] });
});

test("os passos de npm rodam em cada pasta e param na que falha", { skip: process.platform === "win32" }, () => {
  const d = mkdtempSync(join(tmpdir(), "forja-seg-")), bin = join(d, "bin");
  for (const p of ["bin", "web", "minha loja"]) mkdirSync(join(d, p));
  writeFileSync(join(bin, "npm"), `#!/bin/sh\necho "$(basename "$PWD"): $*" >> ${join(d, "log")}\n[ "$(basename "$PWD")" != "$QUEBRA" ]\n`, { mode: 0o755 });
  const roda = (nome, QUEBRA = "") => { writeFileSync(join(d, "log"), ""); const r = spawnSync("bash", ["-e", "-c", passo(nome)], { cwd: d, encoding: "utf8", env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, PASTAS: "web\nminha loja", QUEBRA } }); return [r.status, readFileSync(join(d, "log"), "utf8").trim().split("\n")]; };
  assert.deepEqual(roda("Instalar dependências"), [0, ["web: ci --ignore-scripts", "minha loja: ci --ignore-scripts"]]);
  assert.equal(roda("Instalar dependências", "web")[0], 1);
  assert.equal(roda("Vulnerabilidades conhecidas (crítica", "minha loja")[0], 1);
  assert.equal(roda("Vulnerabilidades conhecidas (alta", "web")[0], 0, "alta só avisa");
});

test("pacotes novos: confere todas as pastas, e pasta nova não escapa", () => {
  const d = mkdtempSync(join(tmpdir(), "forja-seg-"));
  const git = (...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Ana", "-c", "user.email=ana@exemplo.test", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  const grava = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  cpSync(join(T, "seguranca"), join(d, ".github/seguranca"), { recursive: true });
  git("init", "-q", "-b", "main"); grava("web/package-lock.json", lock(["a", "1.0.0"])); git("add", "-A"); git("commit", "-qm", "x"); git("update-ref", "refs/remotes/origin/main", "HEAD");
  // Sem rede: o registro não responde e vira aviso; o script de instalação é visto no próprio lockfile.
  grava("sem-rede.mjs", "globalThis.fetch = async () => { throw new Error('sem rede'); };");
  const roda = (...l) => spawnSync(process.execPath, ["--import", "./sem-rede.mjs", ".github/seguranca/pacotes-novos.mjs", "main", ...l], { cwd: d, encoding: "utf8" });
  assert.match(roda("web/package-lock.json").stdout, /Nenhum pacote novo/);
  grava("admin/package-lock.json", lock(["a", "1.0.0"], ["ruim", "2.0.0", true]));
  const r = roda("web/package-lock.json", "./admin/package-lock.json");
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /ruim@2\.0\.0 tem script de instalação/);
  assert.doesNotMatch(r.stdout, /\| a \| 1/, "já usado na outra pasta não é novo");
  assert.match(roda("nada/package-lock.json").stdout, /nada a conferir/);
});
