#!/usr/bin/env node
// desempenho.mjs · compara o tempo do PR com o da branch principal e reprova se o P99 piorar demais. Sem IA.
//
//   node .github/scripts/desempenho.mjs ligado              saída `ligado=true|false`
//   node .github/scripts/desempenho.mjs medir <pasta-base>  mede as duas versões e grava reports/desempenho.{md,json}
//
// Config: a chave "desempenho" do quality/gate.config.json. Sem o gate, o arquivo .github/desempenho.json.
//
// Para a comparação ser justa: mesmo runner, mesmos arquivos de benchmark e de dados (os do PR, copiados para
// a base) e rodadas alternadas (base, PR, PR, base...), para um pico de carga do runner não cair só num lado.
// O valor de cada lado é a mediana das rodadas.
// Instalado pela skill testes do kit Forja.
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const PADRAO = { ativo: false, limiteP99Pct: 20, minimoMs: 0, rodadas: 5, preparar: "npm ci", comando: "", resultado: "reports/desempenho-bruto.json", copiar: [], limites: {}, ignorar: [] };
export const configurar = (c) => {
  const r = { ...PADRAO, ...(c ?? {}) }, erros = [];
  const limite = (v) => typeof v === "number" && v > 0;
  if (!limite(r.limiteP99Pct)) erros.push("limiteP99Pct precisa ser um número maior que zero");
  if (!Object.values(r.limites).every(limite)) erros.push("cada valor de limites precisa ser um número maior que zero");
  if (!Number.isInteger(r.rodadas) || r.rodadas < 1) erros.push("rodadas precisa ser um inteiro a partir de 1");
  if (!(r.minimoMs >= 0)) erros.push("minimoMs precisa ser zero ou mais");
  if (!r.comando) erros.push("falta o comando que roda os benchmarks");
  return { ...r, erros: r.ativo === true ? erros : [] };
};

export const mediana = (l) => {
  const o = l.filter(Number.isFinite).sort((a, b) => a - b), m = o.length >> 1;
  return o.length ? (o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) : null;
};
const quantil = (l, q) => { const o = [...l].sort((a, b) => a - b), i = (o.length - 1) * q, b = Math.floor(i); return o[b] + ((o[b + 1] ?? o[b]) - o[b]) * (i - b); };
const MS = { ns: 1e-6, us: 1e-3, "µs": 1e-3, ms: 1, s: 1000, m: 60_000 };

/** Lê o resultado do Vitest, do JMH, do k6 ou o formato simples. Devolve { nome: { p50, p90, p99 } } em ms. */
export function ler(json) {
  const r = {};
  const por = (nome, p50, p90, p99) => { if (Number.isFinite(p99)) r[nome] = { p50: p50 ?? null, p90: p90 ?? null, p99 }; };
  if (Array.isArray(json?.testResults)) { // Vitest 5: --reporter=json (tempos em ms)
    for (const t of json.testResults) for (const a of t.assertionResults ?? []) for (const b of a.benchmarks ?? []) for (const k of b.tasks ?? []) {
      const l = k.latency ?? {};
      por([...(a.ancestorTitles ?? []), a.title, ...(k.name === a.title ? [] : [k.name])].join(" › "), l.p50, l.samples?.length ? quantil(l.samples, 0.9) : null, l.p99);
    }
  } else if (Array.isArray(json?.files)) { // Vitest até a 4: bench --outputJson (não traz P90)
    for (const f of json.files) for (const g of f.groups ?? []) for (const b of g.benchmarks ?? []) por(`${g.fullName} › ${b.name}`, b.median, b.samples?.length ? quantil(b.samples, 0.9) : null, b.p99);
  } else if (json?.metrics) { // k6: --summary-export, ou o data do handleSummary
    const tempos = Object.keys(json.metrics).filter((m) => /^http_req_duration(\{(?!expected_response).*\})?$/.test(m));
    for (const m of tempos.length > 1 ? tempos.filter((x) => x.includes("{")) : tempos) {
      const v = json.metrics[m].values ?? json.metrics[m];
      por(m, v.med ?? v["p(50)"], v["p(90)"], v["p(99)"]);
    }
  } else if (Array.isArray(json)) {
    for (const b of json) {
      if (b?.benchmark) { // JMH: -bm sample -rf json
        const [u, op] = String(b.primaryMetric?.scoreUnit).split("/"), k = op === "op" ? MS[u] : NaN, p = b.primaryMetric?.scorePercentiles ?? {};
        if (b.mode !== "sample") throw new Error(`${b.benchmark}: use o modo sample do JMH (-bm sample); no modo ${b.mode} os percentis são das rodadas, não das chamadas`);
        por(b.benchmark + (b.params ? ` (${Object.entries(b.params).map((x) => x.join("=")).join(", ")})` : ""), p["50.0"] * k, p["90.0"] * k, p["99.0"] * k);
      } else if (b?.nome) por(b.nome, b.p50, b.p90, b.p99);
    }
  }
  return r;
}

/** `base` e `pr`: lista de rodadas, cada uma no formato de `ler`. */
export function comparar(base, pr, cfg) {
  const juntar = (rodadas, n) => {
    const l = rodadas.map((r) => r[n]).filter(Boolean);
    return l.length ? { p50: mediana(l.map((x) => x.p50 ?? NaN)), p90: mediana(l.map((x) => x.p90 ?? NaN)), p99: mediana(l.map((x) => x.p99)) } : null;
  };
  const nomes = [...new Set([...base, ...pr].flatMap(Object.keys))].sort();
  const linhas = nomes.map((nome) => {
    const b = juntar(base, nome), p = juntar(pr, nome), limite = cfg.limites?.[nome] ?? cfg.limiteP99Pct;
    if (cfg.ignorar?.includes(nome)) return { nome, base: b, pr: p, situacao: "ignorado" };
    if (!p) return { nome, base: b, pr: p, situacao: "sumiu" };
    if (!b) return { nome, base: b, pr: p, situacao: "novo" };
    const pct = b.p99 > 0 ? (p.p99 / b.p99 - 1) * 100 : p.p99 > 0 ? Infinity : 0;
    return { nome, base: b, pr: p, pct, limite, situacao: pct > limite && p.p99 - b.p99 >= (cfg.minimoMs ?? 0) ? "piorou" : "ok" };
  });
  // Benchmark que some esconde lentidão: também reprova. Se saiu de propósito, vai para `ignorar`.
  return { aprovado: pr.some((r) => Object.keys(r).length) && !linhas.some((l) => ["piorou", "sumiu"].includes(l.situacao)), linhas };
}

export function relatorio({ aprovado, linhas }, cfg) {
  const br = (n) => n.toLocaleString("pt-BR", { maximumSignificantDigits: 3 });
  const t = (ms) => (ms == null ? "n/d" : ms >= 1000 ? `${br(ms / 1000)} s` : ms >= 1 ? `${br(ms)} ms` : ms >= 1e-3 ? `${br(ms * 1000)} µs` : `${br(ms * 1e6)} ns`);
  const dif = (b, p) => (b == null || p == null || !(b > 0) ? "" : ` (${p >= b ? "+" : ""}${((p / b - 1) * 100).toFixed(1).replace(".", ",")}%)`);
  const col = (l, k) => (l.base && l.pr ? `${t(l.base[k])} → ${t(l.pr[k])}${dif(l.base[k], l.pr[k])}` : t((l.pr ?? l.base)?.[k]));
  const texto = { ok: "✅", piorou: "❌ mais lento", sumiu: "❌ sumiu do PR", novo: "🆕 sem base para comparar", ignorado: "➖ ignorado" };
  const limpo = (s) => String(s).replace(/[\r\n`]+/g, " ").replace(/\|/g, "\\|").slice(0, 150);
  return [
    `### Desempenho: ${aprovado ? "✅ sem piora acima do limite" : "❌ reprovado"}`, "",
    `Principal → PR, no mesmo runner e com os mesmos dados. Mediana de ${cfg.rodadas} rodada(s). Limite: P99 até ${br(cfg.limiteP99Pct)}% pior.`, "",
    "| Benchmark | P50 | P90 | P99 | |", "| --- | --- | --- | --- | --- |",
    ...(linhas.length ? linhas.slice(0, 40).map((l) => `| \`${limpo(l.nome)}\` | ${col(l, "p50")} | ${col(l, "p90")} | ${col(l, "p99")} | ${texto[l.situacao]}${l.limite !== undefined && l.limite !== cfg.limiteP99Pct ? ` (limite ${br(l.limite)}%)` : ""} |`) : ["| nenhum resultado | | | | ❌ |"]),
    ...(linhas.length > 40 ? ["", `E mais ${linhas.length - 40} no arquivo \`reports/desempenho.json\`.`] : []),
    ...(aprovado ? [] : ["", "Metade das chamadas leva até o P50; só 1% leva mais que o P99. Se a piora é aceita, uma pessoa sobe o limite desse benchmark em `desempenho.limites` (ou, se ele saiu de propósito, põe o nome em `desempenho.ignorar`)."]),
  ].join("\n") + "\n";
}

const lerConfig = () => {
  const gate = existsSync("quality/gate.config.json") ? JSON.parse(readFileSync("quality/gate.config.json", "utf8")).desempenho : null;
  return configurar(gate ?? (existsSync(".github/desempenho.json") ? JSON.parse(readFileSync(".github/desempenho.json", "utf8")) : null));
};

function medir(pastaBase) {
  const cfg = lerConfig();
  if (!pastaBase || !existsSync(pastaBase)) throw new Error("uso: desempenho.mjs medir <pasta com a versão da principal>");
  if (cfg.erros.length) throw new Error(`config de desempenho: ${cfg.erros.join("; ")}`);
  const lados = { base: resolve(pastaBase), pr: process.cwd() }, rodadas = { base: [], pr: [] };
  const rodar = (cmd, cwd) => spawnSync("bash", ["-c", cmd], { cwd, stdio: "inherit" }).status === 0;
  for (const c of cfg.copiar) if (existsSync(c)) cpSync(c, join(lados.base, c), { recursive: true });
  if (cfg.preparar) for (const [n, d] of Object.entries(lados)) if (!rodar(cfg.preparar, d)) throw new Error(`o comando de preparo falhou na versão ${n === "pr" ? "do PR" : "da principal"}`);
  for (let i = 0; i < cfg.rodadas; i++) for (const lado of i % 2 ? ["pr", "base"] : ["base", "pr"]) {
    const arq = join(lados[lado], cfg.resultado);
    rmSync(arq, { force: true }); mkdirSync(join(arq, ".."), { recursive: true });
    console.log(`\n--- rodada ${i + 1} de ${cfg.rodadas}: ${lado === "pr" ? "PR" : "principal"}`);
    const passou = rodar(cfg.comando, lados[lado]);
    // Na principal, falha pode ser só um benchmark novo que chama código que ainda não existe lá.
    if (!passou && lado === "pr") throw new Error("o comando de benchmark falhou no PR");
    const lido = existsSync(arq) ? ler(JSON.parse(readFileSync(arq, "utf8"))) : {};
    if (lado === "pr" && !Object.keys(lido).length) throw new Error(`nenhum P99 em ${cfg.resultado}: confira o comando e o formato (references/desempenho.md da skill testes)`);
    rodadas[lado].push(lido);
  }
  const r = comparar(rodadas.base, rodadas.pr, cfg), md = relatorio(r, cfg);
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/desempenho.json", `${JSON.stringify({ ...r, rodadas }, null, 2)}\n`); writeFileSync("reports/desempenho.md", md);
  console.log(`\n${md}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  if (!r.aprovado) { console.error("::error::O PR ficou mais lento que o limite. Veja a tabela."); process.exitCode = 1; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [acao, pasta] = process.argv.slice(2);
  try {
    if (acao === "ligado") { const l = `ligado=${lerConfig().ativo === true}`; console.log(l); if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${l}\n`); }
    else if (acao === "medir") medir(pasta);
    else { console.error("uso: desempenho.mjs ligado | medir <pasta-base>"); process.exitCode = 2; }
  } catch (e) {
    console.error(`::error::${e.message}`); process.exitCode = 1;
    mkdirSync("reports", { recursive: true }); if (acao === "medir") writeFileSync("reports/desempenho.md", `### Desempenho: ❌ não foi possível medir\n\n${String(e.message).replace(/[`\r\n]+/g, " ")}\n`);
  }
}
