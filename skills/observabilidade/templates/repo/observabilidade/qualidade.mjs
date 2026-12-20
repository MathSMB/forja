// observabilidade/qualidade.mjs
// Dois índices de qualidade, calculados com o que já existe no GitHub (só lê, não muda nada):
//
// 1. Índice de qualidade por RFC/ADR (aba Decisões). Liga cada RFC/ADR ao que aconteceu depois:
//      bugs          PRs de correção ou reverts ligados aos PRs que citam a decisão
//      incidentes    issues com label "incidente" que citam a decisão ou um PR dela
//      mudancasPlano commits no arquivo da RFC/ADR depois que o primeiro PR dela foi aberto
//      previsto/real "Prazo previsto" do cabeçalho da RFC contra o tempo entre o primeiro PR aberto
//                    e o último mergeado
//    Nota de 0 a 100: começa em 100 e perde pontos por bug, incidente, mudança no plano e atraso
//    (pesos em config.json, "qualidade.pesosRfc").
//
// 2. Placar de qualidade por IA (aba IA). Para cada IA (Claude, Codex, Gemini, Copilot...):
//      aceitação     mergeados / (mergeados + descartados)
//      retrabalho    PRs dela que depois precisaram de correção (fix que cita o PR) ou foram revertidos
//      pedidos de mudança  revisões "Request changes" de pessoas, por PR
//      achados       achados da revisão cruzada da orquestrar-ias, por PR (alto, médio, baixo)
//    Nota de 0 a 100: 40% aceitação, 40% sem retrabalho, 20% poucos achados graves.
//    Sem achados registrados, fica 50% aceitação e 50% sem retrabalho.
//
// São indicadores, não sentença: servem para comparar ao longo do tempo e achar onde olhar.
// Instalado pela skill observabilidade. Usado por metricas-fluxo.mjs.

import { lerCusto } from './custo-ia.mjs';

const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const pct = (a, b) => (b ? r1((100 * a) / b) : null);
const dias = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const nomesLabels = (d) => (d.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));

export const PESOS_RFC = { bug: 10, incidente: 25, mudancaPlano: 5, atrasoMax: 20 };

// "RFC-0003", "rfc 3", "ADR#12", "docs/rfc/RFC-0003-x.md" -> "RFC-3", "ADR-12"
export function idsDecisao(texto) {
  const ids = new Set();
  for (const m of String(texto ?? '').matchAll(/\b(ADR|RFC)[-\s#:_]*0*(\d{1,5})\b/gi)) ids.add(`${m[1].toUpperCase()}-${Number(m[2])}`);
  return [...ids];
}

// Arquivo de decisão -> id. "RFC-0003-busca" -> RFC-3; "0007-fila" em docs/adr -> ADR-7.
export function idDoArquivo(pasta, nome) {
  const direto = idsDecisao(nome)[0];
  if (direto) return direto;
  const n = /^0*(\d{1,5})/.exec(nome)?.[1];
  if (!n) return null;
  const tipo = /adr|decis/i.test(pasta) ? 'ADR' : 'RFC';
  return `${tipo}-${Number(n)}`;
}

// PRs citados num texto: "#123", "/pull/123", "Reverts dono/repo#123"
export function refsPr(texto) {
  const ns = new Set();
  for (const m of String(texto ?? '').matchAll(/(?:#|\/pull\/)(\d{1,7})\b/g)) ns.add(Number(m[1]));
  return [...ns];
}

export const ehRevert = (d) => /^revert/i.test(d.title ?? '');
export const ehCorrecao = (d) =>
  /^(fix|hotfix|bugfix)(\(.+\))?!?:/i.test(d.title ?? '') ||
  /^hotfix/i.test(d.head?.ref ?? '') ||
  nomesLabels(d).some((l) => ['bug', 'hotfix', 'incidente'].includes(l));

// Lê do texto da RFC/ADR o prazo previsto (em dias) e o status.
// Aceita "Prazo previsto: 10 dias", "| Prazo previsto | 2 semanas |", "**Prazo previsto:** 3 sem".
export function lerCabecalho(texto) {
  const t = String(texto ?? '');
  const p = /prazo\s+previsto\**\s*[:|]\s*\**\s*(\d+(?:[.,]\d+)?)\s*(dias?|d\b|semanas?|sem\b|meses|m[eê]s)/i.exec(t);
  let previstoDias = null;
  if (p) {
    const n = Number(p[1].replace(',', '.'));
    previstoDias = /^sem/i.test(p[2]) ? n * 7 : /^m/i.test(p[2]) ? n * 30 : n;
  }
  const s = /status\**\s*[:|]\s*\**\s*([A-Za-zÀ-ú ]+?)\s*(?:\||\*|\n|$)/i.exec(t);
  return { previstoDias, status: s ? s[1].trim() : null };
}

// prs: PRs mergeados na janela (com number, title, body, labels, created_at, merged_at)
// incidentes: issues de incidente na janela (number, title, body)
// arquivos: { [id]: { nome, url, previstoDias, status, commits: [datas ISO] } }
export function indiceRfc({ prs, incidentes = [], arquivos = {}, pesos = {} }) {
  const w = { ...PESOS_RFC, ...pesos };
  const porId = new Map();
  const pegar = (id) => {
    if (!porId.has(id)) porId.set(id, { id, prs: [], bugs: new Set(), incidentes: new Set() });
    return porId.get(id);
  };
  const correcoes = prs.filter((d) => ehCorrecao(d) || ehRevert(d));
  for (const d of prs.filter((d) => !ehCorrecao(d) && !ehRevert(d)))
    for (const id of idsDecisao(d.body)) pegar(id).prs.push(d);

  const idsDoPr = new Map();
  for (const x of porId.values()) for (const d of x.prs) idsDoPr.set(d.number, [...(idsDoPr.get(d.number) ?? []), x.id]);
  const ligados = (texto) => new Set([...idsDecisao(texto), ...refsPr(texto).flatMap((n) => idsDoPr.get(n) ?? [])]);

  for (const c of correcoes) for (const id of ligados(`${c.title}\n${c.body}`)) if (porId.has(id)) pegar(id).bugs.add(c.number);
  for (const i of incidentes) for (const id of ligados(`${i.title}\n${i.body}`)) if (porId.has(id)) pegar(id).incidentes.add(i.number);

  const lista = [...porId.values()].map((x) => {
    const arq = arquivos[x.id] ?? {};
    const inicio = x.prs.map((d) => d.created_at).sort()[0];
    const fim = x.prs.map((d) => d.merged_at).filter(Boolean).sort().at(-1);
    const realDias = inicio && fim ? r1(Math.max(0, dias(inicio, fim))) : null;
    const previstoDias = arq.previstoDias ?? null;
    const desvioPct = previstoDias && realDias != null ? r1((100 * (realDias - previstoDias)) / previstoDias) : null;
    const mudancasPlano = inicio ? (arq.commits ?? []).filter((c) => c > inicio).length : 0;
    const atraso = desvioPct != null && desvioPct > 0 ? Math.min(w.atrasoMax, (desvioPct / 100) * w.atrasoMax) : 0;
    const nota = Math.round(
      Math.max(0, 100 - w.bug * x.bugs.size - w.incidente * x.incidentes.size - w.mudancaPlano * mudancasPlano - atraso),
    );
    return {
      id: x.id,
      titulo: arq.nome ?? x.id,
      url: arq.url ?? null,
      status: arq.status ?? null,
      prs: x.prs.length,
      bugs: x.bugs.size,
      incidentes: x.incidentes.size,
      mudancasPlano,
      previstoDias,
      realDias,
      desvioPct,
      nota,
      prsCorrecao: [...x.bugs].slice(0, 10),
    };
  });
  lista.sort((a, b) => a.nota - b.nota || b.prs - a.prs);
  const notas = lista.map((x) => x.nota);
  return {
    avaliados: lista.length,
    notaMedia: notas.length ? r1(notas.reduce((a, b) => a + b, 0) / notas.length) : null,
    comBug: lista.filter((x) => x.bugs > 0).length,
    comPrazo: lista.filter((x) => x.previstoDias != null).length,
    rfcs: lista.slice(0, 30),
  };
}

// Quem fez o PR. Primeiro o bloco de custo da orquestrar-ias (a IA que mais gastou em tarefas que
// não são revisão); depois ramo, autor e assinatura no corpo. Configurável em "qualidade.quem".
export const QUEM_PADRAO = [
  { nome: 'Claude', padroes: ['claude/', 'claude[bot]', 'Generated with Claude Code', 'Co-Authored-By: Claude'] },
  { nome: 'Codex', padroes: ['codex/', 'chatgpt-codex-connector[bot]', 'Codex'] },
  { nome: 'Gemini', padroes: ['gemini/', 'agy/', 'gemini-code-assist[bot]', 'Gemini'] },
  { nome: 'Copilot', padroes: ['copilot/', 'Copilot', 'copilot-swe-agent[bot]'] },
  { nome: 'Cursor', padroes: ['cursor/', 'Cursor Agent'] },
  { nome: 'Devin', padroes: ['devin/', 'devin-ai-integration[bot]'] },
];
const NOME_PROVEDOR = { anthropic: 'Claude', openai: 'Codex', google: 'Gemini' };

export function quemFez(d, quem = QUEM_PADRAO) {
  const custo = lerCusto(d.body);
  if (custo) {
    const soma = {};
    for (const t of custo.tarefas ?? []) if (t.papel !== 'revisao') soma[t.provedor] = (soma[t.provedor] ?? 0) + (t.usd ?? 0);
    const top = Object.entries(soma).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (top && NOME_PROVEDOR[top]) return NOME_PROVEDOR[top];
  }
  const ramo = d.head?.ref ?? '';
  const autor = d.user?.login ?? '';
  const corpo = String(d.body ?? '').toLowerCase();
  for (const q of quem) {
    for (const p of q.padroes) {
      if (p.endsWith('/') ? ramo.startsWith(p) : autor === p || corpo.includes(p.toLowerCase())) return q.nome;
    }
  }
  return 'Outra IA';
}

// Achados da revisão cruzada que vieram no bloco de custo (tarefas com papel "revisao").
export function achadosDoPr(corpo) {
  const c = lerCusto(corpo);
  const revs = (c?.tarefas ?? []).filter((t) => t.papel === 'revisao' && t.achados);
  if (!revs.length) return null;
  return revs.reduce(
    (s, t) => ({ alto: s.alto + (t.achados.alto ?? 0), medio: s.medio + (t.achados.medio ?? 0), baixo: s.baixo + (t.achados.baixo ?? 0), rodadas: s.rodadas + 1 }),
    { alto: 0, medio: 0, baixo: 0, rodadas: 0 },
  );
}

// mergeados e descartados: PRs de IA da janela (detalhes da API, com head, user, body).
// correcoes: PRs mergeados de correção ou revert na janela (title, body).
// pedidosMudanca: Map número do PR -> revisões "Request changes" de pessoas.
export function placarIa({ mergeados, descartados, correcoes = [], pedidosMudanca = new Map(), quem, minimoPrs = 3 }) {
  const corrigidos = new Set();
  for (const c of correcoes) for (const n of refsPr(`${c.title}\n${c.body}`)) corrigidos.add(n);
  const grupos = new Map();
  const pegar = (nome) => {
    if (!grupos.has(nome)) grupos.set(nome, { nome, mergeados: [], descartados: [] });
    return grupos.get(nome);
  };
  for (const d of mergeados) pegar(quemFez(d, quem)).mergeados.push(d);
  for (const d of descartados) pegar(quemFez(d, quem)).descartados.push(d);

  const ias = [...grupos.values()].map((g) => {
    const m = g.mergeados.length;
    const fechados = m + g.descartados.length;
    const retrabalho = g.mergeados.filter((d) => corrigidos.has(d.number)).length;
    const revertidos = g.mergeados.filter((d) => correcoes.some((c) => ehRevert(c) && refsPr(c.body).includes(d.number))).length;
    const achados = [...g.mergeados, ...g.descartados].map((d) => achadosDoPr(d.body)).filter(Boolean);
    const soma = achados.reduce((s, a) => ({ alto: s.alto + a.alto, medio: s.medio + a.medio, baixo: s.baixo + a.baixo }), { alto: 0, medio: 0, baixo: 0 });
    const pedidos = g.mergeados.map((d) => pedidosMudanca.get(d.number) ?? 0);
    const custos = g.mergeados.map((d) => lerCusto(d.body)?.total_usd).filter((x) => typeof x === 'number');
    const gastoTotal = [...g.mergeados, ...g.descartados].map((d) => lerCusto(d.body)?.total_usd ?? 0).reduce((a, b) => a + b, 0);

    const aceitacao = fechados ? m / fechados : null;
    const semRetrabalho = m ? 1 - retrabalho / m : null;
    const gravesPorPr = achados.length ? soma.alto / achados.length : null;
    let nota = null;
    if (fechados >= minimoPrs && aceitacao != null) {
      nota =
        gravesPorPr != null
          ? 0.4 * aceitacao + 0.4 * (semRetrabalho ?? 0) + 0.2 * (1 - Math.min(1, gravesPorPr / 2))
          : 0.5 * aceitacao + 0.5 * (semRetrabalho ?? 0);
      nota = Math.round(100 * nota);
    }
    return {
      nome: g.nome,
      mergeados: m,
      descartados: g.descartados.length,
      aceitacaoPct: pct(m, fechados),
      retrabalho,
      retrabalhoPct: pct(retrabalho, m),
      revertidos,
      pedidosMudancaPorPr: m ? r1(pedidos.reduce((a, b) => a + b, 0) / m) : null,
      prsRevisados: achados.length,
      achados: achados.length ? soma : null,
      achadosPorPr: achados.length ? r1((soma.alto + soma.medio + soma.baixo) / achados.length) : null,
      gravesPorPr: r1(gravesPorPr),
      custoPorAceitoUsd: custos.length && m ? Math.round((gastoTotal / m) * 1e4) / 1e4 : null,
      nota,
    };
  });
  ias.sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || b.mergeados - a.mergeados);
  return { ias };
}
