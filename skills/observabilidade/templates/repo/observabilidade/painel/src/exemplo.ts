// Dados de exemplo: usados em `npm run dev` quando não há metricas.json,
// ou no painel publicado com ?exemplo na URL (para mostrar o painel antes da primeira semana).
import type { Metricas, PrSemana, Risco, Semana } from './tipos';
import { custoExemplo } from './exemploCusto';
import { qualidadeIaExemplo, qualidadeRfcExemplo } from './exemploQualidade';

function aleatorio(semente: number) {
  let s = semente;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const TITULOS = [
  'feat(pagamentos): parcelamento no cartão',
  'fix(login): sessão expirando cedo demais',
  'chore(deps): atualiza o vite',
  'feat(relatorios): exportar CSV',
  'refactor(api): separa o cliente HTTP',
  'fix(carrinho): total com desconto errado',
  'docs: ADR-0007 fila de e-mails',
  'feat(busca): filtro por data',
  'test(pedidos): cobre cancelamento',
  'fix(webhook): reenvio duplicado',
  'feat(perfil): troca de foto',
  'perf(listagem): paginação no servidor',
];

export function gerarExemplo(): Metricas {
  const r = aleatorio(42);
  const semanas: Semana[] = [];
  const hoje = new Date();
  const seg = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()));
  seg.setUTCDate(seg.getUTCDate() - ((seg.getUTCDay() + 6) % 7));
  let numero = 120;

  for (let i = 9; i >= 0; i--) {
    const d = new Date(seg);
    d.setUTCDate(d.getUTCDate() - 7 * i);
    const t = 9 - i; // 0 → 9: a IA vai ganhando espaço e o fluxo melhora
    const mergeados = 14 + Math.round(r() * 10) + t;
    const prs: PrSemana[] = Array.from({ length: mergeados }, () => {
      const x = r();
      const risco: Risco = x < 0.55 ? 'baixo' : x < 0.85 ? 'medio' : 'alto';
      const ia = r() < 0.15 + t * 0.035;
      const titulo = TITULOS[Math.floor(r() * TITULOS.length)];
      return {
        numero: numero++,
        titulo,
        url: '#',
        autor: ia ? 'claude[bot]' : 'dev',
        risco,
        horas: Math.round((risco === 'alto' ? 30 : risco === 'medio' ? 10 : 3) * (0.4 + r() * 1.6) * (ia ? 1.3 : 1) * 10) / 10,
        linhas: Math.round((ia ? 380 : 160) * (0.2 + r() * 1.8)),
        ia,
        robo: risco !== 'alto',
        correcao: titulo.startsWith('fix'),
        decisao: risco === 'alto' && r() < 0.7,
        revertido: r() < 0.03,
      };
    });
    const porRisco = { baixo: 0, medio: 0, alto: 0 };
    prs.forEach((p) => porRisco[p.risco]++);
    const med = (xs: number[]) => {
      if (!xs.length) return null;
      const s = [...xs].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10;
    };
    const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
    const iaPrs = prs.filter((p) => p.ia);
    const esperando = Math.max(0, Math.round(7 - t * 0.5 + r() * 3));
    const fila = Array.from({ length: esperando }, (_, k) => ({
      numero: numero + 50 + k,
      titulo: TITULOS[Math.floor(r() * TITULOS.length)],
      url: '#',
      horas: Math.round(r() * 120 * 10) / 10,
      motivo: (r() < 0.6 ? 'risco-alto' : 'precisa-humano') as 'risco-alto' | 'precisa-humano',
    })).sort((a, b) => b.horas - a.horas);
    const revertidos = prs.filter((p) => p.revertido).map((p) => p.numero);
    const sem: Semana = {
      semana: d.toISOString().slice(0, 10),
      geradoEm: new Date(d.getTime() + 11 * 36e5).toISOString().slice(0, 19) + 'Z',
      mergeados,
      mergeadosPeloRobo: prs.filter((p) => p.robo).length,
      revertPct: pct(revertidos.length, mergeados),
      revertidos,
      gateBarrouPct: Math.round((18 + r() * 20 - t) * 10) / 10,
      prsQueRodaramGate: mergeados + 3,
      leadTimeHoras: med(prs.map((p) => p.horas ?? 0)),
      esperandoVoce: esperando,
      filaMaisAntigaHoras: fila[0]?.horas ?? 0,
      porRisco,
      fila,
      incidentes:
        i === 3 || i === 0
          ? [
              {
                numero: 200 + i,
                titulo: 'Incidente: Erro 5xx acima de 2% em /api/pedidos',
                url: '#',
                aberto: i === 0,
                postmortem: i === 3 ? { numero: 260, url: '#', revisado: true } : null,
              },
            ]
          : [],
      amostragem: { numero: 300 + i, url: '#', aberta: i === 0 },
      alertas: [],
      leadTimePorRisco: {
        baixo: med(prs.filter((p) => p.risco === 'baixo').map((p) => p.horas ?? 0)),
        medio: med(prs.filter((p) => p.risco === 'medio').map((p) => p.horas ?? 0)),
        alto: med(prs.filter((p) => p.risco === 'alto').map((p) => p.horas ?? 0)),
      },
      primeiraRevisaoHoras: Math.round((14 - t * 0.8 + r() * 6) * 10) / 10,
      tamanhoMedianoLinhas: med(prs.map((p) => p.linhas)),
      prsGrandesPct: pct(prs.filter((p) => p.linhas > 400).length, mergeados),
      correcoesPct: pct(prs.filter((p) => p.correcao).length, mergeados),
      comDecisaoPct: pct(prs.filter((p) => p.decisao).length, mergeados),
      custoIa: t >= 3 ? custoExemplo(t, prs) : null, // o custo só aparece depois que a orquestrar-ias entrou
      qualidadeIa: t >= 2 ? qualidadeIaExemplo(t) : null,
      qualidadeRfc: t >= 1 ? qualidadeRfcExemplo(t) : null,
      abertos: esperando + 4 + Math.round(r() * 6),
      parados: Math.round(r() * 3),
      ia: {
        mergeados: iaPrs.length,
        pct: pct(iaPrs.length, mergeados),
        aceitacaoPct: Math.round((55 + t * 3 + r() * 10) * 10) / 10,
        leadTimeHoras: med(iaPrs.map((p) => p.horas ?? 0)),
        humanosLeadTimeHoras: med(prs.filter((p) => !p.ia).map((p) => p.horas ?? 0)),
        revertidos: iaPrs.filter((p) => p.revertido).length,
      },
      mttrIncidenteHoras: i === 3 ? 5.5 : i === 2 ? 3 : null,
      postmortem: {
        incidentesFechados: i === 3 ? 1 : 0,
        comPostmortem: i === 3 ? 1 : 0,
        semPostmortem: [],
        acoesAbertas: i <= 3 ? 2 : 0,
        acoesAtrasadas: 0,
        acoesFechadasSemana: i === 1 ? 1 : 0,
        acoes:
          i <= 3
            ? [
                { numero: 261, titulo: 'Teste de regressão: pedido com cupom de 100%', url: '#', tipo: 'teste-regressao', dias: 7 * (3 - i) + 2 },
                { numero: 262, titulo: 'Subir src/pedidos/ para risco alto', url: '#', tipo: 'aprendizado-gate', dias: 7 * (3 - i) + 2 },
              ]
            : [],
      },
      prs,
    };
    if (esperando > 5) sem.alertas.push(`${esperando} PRs esperando você (máx. 5): ${fila.map((p) => '#' + p.numero).slice(0, 6).join(', ')}`);
    semanas.push(sem);
  }

  return {
    repo: 'exemplo/meu-projeto',
    grafanaUrl: 'http://localhost:3000',
    versao: 2,
    regua: {
      revertPctMax: 5,
      gateBarrouPctMax: 50,
      gateBarrouPctMin: 2,
      leadTimeHorasMax: 48,
      esperandoVoceMax: 5,
      prGrandeLinhas: 400,
      primeiraRevisaoHorasMax: 24,
      acaoPostmortemDiasMax: 30,
    },
    decisoes: [
      { pasta: 'docs/adr', nome: '0007-fila-de-emails', url: '#' },
      { pasta: 'docs/adr', nome: '0006-pagamentos-parcelados', url: '#' },
      { pasta: 'docs/rfc', nome: '0004-busca-por-data', url: '#' },
      { pasta: 'docs/adr', nome: '0005-cache-de-sessao', url: '#' },
    ],
    semanas,
  };
}
