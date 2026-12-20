// observabilidade/custo-ia.mjs
// Quanto a IA gastou: lê o bloco de custo que a skill orquestrar-ias põe no corpo do PR
// (`node orquestra.mjs custo --publicar`) e soma por semana, por IA, por papel e por PR.
//
// O bloco tem uma linha assim (o JSON não aparece para quem lê o PR):
//   <!-- forja-custo-ia {"v":1,"total_usd":0.42,"tokens":{...},"por_ia":[...],"tarefas":[...]} -->
//
// O custo entra na semana em que o PR foi mergeado ou fechado. PR descartado também conta:
// o token foi gasto do mesmo jeito. Por isso o "custo por PR aceito" divide TUDO o que foi gasto
// (aceitos + descartados) pelos PRs aceitos que tinham custo registrado.
// Os valores são pelo preço da API; quem usa as CLIs com assinatura vê o equivalente.
//
// Instalado pela skill observabilidade. Usado por metricas-fluxo.mjs.

export function lerCusto(corpo) {
  const m = /<!-- forja-custo-ia (\{[\s\S]*?\}) -->/.exec(String(corpo ?? ''));
  if (!m) return null;
  try {
    const j = JSON.parse(m[1]);
    return typeof j.total_usd === 'number' ? j : null;
  } catch {
    return null;
  }
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const tokensDe = (t) => (t ? (t.entrada ?? 0) + (t.cache_leitura ?? 0) + (t.cache_escrita ?? 0) + (t.saida ?? 0) : 0);
const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// mergeados e descartados: PRs da API do GitHub (com number, title, html_url, body).
export function resumoCusto(mergeados, descartados) {
  const itens = [
    ...mergeados.map((d) => ({ d, aceito: true })),
    ...descartados.map((d) => ({ d, aceito: false })),
  ]
    .map((x) => ({ ...x, c: lerCusto(x.d.body) }))
    .filter((x) => x.c);
  if (!itens.length) return null;

  const porProvedor = {};
  const porModelo = new Map();
  const porPapel = new Map();
  let total = 0, aceitos = 0, descartadosUsd = 0, tokens = 0, chamadas = 0, semPreco = 0;
  for (const { c, aceito } of itens) {
    total += c.total_usd;
    tokens += tokensDe(c.tokens);
    chamadas += c.chamadas ?? 0;
    semPreco += c.sem_preco ?? 0;
    if (aceito) aceitos++;
    else descartadosUsd += c.total_usd;
    for (const x of c.por_ia ?? []) {
      porProvedor[x.provedor] = (porProvedor[x.provedor] ?? 0) + (x.usd ?? 0);
      const k = `${x.provedor}|${x.modelo}`;
      const m = porModelo.get(k) ?? { provedor: x.provedor, modelo: x.modelo, usd: 0, tokens: 0, chamadas: 0 };
      m.usd += x.usd ?? 0;
      m.tokens += x.tokens ?? 0;
      m.chamadas += x.chamadas ?? 0;
      porModelo.set(k, m);
    }
    for (const t of c.tarefas ?? []) {
      const k = t.papel ?? 'outro';
      porPapel.set(k, (porPapel.get(k) ?? 0) + (t.usd ?? 0));
    }
  }

  return {
    totalUsd: r4(total),
    aceitosUsd: r4(total - descartadosUsd),
    descartadosUsd: r4(descartadosUsd),
    prsComCusto: itens.length,
    prsAceitosComCusto: aceitos,
    porPrAceitoUsd: aceitos ? r4(total / aceitos) : null,
    medianaPorPrUsd: r4(mediana(itens.filter((x) => x.aceito).map((x) => x.c.total_usd)) ?? 0),
    tokens,
    chamadas,
    semPreco,
    porProvedor: Object.fromEntries(Object.entries(porProvedor).map(([k, v]) => [k, r4(v)])),
    porModelo: [...porModelo.values()].map((m) => ({ ...m, usd: r4(m.usd) })).sort((a, b) => b.usd - a.usd),
    porPapel: [...porPapel.entries()].map(([papel, usd]) => ({ papel, usd: r4(usd) })).sort((a, b) => b.usd - a.usd),
    prs: itens
      .sort((a, b) => b.c.total_usd - a.c.total_usd)
      .slice(0, 25)
      .map(({ d, c, aceito }) => ({
        numero: d.number,
        titulo: d.title,
        url: d.html_url,
        aceito,
        usd: r4(c.total_usd),
        tokens: tokensDe(c.tokens),
        porIa: (c.por_ia ?? []).map((x) => ({ provedor: x.provedor, modelo: x.modelo, usd: r4(x.usd ?? 0) })),
        tarefas: (c.tarefas ?? []).slice(0, 15).map((t) => ({ id: t.id, papel: t.papel ?? null, provedor: t.provedor, modelo: t.modelo, usd: r4(t.usd ?? 0) })),
      })),
  };
}
