// Índices de qualidade inventados para o painel de exemplo (placar por IA e nota dos RFCs).
// Usa um sorteio próprio para não mudar o resto do exemplo.
import type { QualidadeIa, QualidadeIaItem, QualidadeRfc, QualidadeRfcItem } from './tipos';

const sorteio = (semente: number) => {
  let s = semente;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};
const r1 = (x: number) => Math.round(x * 10) / 10;

// base: como cada IA anda no exemplo (aceitação, retrabalho, achados graves por PR, US$ por aceito)
const IAS = [
  { nome: 'Claude', aceit: 0.78, retr: 0.12, graves: 0.25, usd: 2.4, volume: 9 },
  { nome: 'Codex', aceit: 0.7, retr: 0.18, graves: 0.4, usd: 1.9, volume: 6 },
  { nome: 'Gemini', aceit: 0.62, retr: 0.22, graves: 0.55, usd: 0.8, volume: 3 },
  { nome: 'Copilot', aceit: 0.55, retr: 0.15, graves: 0, usd: 0, volume: 2 },
];

export function qualidadeIaExemplo(t: number): QualidadeIa {
  const r = sorteio(3301 + t * 7919);
  const ias: QualidadeIaItem[] = IAS.map((b) => {
    const melhora = (t - 2) * 0.012; // ajustes de prompt e de skill ao longo das semanas
    const fechados = Math.max(1, Math.round(b.volume * (1 + t * 0.12) + r() * 3));
    const mergeados = Math.round(fechados * Math.min(0.95, b.aceit + melhora + (r() - 0.5) * 0.08));
    const retrabalho = Math.round(mergeados * Math.max(0, b.retr - melhora + (r() - 0.5) * 0.06));
    const revisados = b.nome === 'Copilot' ? 0 : Math.max(1, Math.round(mergeados * 0.7));
    const alto = Math.round(revisados * Math.max(0, b.graves - melhora * 2 + (r() - 0.5) * 0.15));
    const medio = Math.round(revisados * (0.9 + r() * 0.8));
    const baixo = Math.round(revisados * (1 + r()));
    const aceitacao = mergeados / fechados;
    const semRetr = mergeados ? 1 - retrabalho / mergeados : 0;
    const graves = revisados ? alto / revisados : null;
    const nota =
      fechados < 3
        ? null
        : Math.round(100 * (graves != null ? 0.4 * aceitacao + 0.4 * semRetr + 0.2 * (1 - Math.min(1, graves / 2)) : 0.5 * aceitacao + 0.5 * semRetr));
    return {
      nome: b.nome,
      mergeados,
      descartados: fechados - mergeados,
      aceitacaoPct: r1(100 * aceitacao),
      retrabalho,
      retrabalhoPct: mergeados ? r1((100 * retrabalho) / mergeados) : null,
      revertidos: retrabalho > 2 ? 1 : 0,
      pedidosMudancaPorPr: r1(0.3 + r() * 0.9),
      prsRevisados: revisados,
      achados: revisados ? { alto, medio, baixo } : null,
      achadosPorPr: revisados ? r1((alto + medio + baixo) / revisados) : null,
      gravesPorPr: graves == null ? null : r1(graves),
      custoPorAceitoUsd: b.usd ? Math.round(b.usd * (0.8 + r() * 0.4) * 100) / 100 : null,
      nota,
    };
  });
  ias.sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1));
  return { janelaDias: 28, ias };
}

const RFCS = [
  { id: 'RFC-4', titulo: 'RFC-0004-busca-por-data', status: 'Implementada', prs: 5, bugs: 0, inc: 0, plano: 0, prev: 10, real: 9 },
  { id: 'ADR-7', titulo: 'ADR-0007-fila-de-emails', status: 'Aceita', prs: 3, bugs: 1, inc: 0, plano: 1, prev: null, real: 6 },
  { id: 'RFC-5', titulo: 'RFC-0005-pagamentos-parcelados', status: 'Implementada', prs: 8, bugs: 3, inc: 1, plano: 2, prev: 14, real: 23 },
  { id: 'ADR-5', titulo: 'ADR-0005-cache-de-sessao', status: 'Aceita', prs: 2, bugs: 0, inc: 0, plano: 1, prev: null, real: 3 },
  { id: 'RFC-6', titulo: 'RFC-0006-exportar-relatorios', status: 'Em andamento', prs: 4, bugs: 1, inc: 0, plano: 0, prev: 7, real: 8 },
];

export function qualidadeRfcExemplo(t: number): QualidadeRfc {
  // As decisões vão entrando no índice conforme os PRs delas são mergeados.
  const ativas = RFCS.slice(0, Math.min(RFCS.length, 1 + Math.floor(t / 2)));
  const rfcs: QualidadeRfcItem[] = ativas.map((x) => {
    const desvioPct = x.prev ? r1((100 * (x.real - x.prev)) / x.prev) : null;
    const atraso = desvioPct != null && desvioPct > 0 ? Math.min(20, (desvioPct / 100) * 20) : 0;
    return {
      id: x.id,
      titulo: x.titulo,
      url: '#',
      status: x.status,
      prs: x.prs,
      bugs: x.bugs,
      incidentes: x.inc,
      mudancasPlano: x.plano,
      previstoDias: x.prev,
      realDias: x.real,
      desvioPct,
      nota: Math.round(Math.max(0, 100 - 10 * x.bugs - 25 * x.inc - 5 * x.plano - atraso)),
      prsCorrecao: [],
    };
  });
  rfcs.sort((a, b) => a.nota - b.nota);
  const notas = rfcs.map((x) => x.nota);
  return {
    janelaDias: 90,
    avaliados: rfcs.length,
    notaMedia: r1(notas.reduce((a, b) => a + b, 0) / notas.length),
    comBug: rfcs.filter((x) => x.bugs > 0).length,
    comPrazo: rfcs.filter((x) => x.previstoDias != null).length,
    rfcs,
  };
}
