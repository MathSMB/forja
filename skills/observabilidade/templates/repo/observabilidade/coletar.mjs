// observabilidade/coletar.mjs · junta, sem IA, os dados que o agente vai ler.
//
// Uso: node observabilidade/coletar.mjs incidente  <pasta>   (lê <pasta>/alerta.json)
//      node observabilidade/coletar.mjs postmortem <pasta> <numero-da-issue>
//      node observabilidade/coletar.mjs metricas   <pasta>   (lê <pasta>/alertas.md)
//
// Só este script tem as chaves do Loki e do GitHub. A IA roda depois, sem chave e sem rede,
// e lê só os arquivos daqui, todos cercados como dado não confiável.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cercar } from './nao-confiavel.mjs';

const MAX = 60_000; // caracteres por arquivo
const cortar = (t) => (t.length > MAX ? `${t.slice(0, MAX)}\n[cortado: passou de ${MAX} caracteres]` : t);
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const ghJson = (...a) => JSON.parse(gh(...a));

// Comentário só entra se for de quem trabalha no repositório ou de um bot instalado nele.
export const comentarioConfiavel = (c) =>
  ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(c.author_association) || c.user?.type === 'Bot';

const quemMergeou = (l) => (!l ? null : /\[bot\]$|^app\//.test(l) ? 'robô de merge' : 'pessoa');

export function janela(inicio, fim, minutosAntes) {
  const i = Date.parse(inicio);
  const base = Number.isNaN(i) ? Date.now() : i;
  const f = Date.parse(fim ?? '');
  return {
    inicio: new Date(base - minutosAntes * 60_000).toISOString(),
    fim: new Date(Number.isNaN(f) ? Date.now() : f).toISOString(),
  };
}

export async function logs(config, { inicio, fim }, env = process.env, buscar = fetch) {
  if (!env.LOKI_URL) return 'Sem Loki configurado (falta o secret LOKI_URL).';
  const cabecalhos = {};
  if (env.LOKI_TOKEN)
    cabecalhos.Authorization = env.LOKI_USER
      ? `Basic ${Buffer.from(`${env.LOKI_USER}:${env.LOKI_TOKEN}`).toString('base64')}`
      : `Bearer ${env.LOKI_TOKEN}`;
  const linhas = new Map();
  for (const direction of ['forward', 'backward']) {
    const q = new URLSearchParams({ query: config.incidente.lokiQuery, start: inicio, end: fim, limit: '200', direction });
    try {
      const r = await buscar(`${env.LOKI_URL.replace(/\/$/, '')}/loki/api/v1/query_range?${q}`, {
        headers: cabecalhos, signal: AbortSignal.timeout(30_000),
      });
      if (!r.ok) return `O Loki respondeu ${r.status}.`;
      for (const s of (await r.json()).data?.result ?? [])
        for (const [ns, texto] of s.values) linhas.set(`${ns} ${texto}`, [ns, texto]);
    } catch (e) {
      return `Não consegui consultar o Loki (${e.name}).`;
    }
  }
  const ordenadas = [...linhas.values()].sort((a, b) => (BigInt(a[0]) < BigInt(b[0]) ? -1 : 1));
  return ordenadas.map(([ns, t]) => `${new Date(Number(BigInt(ns) / 1_000_000n)).toISOString()} ${t}`).join('\n')
    || 'Nenhuma linha de erro nessa janela.';
}

function prsMergeados(desde) {
  const campos = 'number,title,mergedAt,mergedBy,labels,files';
  return ghJson('pr', 'list', '--state', 'merged', '--limit', '50', '--search', `merged:>=${desde}`, '--json', campos)
    .map((p) => ({ ...p, mergedBy: quemMergeou(p.mergedBy?.login), labels: p.labels.map((l) => l.name), files: p.files.map((f) => f.path) }));
}

function prDetalhado(n) {
  const p = ghJson('pr', 'view', String(n), '--json', 'number,title,body,state,createdAt,mergedAt,mergedBy,labels,headRefName,files');
  let diff = '';
  try { diff = gh('pr', 'diff', String(n)); } catch { diff = '[sem diff]'; }
  return cortar(JSON.stringify({ ...p, mergedBy: quemMergeou(p.mergedBy?.login) }, null, 2)) + '\n\nDIFF:\n' + cortar(diff);
}

async function principal([modo, pasta, numero]) {
  if (!['incidente', 'postmortem', 'metricas'].includes(modo) || !pasta) throw new Error('uso: coletar.mjs incidente|postmortem|metricas <pasta> [issue]');
  const config = JSON.parse(readFileSync('observabilidade/config.json', 'utf8'));
  const gravar = (nome, texto, origem) => writeFileSync(join(pasta, nome), cercar(cortar(texto), origem));

  if (modo === 'incidente') {
    const alerta = JSON.parse(readFileSync(join(pasta, 'alerta.json'), 'utf8'));
    const j = janela(alerta.inicio, null, config.incidente.janelaMinutos ?? 30);
    gravar('alerta.txt', JSON.stringify(alerta, null, 2), 'alerta do Grafana');
    gravar('logs.txt', await logs(config, j), 'logs do Loki');
    if (existsSync('flags/flags.json')) gravar('flags.txt', readFileSync('flags/flags.json', 'utf8'), 'feature flags cadastradas');
    const desde = new Date(Date.parse(j.inicio) - 48 * 3_600_000).toISOString().slice(0, 10);
    gravar('prs-mergeados.txt', JSON.stringify(prsMergeados(desde), null, 2), 'PRs mergeados antes do alerta');
  }

  if (modo === 'postmortem') {
    if (!/^\d+$/.test(numero ?? '')) throw new Error('número da issue inválido');
    const repo = process.env.GITHUB_REPOSITORY;
    const issue = ghJson('api', `repos/${repo}/issues/${numero}`);
    const comentarios = ghJson('api', `repos/${repo}/issues/${numero}/comments?per_page=100`).filter(comentarioConfiavel);
    const eventos = ghJson('api', `repos/${repo}/issues/${numero}/timeline?per_page=100`).map((e) => ({
      evento: e.event, quando: e.created_at ?? e.submitted_at ?? e.committed_at ?? null,
      // PR de fork também aparece aqui quando cita a issue: só os do próprio repositório valem.
      pr: e.source?.issue?.pull_request && e.source.issue.repository?.full_name === repo ? e.source.issue.number : null,
      label: e.label?.name ?? null, commit: e.commit_id ?? null, estado: e.state_reason ?? null,
    }));
    gravar('issue.txt', JSON.stringify({ number: issue.number, title: issue.title, body: issue.body, created_at: issue.created_at, closed_at: issue.closed_at, labels: issue.labels.map((l) => l.name) }, null, 2), `issue #${numero}`);
    gravar('comentarios.txt', JSON.stringify(comentarios.map((c) => ({ quando: c.created_at, bot: c.user?.type === 'Bot', texto: c.body })), null, 2), `comentários da issue #${numero}`);
    gravar('linha-do-tempo.txt', JSON.stringify(eventos, null, 2), 'linha do tempo da issue');
    const ligados = [...new Set(eventos.map((e) => e.pr).filter(Boolean))].slice(0, 5);
    gravar('prs.txt', ligados.map(prDetalhado).join('\n\n=====\n\n') || 'Nenhum PR ligado à issue.', 'PRs ligados à issue');
    const j = janela(issue.created_at, issue.closed_at, config.incidente?.janelaMinutos ?? 30);
    const desde = new Date(Date.parse(j.inicio) - 48 * 3_600_000).toISOString().slice(0, 10);
    const candidatos = prsMergeados(desde);
    for (const p of candidatos.slice(0, 20)) {
      try {
        p.execucoesDoGate = ghJson('run', 'list', '--workflow', String(config.workflowGate ?? 'quality-gate.yml'), '--commit',
          ghJson('pr', 'view', String(p.number), '--json', 'headRefOid').headRefOid, '--json', 'conclusion,createdAt,url');
      } catch { p.execucoesDoGate = null; }
    }
    gravar('prs-mergeados.txt', JSON.stringify(candidatos, null, 2), 'PRs mergeados antes do incidente');
    gravar('logs.txt', config.incidente ? await logs(config, j) : 'Sem consulta do Loki no config.', 'logs do Loki');
  }

  if (modo === 'metricas') {
    const arq = join(pasta, 'alertas.md');
    if (!existsSync(arq)) return;
    const texto = readFileSync(arq, 'utf8');
    gravar('alertas.txt', texto, 'métricas fora da régua');
    const numeros = [...new Set([...texto.matchAll(/#(\d+)/g)].map((m) => m[1]))].slice(0, 15);
    const partes = [];
    for (const n of numeros) { try { partes.push(prDetalhado(n).slice(0, 12_000)); } catch { /* número que não é PR */ } }
    writeFileSync(join(pasta, 'prs.txt'), cercar(partes.join('\n\n=====\n\n') || 'Nenhum PR citado.', 'PRs citados nas métricas'));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal(process.argv.slice(2));
