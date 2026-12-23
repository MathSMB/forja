// observabilidade/metricas-fluxo.mjs
// Mede o fluxo de PRs da última semana e grava em metricas.json (lido pelo painel).
// Só lê: labels, execuções e merges que o quality gate produz. Não muda nada no fluxo do PR.
// (O collect-metrics.mjs do gate mede a qualidade do código para a catraca; este mede o fluxo.)
//
// As 4 métricas:
//   revertPct          PRs de revert mergeados / PRs mergeados na semana
//   gateBarrouPct      PRs com pelo menos uma execução vermelha do quality-gate / PRs que rodaram o gate
//   leadTimeHoras      mediana de horas entre abrir e mergear
//   esperandoVoce      PRs abertos com risco-alto ou precisa-humano
// E ainda: quantos o robô mergeou (merge feito pelo github-actions[bot]).
//
// Métricas de apoio (versão 2, lidas pelo painel em React):
//   primeiraRevisaoHoras   mediana entre abrir o PR e a primeira revisão de outra pessoa
//   tamanhoMedianoLinhas   mediana de linhas mudadas (adições + remoções) por PR mergeado
//   prsGrandesPct          PRs mergeados com mais de regua.prGrandeLinhas linhas
//   leadTimePorRisco       mediana até o merge, separada por risco (baixo, médio, alto)
//   correcoesPct           PRs de correção (fix:, hotfix, label bug) / mergeados: proxy do retrabalho (DORA)
//   comDecisaoPct          PRs que citam um ADR/RFC / mergeados
//   ia                     PRs feitos por IA (config "ia"): quantos, aceitação e tempo até o merge
//   custoIa                quanto a IA gastou nos PRs fechados na semana (bloco da orquestrar-ias; ver custo-ia.mjs)
//   qualidadeIa            placar de qualidade por IA nos últimos 28 dias (ver qualidade.mjs)
//   qualidadeRfc           índice de qualidade por RFC/ADR nos últimos 90 dias (ver qualidade.mjs)
//   abertos, parados       PRs abertos e os parados há mais de 7 dias
//   mttrIncidenteHoras     mediana entre abrir e fechar os incidentes fechados na semana
//   postmortem             incidentes fechados com e sem postmortem e as ações que saíram deles
//   prs                    a lista dos PRs mergeados na semana (para a tabela do painel)
//
// Uso (no CI): node observabilidade/metricas-fluxo.mjs --saida .painel/metricas.json >> "$GITHUB_OUTPUT"
// Saída: estourou=true|false e semana=AAAA-MM-DD; se estourou, .observabilidade-fluxo/alertas.md
// Variáveis: GITHUB_TOKEN (ou GH_TOKEN) e GITHUB_REPOSITORY. Node 18 ou mais novo.
//
// Instalado pela skill observabilidade.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { flagsVencidas } from './flags-vencidas.mjs';
import { lerCusto, resumoCusto } from './custo-ia.mjs';
import { ehCorrecao, ehRevert, idDoArquivo, idsDecisao, indiceRfc, lerCabecalho, placarIa } from './qualidade.mjs';

const API = process.env.GITHUB_API_URL ?? 'https://api.github.com';
const TOKEN = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '';
const REPO = process.env.GITHUB_REPOSITORY;
const args = process.argv.slice(2);
const saida = args.includes('--saida') ? args[args.indexOf('--saida') + 1] : 'metricas.json';
const DIAS = 7;

const fluxo = JSON.parse(readFileSync("observabilidade/config.json", "utf8"));
const regua = {
  revertPctMax: 5,
  gateBarrouPctMax: 50,
  gateBarrouPctMin: 2,
  leadTimeHorasMax: 48,
  esperandoVoceMax: 5,
  prGrandeLinhas: 400,
  primeiraRevisaoHorasMax: 24,
  acaoPostmortemDiasMax: 30,
  ...(fluxo.regua ?? {}),
};
const ia = {
  branches: ['claude/', 'codex/', 'copilot/', 'cursor/', 'devin/'],
  autores: ['Copilot', 'copilot-swe-agent[bot]', 'devin-ai-integration[bot]', 'claude[bot]'],
  labels: ['ia'],
  corpo: ['Generated with Claude Code', 'Co-Authored-By: Claude', 'Codex'],
  ...(fluxo.ia ?? {}),
};
const pastasDecisao = fluxo.pastasDecisao ?? ['docs/adr', 'docs/rfc', 'docs/decisoes', 'adr', 'rfc'];
// Um workflow ou uma lista. Com o gate: "quality-gate.yml" (testes e segurança rodam dentro dele).
// Sem o gate, só com as skills de verificação: ["testes.yml", "seguranca.yml"].
const workflowsGate = [fluxo.workflowGate ?? 'quality-gate.yml'].flat();
// Índices de qualidade: janelas maiores que a semana, porque RFC e IA precisam de amostra.
const qualidade = { janelaIaDias: 28, janelaRfcDias: 90, minimoPrsIa: 3, pesosRfc: {}, ...(fluxo.qualidade ?? {}) };

async function api(caminho, params = {}, { opcional = false } = {}) {
  const url = new URL(API + caminho);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'quality-gate-metricas-fluxo',
    },
  });
  if (opcional && r.status === 404) return null;
  if (!r.ok) throw new Error(`${r.status} em ${caminho}: ${await r.text()}`);
  return r.json();
}

async function buscar(q) {
  const itens = [];
  for (let pagina = 1; pagina <= 10; pagina++) {
    const r = await api('/search/issues', { q, per_page: 100, page: pagina });
    itens.push(...r.items);
    if (r.items.length < 100) break;
  }
  return itens;
}

const horas = (a, b) => (new Date(b) - new Date(a)) / 36e5;
const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const pct = (a, b) => (b ? r1((100 * a) / b) : 0);

const agora = new Date();
const desde = new Date(agora - DIAS * 864e5).toISOString().slice(0, 10);
const seg = new Date(agora);
seg.setUTCDate(seg.getUTCDate() - ((seg.getUTCDay() + 6) % 7));
const semana = seg.toISOString().slice(0, 10);

// PRs mergeados na semana
const mergeados = await buscar(`repo:${REPO} is:pr is:merged merged:>=${desde}`);
// Detalhes de PR com cache: a semana e a janela do placar de IA pedem os mesmos PRs.
const cachePr = new Map();
const detalhe = (n) => {
  if (!cachePr.has(n)) cachePr.set(n, api(`/repos/${REPO}/pulls/${n}`));
  return cachePr.get(n);
};
const detalhes = await Promise.all(mergeados.map((p) => detalhe(p.number)));
const peloRobo = detalhes.filter((d) => d.merged_by?.login === 'github-actions[bot]');
const leadTimes = detalhes.filter((d) => d.merged_at).map((d) => horas(d.created_at, d.merged_at));

// Feito por IA? Ramo, autor, label ou assinatura no corpo (configurável em "ia" no config.json)
const ehIA = (d) =>
  ia.branches.some((b) => (d.head?.ref ?? '').startsWith(b)) ||
  ia.autores.includes(d.user?.login) ||
  (d.labels ?? []).some((l) => ia.labels.includes(l.name)) ||
  ia.corpo.some((t) => (d.body ?? '').toLowerCase().includes(t.toLowerCase()));

// Primeira revisão de outra pessoa (não conta o autor nem bots)
const revisoes = await Promise.all(
  detalhes.map((d) => api(`/repos/${REPO}/pulls/${d.number}/reviews`, { per_page: 100 }).catch(() => [])),
);
const primeiraRevisao = detalhes.map((d, i) => {
  const r = revisoes[i]
    .filter((x) => x.user && x.user.login !== d.user?.login && x.user.type !== 'Bot' && x.submitted_at)
    .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at))[0];
  return r ? horas(d.created_at, r.submitted_at) : null;
});

const riscoDe = (ls) => (ls.includes('risco-alto') ? 'alto' : ls.includes('risco-medio') ? 'medio' : 'baixo');
const linhas = (d) => (d.additions ?? 0) + (d.deletions ?? 0);
const citaDecisao = (d) => {
  const corpo = d.body ?? '';
  if (/RFC\/ADR:\s*(n\/a|na|nenhum|-)\s*$/im.test(corpo)) return false;
  return /\b(ADR|RFC)[-\s#:]*\d+/i.test(corpo) || pastasDecisao.some((p) => corpo.includes(p + '/'));
};

// Reverts (o botão Revert do GitHub cria título "Revert ..." e corpo "Reverts dono/repo#N")
const reverts = mergeados.filter((p) => /^revert/i.test(p.title));
const revertidos = reverts
  .map((p) => /Reverts\s+(?:\S+)?#(\d+)/.exec(p.body ?? '')?.[1])
  .filter(Boolean)
  .map(Number);

// Quanto o gate barra: por branch de PR que rodou o gate (ou as verificações) na semana
const execucoes = [];
for (const workflowGate of workflowsGate) {
  try {
    for (let pagina = 1; pagina <= 10; pagina++) {
      const r = await api(`/repos/${REPO}/actions/workflows/${workflowGate}/runs`, {
        event: 'pull_request',
        created: `>=${desde}`,
        per_page: 100,
        page: pagina,
      });
      execucoes.push(...r.workflow_runs);
      if (r.workflow_runs.length < 100) break;
    }
  } catch (e) {
    console.error(`::warning::Não consegui ler as execuções de ${workflowGate}: ${e.message.slice(0, 120)}`);
  }
}
const porBranch = new Map();
for (const e of execucoes.filter((e) => e.status === 'completed' && e.conclusion !== 'cancelled' && e.conclusion !== 'skipped')) {
  porBranch.set(e.head_branch, (porBranch.get(e.head_branch) ?? false) || e.conclusion === 'failure');
}
const barrados = [...porBranch.entries()].filter(([, falhou]) => falhou).map(([b]) => b);

// Fila esperando você
const fila = new Map();
for (const label of ['risco-alto', 'precisa-humano']) {
  for (const p of await buscar(`repo:${REPO} is:pr is:open draft:false label:${label}`)) fila.set(p.number, p);
}
const filaLista = [...fila.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const nomes = (p) => (p.labels ?? []).map((l) => l.name);

// Como os merges se dividiram por risco (labels do robô; sem label = baixo)
const porRisco = { baixo: 0, medio: 0, alto: 0 };
const leadPorRisco = { baixo: [], medio: [], alto: [] };
for (const d of detalhes) {
  const r = riscoDe((d.labels ?? []).map((l) => l.name));
  porRisco[r]++;
  if (d.merged_at) leadPorRisco[r].push(horas(d.created_at, d.merged_at));
}

// PRs feitos por IA: aceitação = mergeados / fechados na semana (mergeados ou não)
const fechadosSemMerge = await buscar(`repo:${REPO} is:pr is:closed is:unmerged closed:>=${desde}`);
const fechadosDet = await Promise.all(fechadosSemMerge.slice(0, 100).map((p) => detalhe(p.number)));
const iaMerge = detalhes.filter(ehIA);
const iaFechados = fechadosDet.filter(ehIA);
const humanos = detalhes.filter((d) => !ehIA(d));
const leadDe = (xs) => r1(mediana(xs.map((d) => horas(d.created_at, d.merged_at))));
// Custo de IA: do bloco que a orquestrar-ias põe no corpo do PR (mergeados e descartados)
const custoIa = resumoCusto(detalhes, fechadosDet);

// ---------- Índices de qualidade (qualidade.mjs) ----------
const desdeDe = (d) => new Date(agora - d * 864e5).toISOString().slice(0, 10);
const desdeIa = desdeDe(qualidade.janelaIaDias);
const desdeRfc = desdeDe(Math.max(qualidade.janelaRfcDias, qualidade.janelaIaDias));
// A busca já traz título, corpo, labels e datas: basta para o índice de RFC e para achar correções.
const mergeadosJanela = (await buscar(`repo:${REPO} is:pr is:merged merged:>=${desdeRfc}`)).map((p) => ({
  ...p,
  merged_at: p.pull_request?.merged_at ?? p.closed_at,
}));
const correcoesJanela = mergeadosJanela.filter((d) => ehCorrecao(d) || ehRevert(d));

// Placar por IA: detalhes (ramo e autor) dos PRs da janela, e os "Request changes" de pessoas.
let qualidadeIa = null;
try {
  const recentes = mergeadosJanela.filter((p) => p.merged_at >= desdeIa).slice(0, 150);
  const mergeadosIa = (await Promise.all(recentes.map((p) => detalhe(p.number)))).filter(ehIA);
  const descartadosBusca = await buscar(`repo:${REPO} is:pr is:closed is:unmerged closed:>=${desdeIa}`);
  const descartadosIa = (await Promise.all(descartadosBusca.slice(0, 100).map((p) => detalhe(p.number)))).filter(ehIA);
  const pedidosMudanca = new Map();
  await Promise.all(
    mergeadosIa.map(async (d) => {
      const rs = await api(`/repos/${REPO}/pulls/${d.number}/reviews`, { per_page: 100 }).catch(() => []);
      pedidosMudanca.set(d.number, rs.filter((x) => x.state === 'CHANGES_REQUESTED' && x.user?.type !== 'Bot').length);
    }),
  );
  qualidadeIa = {
    janelaDias: qualidade.janelaIaDias,
    ...placarIa({
      mergeados: mergeadosIa,
      descartados: descartadosIa,
      correcoes: correcoesJanela.filter((c) => c.merged_at >= desdeIa),
      pedidosMudanca,
      quem: fluxo.qualidade?.quem,
      minimoPrs: qualidade.minimoPrsIa,
    }),
  };
} catch (e) {
  console.error(`::warning::Não consegui montar o placar de qualidade por IA: ${e.message.slice(0, 160)}`);
}

// Arquivos de decisão (ADR/RFC) de todas as pastas: o painel lista os recentes e o índice lê o cabeçalho.
const arquivosDecisao = [];
for (const pasta of pastasDecisao) {
  const itens = await api(`/repos/${REPO}/contents/${pasta}`, {}, { opcional: true }).catch(() => null);
  if (!Array.isArray(itens)) continue;
  for (const it of itens.filter((x) => x.type === 'file' && /\.(md|mdx)$/i.test(x.name) && !/^(readme|template|index)/i.test(x.name)))
    arquivosDecisao.push({ pasta, nome: it.name.replace(/\.mdx?$/i, ''), url: it.html_url, caminho: it.path });
}

// Índice por RFC/ADR: só das decisões citadas por PRs da janela (no máximo 30 arquivos lidos).
let qualidadeRfc = null;
try {
  const janelaRfc = mergeadosJanela.filter((p) => p.merged_at >= desdeDe(qualidade.janelaRfcDias));
  const citadas = new Set(janelaRfc.flatMap((d) => idsDecisao(d.body)));
  const arquivos = {};
  for (const a of arquivosDecisao) {
    const id = idDoArquivo(a.pasta, a.nome);
    if (!id || !citadas.has(id) || arquivos[id] || Object.keys(arquivos).length >= 30) continue;
    const conteudo = await api(`/repos/${REPO}/contents/${a.caminho}`).catch(() => null);
    const texto = conteudo?.content ? Buffer.from(conteudo.content, 'base64').toString('utf8') : '';
    const commits = await api(`/repos/${REPO}/commits`, { path: a.caminho, per_page: 100 }).catch(() => []);
    arquivos[id] = { nome: a.nome, url: a.url, ...lerCabecalho(texto), commits: commits.map((c) => c.commit?.committer?.date).filter(Boolean) };
  }
  const incidentesRfc = await buscar(`repo:${REPO} is:issue label:incidente created:>=${desdeDe(qualidade.janelaRfcDias)}`);
  qualidadeRfc = {
    janelaDias: qualidade.janelaRfcDias,
    ...indiceRfc({ prs: janelaRfc, incidentes: incidentesRfc, arquivos, pesos: qualidade.pesosRfc }),
  };
} catch (e) {
  console.error(`::warning::Não consegui montar o índice de qualidade dos RFCs: ${e.message.slice(0, 160)}`);
}

// PRs abertos e parados (sem atualização há mais de 7 dias)
const abertos = await buscar(`repo:${REPO} is:pr is:open draft:false`);
const parados = abertos.filter((p) => horas(p.updated_at, agora) > 7 * 24);

// Incidentes e amostragem (issues abertas pelos outros workflows)
const incidentes = await buscar(`repo:${REPO} is:issue label:incidente created:>=${desde}`);
const incidentesFechados = await buscar(`repo:${REPO} is:issue label:incidente is:closed closed:>=${desde}`);
// Postmortems: PRs com a label postmortem ligam-se ao incidente pela linha "Incidente: #N" do corpo
const desde90 = new Date(agora - 90 * 864e5).toISOString().slice(0, 10);
const postmortemDe = new Map();
for (const p of await buscar(`repo:${REPO} is:pr label:postmortem created:>=${desde90}`)) {
  const n = /Incidente:\s*#(\d+)/i.exec(p.body ?? '')?.[1];
  if (n && !postmortemDe.has(Number(n)))
    postmortemDe.set(Number(n), { numero: p.number, url: p.html_url, revisado: Boolean(p.pull_request?.merged_at) });
}
const precisaPostmortem = (i) => i.state_reason !== 'not_planned' && !(i.labels ?? []).some((l) => l.name === 'sem-postmortem');
const TIPOS_ACAO = ['teste-regressao', 'aprendizado-gate', 'deteccao'];
const tipoAcao = (i) => (i.labels ?? []).map((l) => l.name).find((n) => TIPOS_ACAO.includes(n)) ?? 'outra';
const acoesAbertas = await buscar(`repo:${REPO} is:issue is:open label:acao-postmortem`);
const acoesFechadas = await buscar(`repo:${REPO} is:issue is:closed label:acao-postmortem closed:>=${desde}`);
const diasAberta = (i) => Math.floor(horas(i.created_at, agora) / 24);
const fechadosComPm = incidentesFechados.filter(precisaPostmortem);

const amostra = (await buscar(`repo:${REPO} is:issue in:title "Revisão por amostragem" created:>=${desde}`))[0];

const dado = {
  semana,
  geradoEm: agora.toISOString().slice(0, 19) + 'Z',
  mergeados: mergeados.length,
  mergeadosPeloRobo: peloRobo.length,
  revertPct: pct(reverts.length, mergeados.length),
  revertidos,
  gateBarrouPct: pct(barrados.length, porBranch.size),
  prsQueRodaramGate: porBranch.size,
  leadTimeHoras: r1(mediana(leadTimes)),
  esperandoVoce: filaLista.length,
  filaMaisAntigaHoras: r1(Math.max(0, ...filaLista.map((p) => horas(p.created_at, agora)))),
  porRisco,
  leadTimePorRisco: Object.fromEntries(Object.entries(leadPorRisco).map(([k, v]) => [k, r1(mediana(v))])),
  primeiraRevisaoHoras: r1(mediana(primeiraRevisao.filter((x) => x != null))),
  tamanhoMedianoLinhas: r1(mediana(detalhes.map(linhas))),
  prsGrandesPct: pct(detalhes.filter((d) => linhas(d) > regua.prGrandeLinhas).length, detalhes.length),
  correcoesPct: pct(detalhes.filter(ehCorrecao).length, detalhes.length),
  comDecisaoPct: pct(detalhes.filter(citaDecisao).length, detalhes.length),
  custoIa,
  qualidadeIa,
  qualidadeRfc,
  abertos: abertos.length,
  parados: parados.length,
  ia: {
    mergeados: iaMerge.length,
    pct: pct(iaMerge.length, detalhes.length),
    aceitacaoPct: iaMerge.length + iaFechados.length ? pct(iaMerge.length, iaMerge.length + iaFechados.length) : null,
    leadTimeHoras: leadDe(iaMerge),
    humanosLeadTimeHoras: leadDe(humanos),
    revertidos: iaMerge.filter((d) => revertidos.includes(d.number)).length,
  },
  mttrIncidenteHoras: r1(mediana(incidentesFechados.map((i) => horas(i.created_at, i.closed_at)))),
  prs: [...detalhes]
    .sort((a, b) => b.merged_at.localeCompare(a.merged_at))
    .slice(0, 100)
    .map((d) => ({
      numero: d.number,
      titulo: d.title,
      url: d.html_url,
      autor: d.user?.login ?? '',
      risco: riscoDe((d.labels ?? []).map((l) => l.name)),
      horas: r1(horas(d.created_at, d.merged_at)),
      linhas: linhas(d),
      ia: ehIA(d),
      robo: d.merged_by?.login === 'github-actions[bot]',
      correcao: ehCorrecao(d),
      decisao: citaDecisao(d),
      revertido: revertidos.includes(d.number),
      custoUsd: lerCusto(d.body)?.total_usd ?? null,
    })),
  fila: filaLista.slice(0, 20).map((p) => ({
    numero: p.number,
    titulo: p.title,
    url: p.html_url,
    horas: r1(horas(p.created_at, agora)),
    motivo: nomes(p).includes('precisa-humano') ? 'precisa-humano' : 'risco-alto',
  })),
  incidentes: incidentes.map((i) => ({
    numero: i.number,
    titulo: i.title,
    url: i.html_url,
    aberto: i.state === 'open',
    postmortem: postmortemDe.get(i.number) ?? null,
  })),
  postmortem: {
    incidentesFechados: fechadosComPm.length,
    comPostmortem: fechadosComPm.filter((i) => postmortemDe.has(i.number)).length,
    semPostmortem: fechadosComPm
      .filter((i) => !postmortemDe.has(i.number))
      .map((i) => ({ numero: i.number, titulo: i.title, url: i.html_url })),
    acoesAbertas: acoesAbertas.length,
    acoesAtrasadas: acoesAbertas.filter((i) => diasAberta(i) > regua.acaoPostmortemDiasMax).length,
    acoesFechadasSemana: acoesFechadas.length,
    acoes: [...acoesAbertas]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(0, 15)
      .map((i) => ({ numero: i.number, titulo: i.title, url: i.html_url, tipo: tipoAcao(i), dias: diasAberta(i) })),
  },
  amostragem: amostra ? { numero: amostra.number, url: amostra.html_url, aberta: amostra.state === 'open' } : null,
};

const alertas = [];
const br = (x) => String(x).replace('.', ',');
const lista = (ns) => ns.slice(0, 15).map((n) => `#${n}`).join(', ');
if (dado.revertPct > regua.revertPctMax)
  alertas.push(`Revert em ${br(dado.revertPct)}% (máx. ${regua.revertPctMax}%). Revertidos: ${lista(revertidos) || 'não identificados'}`);
if (porBranch.size >= 5 && dado.gateBarrouPct > regua.gateBarrouPctMax)
  alertas.push(`O gate barrou ${br(dado.gateBarrouPct)}% dos PRs (máx. ${regua.gateBarrouPctMax}%). Branches: ${barrados.slice(0, 15).join(', ')}`);
if (porBranch.size >= 10 && dado.gateBarrouPct < regua.gateBarrouPctMin)
  alertas.push(`O gate barrou só ${br(dado.gateBarrouPct)}% (mín. ${regua.gateBarrouPctMin}%): ele pode estar frouxo.`);
if (dado.leadTimeHoras != null && dado.leadTimeHoras > regua.leadTimeHorasMax)
  alertas.push(`Tempo até o merge (mediana) em ${br(dado.leadTimeHoras)} h (máx. ${regua.leadTimeHorasMax} h).`);
if (dado.esperandoVoce > regua.esperandoVoceMax)
  alertas.push(`${dado.esperandoVoce} PRs esperando você (máx. ${regua.esperandoVoceMax}): ${lista(filaLista.map((p) => p.number))}`);
if (dado.postmortem.acoesAtrasadas > 0)
  alertas.push(
    `${dado.postmortem.acoesAtrasadas} ação(ões) de postmortem aberta(s) há mais de ${regua.acaoPostmortemDiasMax} dias: ` +
      lista(dado.postmortem.acoes.filter((a) => a.dias > regua.acaoPostmortemDiasMax).map((a) => a.numero)),
  );
// Feature flags (skill deploy) que passaram da data de sair do código
const flags = existsSync('flags/flags.json') ? (JSON.parse(readFileSync('flags/flags.json', 'utf8')).flags ?? []) : [];
alertas.push(...flagsVencidas(flags, agora));
dado.alertas = alertas;

const historico = existsSync(saida) ? JSON.parse(readFileSync(saida, 'utf8')) : { semanas: [] };
historico.repo = REPO;
historico.grafanaUrl = fluxo.grafanaUrl ?? '';
historico.regua = regua;
historico.versao = 2;

// Decisões registradas (ADR/RFC): os arquivos mais recentes das pastas de decisão
const decisoes = arquivosDecisao.map(({ caminho: _, ...a }) => a);
historico.decisoes = decisoes.sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR', { numeric: true })).slice(0, 12);
historico.semanas = [...historico.semanas.filter((s) => s.semana !== semana), dado].sort((a, b) =>
  a.semana.localeCompare(b.semana),
);
writeFileSync(saida, JSON.stringify(historico, null, 2) + '\n');

if (alertas.length) {
  mkdirSync('.observabilidade-fluxo', { recursive: true });
  const { alertas: _, fila: _f, incidentes: _i, ...numeros } = dado;
  writeFileSync(
    '.observabilidade-fluxo/alertas.md',
    `## Métricas fora da régua (semana de ${semana})\n\n${alertas.map((a) => `- ${a}`).join('\n')}\n\n` +
      '```json\n' + JSON.stringify(numeros, null, 2) + '\n```\n',
  );
}

console.log(`estourou=${alertas.length > 0}`);
console.log(`semana=${semana}`);
console.error(JSON.stringify(dado));
