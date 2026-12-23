// Desempenho da skill testes: leitura dos formatos reais, comparação, limite e o comando inteiro.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { comparar, configurar, ler, mediana, relatorio } from "../skills/testes/templates/.github/scripts/desempenho.mjs";

const SCRIPT = resolve("skills/testes/templates/.github/scripts/desempenho.mjs");
const cfg = (o = {}) => configurar({ ativo: true, comando: "x", rodadas: 3, ...o });
const R = (p99, nome = "a") => ({ [nome]: { p50: 1, p90: 2, p99 } });
const sit = (r) => Object.fromEntries(r.linhas.map((l) => [l.nome, l.situacao]));

test("desempenho: lê Vitest 5 e 4, JMH, k6 e o formato simples, sempre em ms", () => {
  assert.deepEqual(ler({ testResults: [{ assertionResults: [{ ancestorTitles: ["lista"], title: "ordenar", benchmarks: [{ tasks: [{ name: "ordenar", latency: { p50: 0.5, p99: 0.9, samples: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } }] }] }] }] }), { "lista › ordenar": { p50: 0.5, p90: 9, p99: 0.9 } });
  assert.deepEqual(ler({ files: [{ groups: [{ fullName: "src/a.bench.js > lista", benchmarks: [{ name: "ordenar", median: 0.5, p99: 0.7, samples: [] }] }] }] }), { "src/a.bench.js > lista › ordenar": { p50: 0.5, p90: null, p99: 0.7 } });
  const jmh = (mode, scoreUnit) => [{ benchmark: "x.Lista.soma", mode, params: { n: "100" }, primaryMetric: { scoreUnit, scorePercentiles: { "50.0": 1000, "90.0": 2000, "99.0": 4000 } } }];
  assert.deepEqual(ler(jmh("sample", "us/op")), { "x.Lista.soma (n=100)": { p50: 1, p90: 2, p99: 4 } });
  assert.throws(() => ler(jmh("avgt", "us/op")), /modo sample/); assert.deepEqual(ler(jmh("sample", "ops/s")), {});
  const m = { med: 1, "p(90)": 2, "p(99)": 3 }, certo = { p50: 1, p90: 2, p99: 3 };
  assert.deepEqual(ler({ metrics: { http_req_duration: m, "http_req_duration{expected_response:true}": m, http_reqs: { count: 1 } } }), { http_req_duration: certo });
  assert.deepEqual(ler({ metrics: { http_req_duration: { values: m }, "http_req_duration{name:lista}": { values: m } } }), { "http_req_duration{name:lista}": certo });
  assert.deepEqual(ler([{ nome: "a", ...certo }]), { a: certo }); assert.deepEqual(ler({ nada: 1 }), {}); assert.deepEqual(ler(null), {});
});

test("desempenho: só o P99 acima do limite reprova, pela mediana das rodadas", () => {
  assert.equal(mediana([3, 1, 2]), 2); assert.equal(mediana([4, 1]), 2.5); assert.equal(mediana([]), null);
  const base = [R(10), R(10), R(10)];
  assert.equal(comparar(base, [R(12), R(12), R(12)], cfg()).aprovado, true); // exatamente 20%
  assert.equal(comparar(base, [R(12.1), R(12.1), R(12.1)], cfg()).aprovado, false);
  assert.equal(comparar(base, [R(10), R(90), R(10)], cfg()).aprovado, true); // um pico não conta
  assert.equal(comparar(base, [R(13), R(13), R(13)], cfg({ limiteP99Pct: 40 })).aprovado, true);
  assert.equal(comparar(base, [R(13), R(13), R(13)], cfg({ limites: { a: 50 } })).aprovado, true);
  assert.equal(comparar(base, [R(13), R(13), R(13)], cfg({ minimoMs: 5 })).aprovado, true);
  assert.equal(comparar(base, [R(1), R(1), R(1)], cfg()).aprovado, true);
});

test("desempenho: benchmark novo passa, o que some reprova, e sem resultado não aprova", () => {
  const r = comparar([{ ...R(1), ...R(1, "velho") }], [{ ...R(1), ...R(1, "novo") }], cfg());
  assert.deepEqual(sit(r), { a: "ok", novo: "novo", velho: "sumiu" }); assert.equal(r.aprovado, false);
  assert.equal(comparar([R(1, "velho")], [R(1)], cfg({ ignorar: ["velho"] })).aprovado, true);
  assert.equal(comparar([{}], [{}], cfg()).aprovado, false);
});

test("desempenho: a tabela traz P50, P90 e P99 dos dois lados e a diferença", () => {
  const md = relatorio(comparar([{ "a|b": { p50: 1, p90: null, p99: 0.01 } }], [{ "a|b": { p50: 1.5, p90: null, p99: 0.02 } }], cfg()), cfg());
  assert.match(md, /❌ reprovado/); assert.match(md, /\| `a\\\|b` \| 1 ms → 1,5 ms \(\+50,0%\) \| n\/d → n\/d \| 10 µs → 20 µs \(\+100,0%\) \| ❌ mais lento \|/);
});

test("desempenho: vem desligado, e config errada não passa em silêncio", () => {
  const padrao = JSON.parse(readFileSync("skills/setup-quality-gate/templates/quality/gate.config.json", "utf8")).desempenho;
  assert.equal(padrao.ativo, false); assert.equal(padrao.limiteP99Pct, 20); assert.deepEqual(configurar(padrao).erros, []);
  assert.equal(configurar(null).ativo, false);
  assert.equal(configurar({ ativo: true, limiteP99Pct: "20", rodadas: 0, limites: { a: null }, minimoMs: "x" }).erros.length, 5);
});

test("desempenho: mede as duas versões com os arquivos do PR e devolve erro quando piora", { skip: process.platform === "win32" }, () => {
  const montar = (msPr, extra = {}) => {
    const pr = mkdtempSync(join(tmpdir(), "forja-desempenho-")), base = mkdtempSync(join(tmpdir(), "forja-desempenho-base-"));
    for (const [d, ms] of [[base, 10], [pr, msPr]]) { mkdirSync(join(d, "bench")); writeFileSync(join(d, "ms"), String(ms)); writeFileSync(join(d, "bench/nome"), d === pr ? "do-pr" : "antigo"); }
    mkdirSync(join(pr, "quality"));
    writeFileSync(join(pr, "quality/gate.config.json"), JSON.stringify({ desempenho: { ativo: true, rodadas: 2, preparar: "touch pronto", resultado: "r.json", copiar: ["bench"], comando: `[ -f pronto ] && echo x >> vezes && printf '[{"nome":"%s","p50":1,"p90":2,"p99":%s}]' "$(cat bench/nome)" "$(cat ms)" > r.json`, ...extra } }));
    const r = spawnSync(process.execPath, [SCRIPT, "medir", base], { cwd: pr, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: join(pr, "s") } });
    return { r, pr, base, md: readFileSync(join(pr, "reports/desempenho.md"), "utf8") };
  };
  let x = montar(11); assert.equal(x.r.status, 0, x.r.stderr); assert.match(x.md, /`do-pr`.*10 ms → 11 ms \(\+10,0%\)/); // mesmo benchmark dos dois lados
  assert.equal(readFileSync(join(x.base, "vezes"), "utf8"), "x\nx\n");
  x = montar(20); assert.equal(x.r.status, 1); assert.match(x.md, /mais lento/);
  x = montar(10, { comando: "exit 3" }); assert.equal(x.r.status, 1); assert.match(x.md, /não foi possível medir/);
  x = montar(10, { comando: "echo '{}' > r.json" }); assert.equal(x.r.status, 1); assert.match(x.r.stderr, /nenhum P99/);
  const d = mkdtempSync(join(tmpdir(), "forja-desempenho-"));
  const ligado = () => spawnSync(process.execPath, [SCRIPT, "ligado"], { cwd: d, encoding: "utf8" }).stdout.trim();
  assert.equal(ligado(), "ligado=false"); mkdirSync(join(d, ".github")); writeFileSync(join(d, ".github/desempenho.json"), '{"ativo":true,"comando":"x"}'); assert.equal(ligado(), "ligado=true");
});

test("desempenho: dentro do gate, o testes.yml continua só com leitura", () => {
  const y = readFileSync("skills/testes/templates/.github/workflows/testes.yml", "utf8");
  const gate = y.replace(/ *# QG_SOZINHA_INICIO[\s\S]*?# QG_SOZINHA_FIM\n?/g, "");
  assert.match(y, /pull-requests: write/); assert.doesNotMatch(gate, /: write|pull_request:|comentar-desempenho/); // o gate só empresta contents: read
  assert.match(gate, /^ {2}desempenho:$/m); assert.match(readFileSync("skills/setup-quality-gate/templates/.github/workflows/quality-gate.yml", "utf8"), /cat reports\/desempenho\.md/);
});
