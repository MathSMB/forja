import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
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
    assert.deepEqual(readdirSync(join(d, p)).sort(), ["brainstorm", "design", "features", "forja", "grill", "registrar-aprendizado", "regras-de-negocio", "rfc", "spec"]);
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
    ["babysit-pr", "issue-para-pr", "registrar-aprendizado", "seguranca", "setup-quality-gate", "testes"]);
  const cfg = JSON.parse(readFileSync(join(d, ".claude/skills/setup-quality-gate/templates/quality/gate.config.json"), "utf8"));
  assert.equal(cfg.skillRepo, "MathSMB/forja");
  assert.ok(existsSync(join(d, ".claude/skills/setup-quality-gate/templates/.github/workflows/quality-gate.yml")));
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

const semBash = process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0;

// Repositório temporário com o deploy instalado (gatilho main) e um adaptador de mentira que só
// anota o que pediram para ele fazer.
function repoComDeploy(provedor = "modelo") {
  const d = nova();
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: d });
  const r = spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", provedor], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return { d, r };
}

test("deploy: o instalador junta o config do provedor e escolhe o gatilho", { skip: semBash }, () => {
  const { d, r } = repoComDeploy("vps-docker");
  assert.match(r.stdout, /criados \(14\)/);
  const cfg = JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8"));
  assert.equal(cfg.provedor, "vps-docker");
  assert.deepEqual(cfg.etapas, [100]);
  assert.equal(cfg.ambientes.producao.pasta, "/srv/app");
  assert.equal(cfg.rollback.janela_minutos, 60);
  const wf = readFileSync(join(d, ".github/workflows/deploy.yml"), "utf8");
  assert.match(wf, /push:\n    branches: \[main\]/); // sem release.yml: gatilho main
  assert.doesNotMatch(wf, /gatilho-main/);
  for (const f of ["deploy.yml", "deploy-preview.yml", "deploy-rollback.yml"])
    assert.doesNotMatch(readFileSync(join(d, ".github/workflows", f), "utf8"), /__[A-Z_]+__/, f);
  assert.match(spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "fly"], { cwd: d, encoding: "utf8" }).stdout, /NÃO mexi \(14\)/);
  assert.notEqual(spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "xyz"], { cwd: d }).status, 0);
});

test("deploy: com a release, tira o push e liga o job publicar", { skip: semBash }, () => {
  const d = nova();
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: d });
  spawnSync("bash", [resolve("skills/release/scripts/instalar.sh")], { cwd: d });
  const r = spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "vercel"], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(readFileSync(join(d, ".github/workflows/deploy.yml"), "utf8"), /push:/);
  const rel = readFileSync(join(d, ".github/workflows/release.yml"), "utf8");
  assert.match(rel, /^  publicar:\n/m);
  assert.match(rel, /gh workflow run deploy\.yml -f versao="\$TAG"/);
  assert.doesNotMatch(rel, /# publicar:/);
});

test("deploy: sobe em etapas, volta sozinho quando a saúde falha e nunca volta para a versão ruim", { skip: semBash }, () => {
  const { d } = repoComDeploy("modelo");
  const log = join(d, "provedor.log"), codigo = join(d, "codigo"), db = join(d, "gh.json");
  const falso = `#!/usr/bin/env bash
source "$(dirname "\${BASH_SOURCE[0]}")/lib.sh"
echo "$*" >> "${log}"
case "$1" in divide-trafego) echo sim ;; subir) saida url "http://$3.app.test" ;; esac
`;
  writeFileSync(join(d, "deploy/provedor.sh"), falso);
  const cfg = JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8"));
  Object.assign(cfg, { etapas: [10, 100], espera_minutos: 0, saude: { caminho: "/saude", tentativas: 1, limite_tentativas: 2, intervalo_segundos: 0 } });
  cfg.ambientes.producao.url = "https://app.test";
  writeFileSync(join(d, "deploy/config.json"), JSON.stringify(cfg));
  const env = { ...process.env, PATH: `${resolve("test/falsos")}:${process.env.PATH}`, FAKE_GH_DB: db,
                FAKE_CURL_CODIGO: codigo, GITHUB_REPOSITORY: "dono/app" };
  delete env.GITHUB_OUTPUT; delete env.GITHUB_STEP_SUMMARY; // fora do Actions
  const sh = (s, ...a) => spawnSync("bash", [join(d, "deploy", s), ...a], { cwd: d, env, encoding: "utf8" });
  const saude = (c) => writeFileSync(codigo, String(c));
  const ok = (r) => assert.equal(r.status, 0, r.stderr + r.stdout);

  saude(200);
  ok(sh("etapas.sh", "producao", "v1.0.0"));
  saude(500);
  const ruim = sh("etapas.sh", "producao", "v1.1.0");
  assert.notEqual(ruim.status, 0);
  assert.match(readFileSync(log, "utf8"), /voltar producao v1\.0\.0 http:\/\/v1\.0\.0\.app\.test/);
  assert.equal(sh("versoes.sh", "atual", "producao").stdout.split("\t")[0], "v1.0.0");
  assert.notEqual(sh("versoes.sh", "anterior", "producao", "v1.0.0").status, 0); // v1.1.0 é ruim

  saude(200);
  ok(sh("etapas.sh", "producao", "v1.2.0"));
  assert.match(readFileSync(log, "utf8"), /subir producao v1\.2\.0\ntrafego producao 10\ntrafego producao 100\n$/);
  const volta = sh("voltar.sh", "producao", "", "alerta de teste");
  assert.equal(volta.status, 0, volta.stderr);
  assert.match(volta.stdout, /voltou_para=v1\.0\.0/);
  assert.equal(sh("versoes.sh", "atual", "producao").stdout.split("\t")[0], "v1.0.0");
});

test("robô de merge usa o App da release quando existe, e o GITHUB_TOKEN quando não", () => {
  const wf = readFileSync("skills/setup-quality-gate/templates/.github/workflows/auto-merge.yml", "utf8");
  assert.match(wf, /if: \$\{\{ vars\.RELEASE_APP_ID != '' \}\}/);
  assert.match(wf, /GH_TOKEN: \$\{\{ steps\.app\.outputs\.token \|\| secrets\.RELEASE_TOKEN \|\| github\.token \}\}/);
  assert.doesNotMatch(wf, /GH_TOKEN: \$\{\{ github\.token \}\}/);
});

test("o init separa o que já funciona do que ainda está desligado, olhando o projeto", () => {
  const d = nova();
  const s = () => roda(d, "init", "--blocos", "1,5", "--ia", "claude").stdout;
  const um = s();
  assert.match(um, /Já funciona sozinho: Diário da Forja, Trava contra comando que apaga sem volta, Aviso de versão nova, Travas do \/tempo\./);
  assert.match(um, /AINDA DESLIGADO[\s\S]*Segurança conferida em cada PR: peça/);
  assert.doesNotMatch(um, /\/deploy/, "bloco que não foi instalado não aparece");
  mkdirSync(join(d, ".github/workflows"), { recursive: true });
  writeFileSync(join(d, ".github/workflows/seguranca.yml"), "");
  const dois = s();
  assert.match(dois, /Já funciona sozinho:.*Segurança conferida/);
  assert.match(dois, /AINDA DESLIGADO[\s\S]*Testes conferidos/);
  writeFileSync(join(d, ".github/workflows/quality-gate.yml"), "");
  assert.doesNotMatch(s().split("AINDA DESLIGADO")[1], /Testes conferidos|\/setup-quality-gate/);
});

test("PR em cima de outro PR é conferido, e o robô só faz merge do que aponta para a principal", () => {
  for (const f of ["testes/templates/.github/workflows/testes.yml", "seguranca/templates/.github/workflows/seguranca.yml", "setup-quality-gate/templates/.github/workflows/quality-gate.yml"]) {
    const y = readFileSync(join("skills", f), "utf8"), gatilho = y.slice(y.indexOf("\n  pull_request:"), y.indexOf("\npermissions:"));
    assert.ok(gatilho.length > 20 && !/^\s*branches/m.test(gatilho), f);
  }
  const robo = readFileSync("skills/setup-quality-gate/templates/.github/workflows/auto-merge.yml", "utf8");
  assert.match(robo, /PRINCIPAL: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.match(robo, /gh pr list --head "\$BRANCH" --base "\$PRINCIPAL"/);
});
