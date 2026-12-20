// Custo de IA inventado para o painel de exemplo. Usa um sorteio próprio para não mudar o resto do exemplo.
import type { CustoIa, CustoPr, PrSemana, Provedor } from './tipos';

const MODELOS: { provedor: Provedor; modelo: string; papel: string; base: number }[] = [
  { provedor: 'anthropic', modelo: 'claude-opus-5-5', papel: 'codigo', base: 1.8 },
  { provedor: 'openai', modelo: 'gpt-6.3-astra', papel: 'revisao', base: 0.9 },
  { provedor: 'openai', modelo: 'gpt-6.3-astra', papel: 'frontend', base: 1.4 },
  { provedor: 'google', modelo: 'gemini-3.5-flash-lite', papel: 'volume', base: 0.06 },
  { provedor: 'anthropic', modelo: 'claude-sonnet-5-5', papel: 'codigo_mecanico', base: 0.5 },
  { provedor: 'google', modelo: 'gemini-4-neon-high', papel: 'documento_longo', base: 0.7 },
];

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

export function custoExemplo(semana: number, prs: PrSemana[]): CustoIa {
  let s = 7919 + semana * 104729;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const iaPrs = prs.filter((p) => p.ia);
  // alguns PRs de IA descartados na semana (o gasto conta mesmo assim)
  const descartados = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, k) => ({
    numero: 900 + semana * 10 + k,
    titulo: 'feat: tentativa descartada pela revisão',
    url: '#',
  }));
  const itens: CustoPr[] = [...iaPrs.map((p) => ({ ...p, aceito: true })), ...descartados.map((p) => ({ ...p, aceito: false }))].map((p) => {
    const tarefas = MODELOS.filter((_, i) => i < 2 || r() < 0.35).map((m, i) => ({
      id: `2026${String(semana).padStart(2, '0')}-${i}-${m.papel}`,
      papel: m.papel,
      provedor: m.provedor,
      modelo: m.modelo,
      usd: r4(m.base * (0.3 + r() * 1.7) * (1 - semana * 0.03)),
    }));
    const porIa = new Map<string, { provedor: Provedor; modelo: string; usd: number }>();
    for (const t of tarefas) {
      const x = porIa.get(t.modelo) ?? { provedor: t.provedor, modelo: t.modelo, usd: 0 };
      x.usd = r4(x.usd + t.usd);
      porIa.set(t.modelo, x);
    }
    const usd = r4(tarefas.reduce((a, t) => a + t.usd, 0));
    return { numero: p.numero, titulo: p.titulo, url: p.url, aceito: p.aceito, usd, tokens: Math.round(usd * 180_000), porIa: [...porIa.values()], tarefas };
  });
  for (const p of prs) p.custoUsd = itens.find((x) => x.numero === p.numero)?.usd ?? null;

  const soma = (xs: { usd: number }[]) => r4(xs.reduce((a, x) => a + x.usd, 0));
  const aceitos = itens.filter((x) => x.aceito);
  const total = soma(itens);
  const porModelo = new Map<string, CustoIa['porModelo'][number]>();
  const porPapel = new Map<string, number>();
  const porProvedor: CustoIa['porProvedor'] = {};
  for (const p of itens)
    for (const t of p.tarefas) {
      const m = porModelo.get(t.modelo) ?? { provedor: t.provedor, modelo: t.modelo, usd: 0, tokens: 0, chamadas: 0 };
      m.usd = r4(m.usd + t.usd);
      m.tokens += Math.round(t.usd * 180_000);
      m.chamadas++;
      porModelo.set(t.modelo, m);
      const papel = t.papel ?? 'outro';
      porPapel.set(papel, r4((porPapel.get(papel) ?? 0) + t.usd));
      porProvedor[t.provedor] = r4((porProvedor[t.provedor] ?? 0) + t.usd);
    }
  const ordenados = aceitos.map((x) => x.usd).sort((a, b) => a - b);
  return {
    totalUsd: total,
    aceitosUsd: soma(aceitos),
    descartadosUsd: soma(itens.filter((x) => !x.aceito)),
    prsComCusto: itens.length,
    prsAceitosComCusto: aceitos.length,
    porPrAceitoUsd: aceitos.length ? r4(total / aceitos.length) : null,
    medianaPorPrUsd: ordenados.length ? ordenados[Math.floor(ordenados.length / 2)] : 0,
    tokens: itens.reduce((a, x) => a + x.tokens, 0),
    chamadas: [...porModelo.values()].reduce((a, x) => a + x.chamadas, 0),
    semPreco: 0,
    porProvedor,
    porModelo: [...porModelo.values()].sort((a, b) => b.usd - a.usd),
    porPapel: [...porPapel.entries()].map(([papel, usd]) => ({ papel, usd })).sort((a, b) => b.usd - a.usd),
    prs: [...itens].sort((a, b) => b.usd - a.usd).slice(0, 25),
  };
}
