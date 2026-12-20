// Testes do script de testes instáveis da skill testes (o que o projeto do usuário recebe).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { deflateRawSync } from "node:zlib";

const SCRIPT = resolve("skills/testes/templates/.github/scripts/testes-instaveis.mjs");
const { lerJunit, acharInstaveis, jsonDoZip, corpoDaIssue } = await import(pathToFileURL(SCRIPT).href);

const exec = (sha, run_id, testes, extra = {}) =>
  ({ versao: 1, sha, ref: "main", run_id, tentativa: 1, criado_em: new Date().toISOString(), testes, ...extra });

test("lê JUnit de Vitest, Jest e Playwright, ignora pulados e marca quem oscilou no retry", () => {
  const xml = `<testsuites>
    <testsuite name="a"><testcase classname="src/a.test.ts" name="soma &amp; &#x41;"/>
    <testcase classname="src/a.test.ts" name="falha"><failure>x</failure></testcase>
    <testcase classname="src/a.test.ts" name="erro"><error/></testcase>
    <testcase classname="src/a.test.ts" name="pulado"><skipped/></testcase></testsuite>
    <testsuite name="e2e"><testcase name="login" classname="login.spec.ts"><failure/></testcase>
    <testcase name="login" classname="login.spec.ts"></testcase></testsuite></testsuites>`;
  assert.deepEqual(lerJunit(xml), {
    "src/a.test.ts › soma & A": "passou",
    "src/a.test.ts › falha": "falhou",
    "src/a.test.ts › erro": "falhou",
    "login.spec.ts › login": "oscilou",
  });
});

test("só conta episódio quando o mesmo commit falhou e passou", () => {
  const r = acharInstaveis([
    exec("c1", 1, { instavel: "falhou", quebrado: "falhou", bom: "passou" }),
    exec("c1", 1, { instavel: "passou", quebrado: "falhou", bom: "passou" }, { tentativa: 2 }),
    exec("c2", 2, { instavel: "falhou", quebrado: "passou" }), // commit diferente: corrigido, não instável
    exec("c3", 3, { instavel: "passou" }),
    exec("c3", 4, { instavel: "falhou" }),
    exec("c4", 5, { retry: "oscilou" }),
  ]);
  assert.deepEqual(r.map((t) => [t.id, t.episodios.length, t.falhas, t.execucoes]),
    [["instavel", 2, 3, 5], ["retry", 1, 1, 1]]);
});

test("a issue traz o nome do teste, quantas vezes falhou e o link de cada execução", () => {
  const [t] = acharInstaveis([exec("abcdef123", 7, { "a › b": "falhou" }), exec("abcdef123", 7, { "a › b": "passou" }, { tentativa: 2 })]);
  const corpo = corpoDaIssue(t, { dias: 14, servidor: "https://github.com", repo: "dono/app" });
  assert.match(corpo, /<!-- teste-instavel: \w{16} -->/);
  assert.match(corpo, /a › b/);
  assert.match(corpo, /Falhou em \*\*1\*\* de 2 execuções/);
  assert.match(corpo, /`abcdef1` \| main \| \[execução\]\(https:\/\/github.com\/dono\/app\/actions\/runs\/7\) \| \[tentativa 2\]\(https:\/\/github.com\/dono\/app\/actions\/runs\/7\/attempts\/2\)/);
});

// Zip mínimo, como o Actions entrega os artefatos.
function zipar(nome, texto, comprimir) {
  const dados = Buffer.from(texto), corpo = comprimir ? deflateRawSync(dados) : dados;
  const n = Buffer.from(nome), metodo = comprimir ? 8 : 0;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(metodo, 8);
  local.writeUInt32LE(corpo.length, 18); local.writeUInt32LE(dados.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(metodo, 10);
  central.writeUInt32LE(corpo.length, 20); central.writeUInt32LE(dados.length, 24); central.writeUInt16LE(n.length, 28);
  const inicioCentral = 30 + n.length + corpo.length;
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 8); fim.writeUInt16LE(1, 10);
  fim.writeUInt32LE(46 + n.length, 12); fim.writeUInt32LE(inicioCentral, 16);
  return Buffer.concat([local, n, corpo, central, n, fim]);
}

test("lê o JSON de dentro do zip do artefato, comprimido ou não", () => {
  for (const c of [true, false]) assert.deepEqual(jsonDoZip(zipar("testes-resultado.json", '{"a":1}', c)), { a: 1 });
});

// GitHub falso: artefatos, download com redirecionamento, issues e labels.
async function githubFalso({ artefatos, issues }) {
  const chamadas = [];
  const servidor = createServer(async (req, res) => {
    let corpo = ""; for await (const p of req) corpo += p;
    const url = new URL(req.url, "http://x");
    chamadas.push({ metodo: req.method, caminho: url.pathname, corpo: corpo && JSON.parse(corpo), auth: req.headers.authorization });
    const json = (s, d) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(d)); };
    if (url.pathname === "/repos/dono/app/actions/artifacts") return json(200, { artifacts: artefatos(base) });
    let m;
    if ((m = url.pathname.match(/^\/download\/(\d+)$/))) { res.writeHead(302, { location: `${base}/blob/${m[1]}` }); return res.end(); }
    if ((m = url.pathname.match(/^\/blob\/(\d+)$/))) return res.end(zipar("testes-resultado.json", JSON.stringify(blobs[m[1]]), true));
    if (url.pathname === "/repos/dono/app/issues" && req.method === "GET") return json(200, issues);
    if (url.pathname === "/repos/dono/app/issues") return json(201, { number: 99 });
    if (url.pathname === "/repos/dono/app/labels") return json(422, {});
    return json(200, {});
  });
  const blobs = {};
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  return { base, chamadas, blobs, fechar: () => servidor.close() };
}

const rodar = (base, ...args) => new Promise((ok) => {
  const p = spawn(process.execPath, [SCRIPT, "detectar", ...args], {
    env: { ...process.env, GITHUB_API_URL: base, GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "dono/app", GITHUB_STEP_SUMMARY: "" },
  });
  let saida = ""; p.stdout.on("data", (d) => (saida += d)); p.stderr.on("data", (d) => (saida += d));
  p.on("close", (status) => ok({ status, saida }));
});

test("detectar abre issue nova, atualiza a aberta e reabre a fechada que voltou", async () => {
  const agora = new Date().toISOString();
  const antigo = new Date(Date.now() - 40 * 86400e3).toISOString();
  const execs = [
    exec("c1", 1, { novo: "falhou", aberto: "falhou", fechado: "falhou", velho: "passou", sozinho: "falhou" }),
    exec("c1", 1, { novo: "passou", aberto: "passou", fechado: "passou", sozinho: "passou" }, { tentativa: 2 }),
    exec("c2", 2, { novo: "falhou", aberto: "falhou", fechado: "falhou" }),
    exec("c2", 3, { novo: "passou", aberto: "passou", fechado: "passou" }),
    exec("c9", 9, { velho: "falhou" }, { criado_em: antigo }), // fora da janela
  ];
  const { createHash } = await import("node:crypto");
  const marca = (id) => createHash("sha1").update(id).digest("hex").slice(0, 16);
  const gh = await githubFalso({
    artefatos: (base) => [
      ...execs.map((e, i) => ({ id: i, name: `testes-resultado-testes-${e.tentativa}`, expired: false,
        created_at: e.criado_em, archive_download_url: `${base}/download/${i}` })),
      { id: 50, name: "relatorios-testes", expired: false, created_at: agora, archive_download_url: `${base}/download/50` },
    ],
    issues: [
      { number: 5, state: "open", body: `<!-- teste-instavel: ${marca("aberto")} -->\n<!-- episodios: 1 -->` },
      { number: 6, state: "closed", closed_at: new Date(Date.now() - 86400e3).toISOString(), body: `<!-- teste-instavel: ${marca("fechado")} -->` },
    ],
  });
  execs.forEach((e, i) => (gh.blobs[i] = e));
  try {
    const simulado = await rodar(gh.base, "--simular");
    assert.equal(simulado.status, 0, simulado.saida);
    assert.ok(!gh.chamadas.some((c) => c.metodo !== "GET"), "simular não escreve nada");
    assert.match(simulado.saida, /`sozinho` \| 1 \| 1\/2 \| abaixo do mínimo/);

    gh.chamadas.length = 0;
    const r = await rodar(gh.base);
    assert.equal(r.status, 0, r.saida);
    const escritas = gh.chamadas.filter((c) => c.metodo !== "GET").map((c) => `${c.metodo} ${c.caminho}`);
    assert.deepEqual(escritas.sort(), [
      "PATCH /repos/dono/app/issues/5", "PATCH /repos/dono/app/issues/6",
      "POST /repos/dono/app/issues", "POST /repos/dono/app/issues/5/comments",
      "POST /repos/dono/app/issues/6/comments", "POST /repos/dono/app/labels",
    ]);
    const nova = gh.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/repos/dono/app/issues").corpo;
    assert.equal(nova.title, "Teste instável: novo");
    assert.deepEqual(nova.labels, ["teste-instavel"]);
    assert.match(nova.body, /Falhou em \*\*2\*\* de 4 execuções/);
    assert.equal(gh.chamadas.find((c) => c.caminho === "/repos/dono/app/issues/6").corpo.state, "open");
    assert.ok(gh.chamadas.filter((c) => c.caminho.startsWith("/blob/")).every((c) => !c.auth), "token não vai para o armazenamento");
  } finally { gh.fechar(); }
});
