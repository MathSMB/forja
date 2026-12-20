// custo.mjs — quanto cada chamada de IA gastou: tokens, preço e o registro em .orquestra/custos.jsonl.
// Usado pelo orquestra.mjs. Sem dependências. Node 18+.
//
// Cada linha de custos.jsonl é uma chamada:
//   { em, branch, tarefa, papel, provedor, modelo, modo, uso: {entrada, cache_leitura, cache_escrita, saida},
//     usd, fonte_usd: "cli"|"tabela"|null, segundos }
// "entrada" é a entrada SEM cache. Na CLI com assinatura, usd é o equivalente pelo preço da API.
//
// O bloco que vai no corpo do PR (lido pelo metricas-fluxo.mjs da observabilidade) fica entre
// <!-- forja-custo-ia:inicio --> e <!-- forja-custo-ia:fim -->, com os números numa linha
// <!-- forja-custo-ia {json} -->.

import { readFileSync, appendFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PRECOS_PADRAO = join(AQUI, "..", "config", "precos.json");
export const INICIO = "<!-- forja-custo-ia:inicio -->";
export const FIM = "<!-- forja-custo-ia:fim -->";
const VAZIO = () => ({ entrada: 0, cache_leitura: 0, cache_escrita: 0, saida: 0 });
const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

let cache = null;
export function precos(arquivo = process.env.ORQUESTRA_PRECOS || PRECOS_PADRAO) {
  if (!cache || cache.arquivo !== arquivo) {
    let dados = { modelos: {} };
    try { dados = JSON.parse(readFileSync(arquivo, "utf8")); } catch {}
    cache = { arquivo, dados };
  }
  return cache.dados;
}

// "gemini-4-neon-high" -> "gemini-4-neon"; "claude-opus-5-5-high" (dentro do agy) -> "claude-opus-5-5".
export function modeloBase(modelo) {
  const tabela = precos().modelos ?? {};
  let m = String(modelo ?? "").toLowerCase().replace(/^models\//, "");
  if (tabela[m]) return m;
  const sem = m.replace(/-(minimal|low|medium|high|xhigh|max)$/, "");
  if (tabela[sem]) return sem;
  // o nome mais longo da tabela que é prefixo do modelo (ex.: "gpt-6.3-astra-2026-12-01")
  return Object.keys(tabela).filter((k) => m.startsWith(k)).sort((a, b) => b.length - a.length)[0] ?? null;
}

// Preço por milhão em vigor na data; com porRequisicao, aplica a faixa de prompt longo.
export function precoDe(modelo, em = new Date(), { promptTokens = 0, porRequisicao = false } = {}) {
  const base = modeloBase(modelo);
  const lista = base ? precos().modelos[base].precos ?? [] : [];
  const dia = new Date(em).toISOString().slice(0, 10);
  const p = lista.filter((x) => x.desde <= dia).sort((a, b) => b.desde.localeCompare(a.desde))[0];
  if (!p) return null;
  if (porRequisicao && p.acima_de && promptTokens > p.acima_de.tokens) return { modelo: base, ...p, ...p.acima_de };
  return { modelo: base, ...p };
}

export function custoUsd(modelo, uso, opcoes = {}) {
  const u = { ...VAZIO(), ...uso };
  const prompt = u.entrada + u.cache_leitura + u.cache_escrita;
  const p = precoDe(modelo, opcoes.em, { promptTokens: prompt, porRequisicao: opcoes.porRequisicao });
  if (!p) return null;
  const v = (u.entrada * p.entrada + u.cache_leitura * p.cache_leitura + u.cache_escrita * (p.cache_escrita ?? 0) + u.saida * p.saida) / 1e6;
  return Math.round(v * 1e6) / 1e6;
}

export const totalTokens = (u) => n(u?.entrada) + n(u?.cache_leitura) + n(u?.cache_escrita) + n(u?.saida);
const somar = (a, b) => ({
  entrada: n(a.entrada) + n(b?.entrada), cache_leitura: n(a.cache_leitura) + n(b?.cache_leitura),
  cache_escrita: n(a.cache_escrita) + n(b?.cache_escrita), saida: n(a.saida) + n(b?.saida),
});

// ---------- leitura do uso que cada CLI/API devolve ----------

// claude -p --output-format json: { result, total_cost_usd, usage{...}, modelUsage{ modelo: {...} } }
export function usoClaudeCli(j) {
  const porModelo = Object.entries(j?.modelUsage ?? {}).map(([modelo, m]) => ({
    modelo,
    uso: { entrada: n(m.inputTokens), cache_leitura: n(m.cacheReadInputTokens), cache_escrita: n(m.cacheCreationInputTokens), saida: n(m.outputTokens) },
    usd: m.costUSD ?? null,
  }));
  const u = j?.usage ?? {};
  const uso = porModelo.length
    ? porModelo.reduce((t, x) => somar(t, x.uso), VAZIO())
    : { entrada: n(u.input_tokens), cache_leitura: n(u.cache_read_input_tokens), cache_escrita: n(u.cache_creation_input_tokens), saida: n(u.output_tokens) };
  return { uso, usd: typeof j?.total_cost_usd === "number" ? j.total_cost_usd : null, porModelo };
}

// codex exec --json: uma linha JSON por evento; o uso vem em {"type":"turn.completed","usage":{...}}.
// cached_input_tokens já está dentro de input_tokens.
export function usoCodexJsonl(texto) {
  let uso = VAZIO(), achou = false;
  for (const linha of String(texto ?? "").split("\n")) {
    if (!linha.includes("usage")) continue;
    try {
      const e = JSON.parse(linha);
      const u = e.usage ?? e.msg?.usage;
      if (!u || (e.type && e.type !== "turn.completed")) continue;
      const cache = n(u.cached_input_tokens);
      uso = somar(uso, { entrada: Math.max(0, n(u.input_tokens) - cache), cache_leitura: cache, saida: n(u.output_tokens) });
      achou = true;
    } catch {}
  }
  return achou ? uso : null;
}

// agy -p --output-format json: { response, usage{input_tokens, output_tokens, thinking_tokens, cache_read_tokens} }
// gemini -p --output-format json: { response, stats{ models{ <modelo>{ tokens{prompt, candidates, cached, thoughts} } } } }
// No Gemini o cache faz parte do prompt; o raciocínio é cobrado como saída.
export function usoGoogleCli(j) {
  if (j?.usage) {
    const u = j.usage, cache = n(u.cache_read_tokens);
    return { entrada: Math.max(0, n(u.input_tokens) - cache), cache_leitura: cache, cache_escrita: 0, saida: n(u.output_tokens) + n(u.thinking_tokens) };
  }
  const modelos = Object.values(j?.stats?.models ?? {});
  if (!modelos.length) return null;
  return modelos.reduce((t, m) => {
    const k = m.tokens ?? {}, cache = n(k.cached);
    return somar(t, { entrada: Math.max(0, n(k.prompt) - cache), cache_leitura: cache, saida: n(k.candidates) + n(k.thoughts) });
  }, VAZIO());
}

// Respostas das APIs (uma requisição só).
export function usoApi(provedor, j) {
  if (provedor === "anthropic") {
    const u = j?.usage ?? {};
    return { entrada: n(u.input_tokens), cache_leitura: n(u.cache_read_input_tokens), cache_escrita: n(u.cache_creation_input_tokens), saida: n(u.output_tokens) };
  }
  if (provedor === "openai") {
    const u = j?.usage ?? {}, cache = n(u.input_tokens_details?.cached_tokens);
    return { entrada: Math.max(0, n(u.input_tokens) - cache), cache_leitura: cache, cache_escrita: 0, saida: n(u.output_tokens) };
  }
  const u = j?.usageMetadata ?? {}, cache = n(u.cachedContentTokenCount);
  return { entrada: Math.max(0, n(u.promptTokenCount) - cache), cache_leitura: cache, cache_escrita: 0, saida: n(u.candidatesTokenCount) + n(u.thoughtsTokenCount) };
}

// ---------- achados da revisão cruzada ----------
// A revisão termina com a linha "Achados: alto=N medio=N baixo=N" (references/protocolo.md).
// O painel da observabilidade usa isso no placar de qualidade por IA.
export function lerAchados(texto) {
  const m = /achados\W*\s*alto\s*=\s*(\d+)\s*[,;]?\s*m[eé]dio\s*=\s*(\d+)\s*[,;]?\s*baixo\s*=\s*(\d+)/i.exec(String(texto ?? ""));
  return m ? { alto: Number(m[1]), medio: Number(m[2]), baixo: Number(m[3]) } : null;
}

// ---------- registro ----------

export function registrar(arquivo, linha) {
  mkdirSync(dirname(arquivo), { recursive: true });
  appendFileSync(arquivo, JSON.stringify(linha) + "\n");
}

export function lerRegistro(arquivo) {
  if (!existsSync(arquivo)) return [];
  return readFileSync(arquivo, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;

// Junta as chamadas: total, por IA (provedor + modelo) e por tarefa.
export function resumir(chamadas) {
  const porIa = new Map(), porTarefa = new Map();
  let usd = 0, uso = VAZIO(), semPreco = 0;
  for (const c of chamadas) {
    const v = typeof c.usd === "number" ? c.usd : null;
    if (v == null) semPreco++;
    usd += v ?? 0;
    uso = somar(uso, c.uso);
    const kIa = `${c.provedor}|${c.modelo}`;
    const ia = porIa.get(kIa) ?? { provedor: c.provedor, modelo: c.modelo, usd: 0, tokens: 0, chamadas: 0 };
    ia.usd += v ?? 0; ia.tokens += totalTokens(c.uso); ia.chamadas++;
    porIa.set(kIa, ia);
    const kT = c.tarefa ?? "(sem tarefa)";
    const t = porTarefa.get(kT) ?? { id: kT, papel: c.papel ?? null, provedor: c.provedor, modelo: c.modelo, usd: 0, tokens: 0 };
    t.usd += v ?? 0; t.tokens += totalTokens(c.uso);
    // Revisão: fica o último resultado com achados (uma nova rodada de revisão é outra tarefa).
    if (c.achados) { t.achados = c.achados; if (c.autor) t.autor = c.autor; }
    porTarefa.set(kT, t);
  }
  const arred = (x) => ({ ...x, usd: r4(x.usd) });
  return {
    v: 1,
    total_usd: r4(usd),
    tokens: uso,
    chamadas: chamadas.length,
    sem_preco: semPreco,
    por_ia: [...porIa.values()].map(arred).sort((a, b) => b.usd - a.usd),
    tarefas: [...porTarefa.values()].map(arred).sort((a, b) => b.usd - a.usd).slice(0, 30),
    atualizado_em: new Date().toISOString().slice(0, 19) + "Z",
  };
}

const usdBr = (x) => `US$ ${x.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: x < 1 ? 4 : 2 })}`;
const milBr = (x) => (x >= 1e6 ? `${(x / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : x >= 1e3 ? `${Math.round(x / 1e3)} mil` : String(x));

// Bloco em markdown para o corpo do PR. O JSON vai num comentário: o painel lê, a pessoa não vê.
export function bloco(resumo) {
  const json = JSON.stringify(resumo).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const linhas = resumo.por_ia.map((x) => `| ${x.provedor} | \`${x.modelo}\` | ${x.chamadas} | ${milBr(x.tokens)} | ${usdBr(x.usd)} |`);
  const aviso = resumo.sem_preco ? `\n_${resumo.sem_preco} chamada(s) sem preço conhecido ficaram fora do total._` : "";
  const revs = (resumo.tarefas ?? []).filter((t) => t.achados);
  const achados = revs.length
    ? `\nRevisão cruzada: ${revs.length} rodada(s), achados ${revs.map((t) => `alto=${t.achados.alto} médio=${t.achados.medio} baixo=${t.achados.baixo}`).join(" · ")}.`
    : "";
  return [
    INICIO,
    "### Custo de IA",
    "",
    "| IA | Modelo | Chamadas | Tokens | Custo |",
    "|---|---|---:|---:|---:|",
    ...linhas,
    "",
    `**Total: ${usdBr(resumo.total_usd)}** em ${resumo.chamadas} chamada(s), pelo preço da API. Na CLI com assinatura, é o equivalente: não sai do bolso.${aviso}${achados}`,
    `<!-- forja-custo-ia ${json} -->`,
    FIM,
  ].join("\n");
}

// Troca o bloco antigo pelo novo (ou acrescenta no fim do corpo).
export function corpoComBloco(corpo, novo) {
  const c = String(corpo ?? "");
  const i = c.indexOf(INICIO), f = c.indexOf(FIM);
  if (i >= 0 && f > i) return c.slice(0, i) + novo + c.slice(f + FIM.length);
  return (c.trimEnd() ? c.trimEnd() + "\n\n" : "") + novo + "\n";
}

// Lê o JSON de um corpo de PR (o mesmo formato que o metricas-fluxo.mjs lê).
export function lerBloco(corpo) {
  const m = /<!-- forja-custo-ia (\{[\s\S]*?\}) -->/.exec(String(corpo ?? ""));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
