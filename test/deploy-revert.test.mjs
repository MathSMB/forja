// Depois do rollback: issue com os PRs, PR de revert em rascunho e bloqueio da produção.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const pular = { skip: process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0 };
const nova = () => mkdtempSync(join(tmpdir(), "forja-revert-"));

// Repositório com v1 (boa) e v2 (ruim) e um PR por commit entre elas. `prs` = [[arquivo, conteúdo, nº]].
function cenario({ prs, incidente = null, preparar = true, depois = null }) {
  const d = nova(), origem = nova(), bin = nova(), log = join(bin, "log"), rotas = join(bin, "rotas.json");
  const git = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8" }).trim();
  execFileSync("git", ["init", "-q", "--bare", origem]);
  git("init", "-q", "-b", "main"); git("config", "user.name", "t"); git("config", "user.email", "t@t"); git("remote", "add", "origin", origem);
  cpSync(resolve("skills/deploy/templates/repo/deploy"), join(d, "deploy"), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8")); cfg.rollback.preparar_revert = preparar;
  writeFileSync(join(d, "deploy/config.json"), JSON.stringify(cfg));
  writeFileSync(join(d, "a.txt"), "1\n"); git("add", "-A"); git("commit", "-qm", "base");
  const r = {}, commits = [];
  for (const [arq, txt, n] of prs) {
    writeFileSync(join(d, arq), txt); git("add", "-A"); git("commit", "-qm", `feat: muda ${arq} (#${n})`);
    const sha = git("rev-parse", "HEAD"); commits.push({ sha, commit: { message: `feat: muda ${arq} (#${n})\n\ncorpo` } });
    r[`repos/o/r/commits/${sha}/pulls`] = [{ number: n, merged_at: "x" }];
  }
  if (depois) { writeFileSync(join(d, depois[0]), depois[1]); git("commit", "-qam", "depois"); }
  r["repos/o/r/compare/v1...v2"] = { commits };
  r["repos/o/r/issues?labels=incidente&state=open&per_page=1"] = incidente ? [incidente] : [];
  writeFileSync(rotas, JSON.stringify(r)); writeFileSync(log, "");
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const fs=require("fs"),{execFileSync}=require("child_process"),a=process.argv.slice(2),i=a.indexOf("--body-file");
if(a[0]==="api"){const v=JSON.parse(fs.readFileSync(${JSON.stringify(rotas)}))[a[1]];if(v===undefined)process.exit(1);process.stdout.write(execFileSync("jq",["-r",a[a.indexOf("--jq")+1]],{input:JSON.stringify(v)}));process.exit(0)}
fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({a,corpo:i>0?fs.readFileSync(a[i+1],"utf8"):""})+"\\n");
if(a[1]==="create")console.log("https://github.com/o/r/"+(a[0]==="pr"?"pull/90":"issues/80"));\n`);
  chmodSync(join(bin, "gh"), 0o755);
  const rodar = (...args) => {
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "7" };
    delete env.GITHUB_STEP_SUMMARY; delete env.GITHUB_OUTPUT;
    const p = spawnSync("bash", ["deploy/registrar-rollback.sh", ...args], { cwd: d, env, encoding: "utf8" });
    assert.equal(p.status, 0, p.stderr + p.stdout);
    const chamadas = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
    return { issue: chamadas.find((c) => c.a[0] === "issue" && c.a[1] === "create"), pr: chamadas.find((c) => c.a[0] === "pr"), notas: chamadas.filter((c) => c.a[1] === "comment") };
  };
  const noRamo = (ramo, arq) => execFileSync("git", ["-C", origem, "show", `${ramo}:${arq}`], { encoding: "utf8" });
  return { rodar, noRamo };
}

test("lista os PRs, marca o apontado no incidente e prepara o revert dele", pular, () => {
  const { rodar, noRamo } = cenario({ prs: [["a.txt", "2\n", 11], ["b.txt", "x\n", 12]], incidente: { number: 70, body: "Alerta\n\n## PR provável\nO #11 mudou a.txt; o #999 não" } });
  const { issue, pr, notas } = rodar("v2", "v1", "alerta 5xx");
  assert.match(issue.corpo, /- #11 .*provável culpado\*\* \(apontado no incidente #70\)/);
  assert.match(issue.corpo, /- #12 feat: muda b\.txt/);
  assert.doesNotMatch(issue.corpo, /#12 .*provável/);
  assert.ok(pr.a.includes("--draft")); assert.ok(pr.a.includes("revert: feat: muda a.txt"));
  assert.match(pr.corpo, /Fixes #80/);
  assert.equal(noRamo("revert/pr-11-issue-80", "a.txt"), "1\n");
  assert.equal(noRamo("revert/pr-11-issue-80", "b.txt"), "x\n");
  assert.equal(notas.length, 1);
});

test("com vários PRs e sem incidente, não chuta: só a issue", pular, () => {
  const { issue, pr } = cenario({ prs: [["a.txt", "2\n", 11], ["b.txt", "x\n", 12]] }).rodar("v2", "v1", "m");
  assert.match(issue.corpo, /Não dá para dizer qual/); assert.equal(pr, undefined);
});

test("um PR só é o provável; desligado no config, não abre o revert", pular, () => {
  assert.ok(cenario({ prs: [["a.txt", "2\n", 11]] }).rodar("v2", "v1", "m").pr);
  const r = cenario({ prs: [["a.txt", "2\n", 11]], preparar: false }).rodar("v2", "v1", "m");
  assert.match(r.issue.corpo, /único PR/); assert.equal(r.pr, undefined);
});

test("revert com conflito vira aviso na issue, sem PR", pular, () => {
  const { pr, notas } = cenario({ prs: [["a.txt", "2\n", 11]], depois: ["a.txt", "3\n"] }).rodar("v2", "v1", "m");
  assert.equal(pr, undefined); assert.match(notas[0].a.at(-1), /conflito/);
});

test("rollback que não terminou abre a issue de atenção", pular, () => {
  const { issue, pr } = cenario({ prs: [["a.txt", "2\n", 11]] }).rodar("v2", "", "m");
  assert.ok(issue.a.includes("Rollback FALHOU: produção precisa de atenção")); assert.equal(pr, undefined);
});

test("produção só passa por aprovar, e aprovar exige que liberar tenha dado certo", () => {
  const wf = readFileSync("skills/deploy/templates/repo/.github/workflows/deploy.yml", "utf8");
  assert.match(wf, /needs\.liberar\.result == 'success'/);
  assert.match(wf, /needs\.aprovar\.result == 'success'/);
  // roda o passo de verdade, com um gh que devolve a issue aberta
  const passo = wf.match(/Há rollback em aberto\?[\s\S]*?run: \|\n([\s\S]*?)\n\n/)[1].replace(/^ {10}/gm, "");
  const bin = nova(); const rodar = (saida, forcar, rc = 0) => {
    writeFileSync(join(bin, "gh"), `#!/bin/sh\nprintf '%s' '${saida}'\nexit ${rc}\n`); chmodSync(join(bin, "gh"), 0o755);
    return spawnSync("bash", ["-c", passo], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, R: "o/r", FORCAR: forcar, GITHUB_STEP_SUMMARY: "/dev/null" } }).status;
  };
  if (process.platform === "win32") return;
  assert.equal(rodar("", ""), 0); assert.equal(rodar("#80", ""), 1); assert.equal(rodar("#80", "false"), 1); assert.equal(rodar("#80", "true"), 0);
  assert.notEqual(rodar("", "", 1), 0); // não conseguiu perguntar: não libera
});
