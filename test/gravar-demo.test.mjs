import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { casa, porRegras } from "../skills/gravar-demo/templates/repo/demo/roteiro.mjs";
import { gravarPng, lerPng, rodar } from "../skills/gravar-demo/templates/repo/demo/comparar.mjs";
import { MARCA, montar } from "../skills/gravar-demo/templates/repo/demo/comentario.mjs";

const nova = () => mkdtempSync(join(tmpdir(), "forja-demo-"));
const semBash = process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0;
const cfg = JSON.parse(readFileSync("skills/gravar-demo/templates/repo/demo/config.json", "utf8"));
const INSTALAR = resolve("skills/gravar-demo/scripts/instalar.sh");

test("gravar-demo: glob reconhece arquivo de tela e ignora teste", () => {
  assert.ok(casa("src/pages/Clientes.tsx", cfg.arquivos_de_tela));
  assert.ok(casa("app/(loja)/carrinho/page.jsx", cfg.arquivos_de_tela));
  assert.ok(!casa("server/api.ts", cfg.arquivos_de_tela));
  assert.ok(casa("src/x/Clientes.test.tsx", cfg.ignorar));
});

test("gravar-demo: só grava PR que mexe em tela, e prefere a tela específica", () => {
  const c = { ...cfg, telas: [
    { nome: "Início", rota: "/", arquivos: ["src/**"], padrao: true },
    { nome: "Clientes", rota: "/clientes", arquivos: ["src/clientes/**"] },
  ] };
  assert.equal(porRegras(c, ["server/api.ts", "README.md"], "x").mexeEmTela, false);
  assert.equal(porRegras(c, ["src/a.test.tsx"], "x").mexeEmTela, false);
  const r = porRegras(c, ["src/clientes/Lista.tsx"], "Filtro por nome");
  assert.deepEqual(r.telas.map((t) => t.nome), ["Clientes"]);
  assert.equal(r.telas[0].legenda, "Clientes: Filtro por nome");
  assert.deepEqual(porRegras(c, ["src/estilo.css"], "x").telas.map((t) => t.nome), ["Início"]);
});

test("gravar-demo: comentário com antes/depois, tela nova e dados para a IA", () => {
  const corpo = montar({
    repo: "dono/app", pr: 7, sha: "abcdef123", ramo: "forja-demos", run: "https://r",
    roteiro: { roteiroPor: "regras" },
    antes: { telas: [{ n: 1, print: "antes-1.png", status: 200 }, { n: 2, print: "antes-2.png", status: 404 }] },
    depois: { url: "https://pr-7.app", telas: [
      { n: 1, nome: "Início", rota: "/", print: "depois-1.png", status: 200 },
      { n: 2, nome: "Clientes", rota: "/clientes", print: "depois-2.png", status: 200, falhas: ["clicar #ok: timeout"] },
    ], erros: ["HTTP 500 em /api"] },
    video: "demo.mp4", gif: "demo.gif",
  });
  assert.ok(corpo.startsWith(MARCA));
  assert.match(corpo, /forja-demos\/pr-7\/antes-1\.png\?raw=true&v=abcdef1/);
  assert.match(corpo, /tela nova/);
  assert.match(corpo, /2 aviso\(s\)/);
  const dados = JSON.parse(corpo.match(/<!-- forja-demo-dados (.*) -->/)[1]);
  assert.deepEqual(dados.prints, ["antes-1.png", "depois-1.png", "depois-2.png"]);
  assert.equal(dados.video, "demo.mp4");
  assert.match(montar({ repo: "d/a", pr: 1, sha: "abc1234", ramo: "r", depois: null }), /não terminou/);
});

test("gravar-demo: instalador adivinha a stack e liga ao preview do deploy", { skip: semBash }, () => {
  const d = nova();
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: d });
  writeFileSync(join(d, "package.json"), JSON.stringify({ devDependencies: { vite: "7" } }));
  writeFileSync(join(d, "package-lock.json"), "{}");
  // deploy primeiro, gravar-demo depois: o instalador da gravar-demo acrescenta o job demo
  assert.equal(spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "vercel", "--gatilho", "main"], { cwd: d }).status, 0);
  const r = spawnSync("bash", [INSTALAR], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /app: vite/);
  const c = JSON.parse(readFileSync(join(d, "demo/config.json"), "utf8"));
  assert.equal(c.local.url, "http://localhost:4173");
  assert.equal(c.local.instalar, "npm ci");
  const prev = readFileSync(join(d, ".github/workflows/deploy-preview.yml"), "utf8");
  assert.match(prev, /^  demo:\n    needs: preview\n/m);
  assert.match(prev, /uses: \.\/\.github\/workflows\/demo-pr\.yml/);
  assert.match(prev, /^    outputs:\n.*\n      url: \$\{\{ steps\.p\.outputs\.url \}\}/m);
  // de novo: não duplica nada
  assert.match(spawnSync("bash", [INSTALAR], { cwd: d, encoding: "utf8" }).stdout, /NÃO mexi \(10\)/);
  assert.equal(readFileSync(join(d, ".github/workflows/deploy-preview.yml"), "utf8").match(/^  demo:/gm).length, 1);
});

test("gravar-demo: deploy instalado depois também liga a gravação", { skip: semBash }, () => {
  const d = nova();
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: d });
  assert.equal(spawnSync("bash", [INSTALAR], { cwd: d }).status, 0);
  const r = spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "fly", "--gatilho", "main"], { cwd: d, encoding: "utf8" });
  assert.match(r.stdout, /job demo grava/);
  assert.match(readFileSync(join(d, ".github/workflows/deploy-preview.yml"), "utf8"), /^  demo:/m);
});

test("gravar-demo: publicar guarda a pasta do PR num commit só e apaga quando fecha", { skip: semBash }, () => {
  const d = nova(), remoto = join(d, "remoto.git"), bin = join(d, "bin"), log = join(d, "gh.log");
  spawnSync("git", ["init", "-q", "--bare", remoto]);
  mkdirSync(bin);
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash\necho "$*" >> "${log}"\n`);
  chmodSync(join(bin, "gh"), 0o755);
  const pasta = join(d, "saida");
  mkdirSync(pasta);
  for (const f of ["depois-1.png", "demo.mp4", "demo.gif", "resultado-depois.json", ".sessao.json", "video.webm"])
    writeFileSync(join(pasta, f), f === "resultado-depois.json" ? JSON.stringify({ url: "u", telas: [{ n: 1, nome: "A", rota: "/", print: "depois-1.png" }] }) : "x");
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_TOKEN: "t", GH_REPO: "dono/app", SHA: "abcdef1", DEMO_REMOTO: remoto };
  const pub = (pr, origem) => spawnSync("bash", [resolve("skills/gravar-demo/templates/repo/demo/publicar.sh"), String(pr), origem], { env, encoding: "utf8" });
  assert.equal(pub(3, pasta).status, 0);
  assert.equal(pub(4, pasta).status, 0);
  const arvore = () => spawnSync("git", ["-C", remoto, "ls-tree", "-r", "--name-only", "forja-demos"], { encoding: "utf8" }).stdout.trim().split("\n");
  assert.deepEqual(arvore().filter((f) => f.startsWith("pr-3/")).sort(), ["pr-3/demo.gif", "pr-3/demo.mp4", "pr-3/depois-1.png", "pr-3/resultado-depois.json"]);
  assert.equal(spawnSync("git", ["-C", remoto, "rev-list", "--count", "forja-demos"], { encoding: "utf8" }).stdout.trim(), "1");
  assert.equal(pub(3, "--remover").status, 0);
  assert.ok(!arvore().some((f) => f.startsWith("pr-3/")));
  assert.ok(arvore().includes("pr-4/demo.mp4"));
  assert.match(readFileSync(log, "utf8"), /issues\/4\/comments -f body=<!-- forja-demo -->/);
});

const tela = (l, a, cor, mancha = 0) => { const rgb = Buffer.alloc(l * a * 3, cor); for (let i = 0; i < mancha * 3; i++) rgb[i] = 0; return { largura: l, altura: a, rgb }; };
test("comparar-telas: PNG vai e volta; diferença acima do limite reprova e marca o lugar", () => {
  assert.deepEqual(lerPng(gravarPng(tela(7, 5, 200, 3))), tela(7, 5, 200, 3));
  assert.throws(() => lerPng(Buffer.from("oi, não sou uma imagem")), /não é PNG/);
  const d = nova(), ref = join(d, "ref"); mkdirSync(ref);
  const p = (f, x) => writeFileSync(join(d, f), gravarPng(x)), j = (f, x) => writeFileSync(join(d, f), JSON.stringify(x));
  j("resultado-antes.json", { telas: [{ n: 1, print: "antes-1.png", status: 200 }, { n: 2, print: "antes-2.png", status: 404 }] });
  j("resultado-depois.json", { telas: [{ n: 1, nome: "Início", print: "depois-1.png", status: 200 }, { n: 2, nome: "Relatório mensal", print: "depois-2.png", status: 200 }] });
  p("antes-1.png", tela(100, 10, 200)); p("depois-1.png", tela(100, 10, 200, 20)); p("depois-2.png", tela(100, 10, 90));
  const r = (comparar = {}, telas = []) => rodar({ pasta: d, referencia: ref, cfg: { comparar, telas } });
  let x = r(); assert.equal(x.ok, false); assert.deepEqual([x.telas[0].pct, x.telas[0].fonte, x.telas[1].ok, x.telas[1].fonte], [2, "principal", true, null]);
  assert.deepEqual([...lerPng(readFileSync(join(d, "diferenca-1.png"))).rgb.subarray(0, 3)], [255, 0, 80]);
  assert.equal(r({ limite_pct: 2 }).ok, true); assert.equal(r({}, [{ nome: "Início", limite_pct: 5 }]).ok, true); assert.equal(r({ ativo: false }).ok, true);
  writeFileSync(join(ref, "inicio.png"), gravarPng(tela(100, 10, 200, 20))); x = r(); assert.equal(x.ok, true); assert.equal(x.telas[0].fonte, "aprovada"); // referência aceita
  writeFileSync(join(ref, "relatorio-mensal.png"), gravarPng(tela(50, 10, 90))); assert.match(r().telas[1].motivo, /tamanhos diferentes/);
  const corpo = montar({ repo: "d/a", pr: 7, sha: "abc1234", ramo: "r", depois: { url: "u", telas: [] }, comparacao: { ativo: true, ok: false, telas: [{ n: 1, nome: "Início", ok: false, pct: 2, limite: 1, fonte: "principal" }] } });
  assert.match(corpo, /referencia-1\.png[\s\S]*diferenca-1\.png[\s\S]*aceitar-tela\.sh 7/);
  assert.equal(rodar({ pasta: nova(), referencia: ref, cfg: {} }).ok, false); // gravação quebrada não passa por igual
});

test("comparar-telas: o robô de merge espera a gravação e para no vermelho", { skip: semBash }, () => {
  const wf = readFileSync("skills/setup-quality-gate/templates/.github/workflows/auto-merge.yml", "utf8");
  const passo = wf.slice(wf.indexOf("- name: Decidir e fazer o merge")).match(/run: \|\n([\s\S]*)$/)[1].replace(/^ {10}/gm, "");
  const merge = (runs, telas) => {
    const bin = nova(), log = join(bin, "log"); writeFileSync(log, "");
    writeFileSync(join(bin, "runs"), JSON.stringify({ workflow_runs: runs })); writeFileSync(join(bin, "telas"), telas);
    writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash\necho "$*" >> ${log}\ncase "$*" in "pr list"*) echo 9;; "pr view"*) echo '{"isDraft":false,"labels":[],"headRefOid":"abc","additions":1,"deletions":1}';; *actions/runs*) cat ${bin}/runs;; *check-runs*) cat ${bin}/telas;; "api "*) printf 'modified\\tdocs/a.md\\n';; esac\n`); chmodSync(join(bin, "gh"), 0o755);
    const r = spawnSync("bash", ["-c", passo], { cwd: resolve("skills/setup-quality-gate/templates"), encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_REPO: "o/r", BRANCH: "b", PRINCIPAL: "main", SHA: "abc", TOKEN_LEITURA: "t" } });
    assert.equal(r.status, 0, r.stderr); return /pr merge 9/.test(readFileSync(log, "utf8"));
  };
  const run = (name, status, conclusion, run_number = 1) => ({ name, status, conclusion, run_number }), gate = run("quality-gate", "completed", "success");
  assert.equal(merge([gate], ""), true);
  assert.equal(merge([gate, run("demo-pr", "in_progress", null)], ""), false);
  assert.equal(merge([gate, run("deploy-preview", "completed", "failure")], "failure\n"), false);
  assert.equal(merge([gate, run("demo-pr", "completed", "success")], "skipped\nsuccess\n"), true);
  assert.equal(merge([gate, run("quality-gate", "completed", "failure", 2)], ""), false);
  assert.equal(merge([run("demo-pr", "completed", "success")], "success\n"), false);
});
