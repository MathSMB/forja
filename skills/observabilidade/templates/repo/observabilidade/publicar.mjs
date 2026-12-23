// observabilidade/publicar.mjs · publica, sem IA, o que o agente de incidente ou de postmortem escreveu.
//
// Uso: node observabilidade/publicar.mjs incidente|postmortem <pasta> [numero-da-issue]
//      node observabilidade/publicar.mjs limpar <arquivo>   (só imprime o texto limpo)
//   <pasta>/saida.json      o que a IA escreveu (formato em cada SKILL.md)
//   <pasta>/mudancas.patch  a mudança de arquivos que ela fez (pode não existir)
//   <pasta>/alerta.json     só no incidente
//
// A IA leu texto de fora (logs, issue, comentário) e pode ter sido enganada. Por isso ela não tem
// permissão de escrita no GitHub: quem escreve é este script, que só sabe abrir issue e PR com
// precisa-humano, recusa mudança em arquivo protegido e apaga o que parecer credencial.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROTEGIDOS = [
  /^\.(?!env\.(exemplo|example)$)/, // .github, .claude, .env, .npmrc, .gitmodules...
  /^quality\//, /^deploy\//, /^observabilidade\//, /(^|\/)migrations?\//,
  /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Dockerfile|CLAUDE\.md|AGENTS\.md|REVIEW\.md)$/i,
  /(^|\/)tests?\/(contract|authz|e2e)\//,
];
const TIPOS = ['teste-regressao', 'aprendizado-gate', 'deteccao', 'outra'];

/** Motivo da recusa, ou null. `mudancas` = [{ caminho, novo }]. */
export function recusar(modo, mudancas, pastaPostmortem = 'docs/postmortems') {
  for (const { caminho, novo, especial } of mudancas) {
    if (caminho.startsWith('/') || caminho.split('/').includes('..')) return `caminho fora do projeto: ${caminho}`;
    if (especial) return `link simbólico, submódulo ou mudança de permissão: ${caminho}`;
    if (PROTEGIDOS.some((r) => r.test(caminho))) return `arquivo protegido: ${caminho}`;
    const regressao = /(^|\/)regression\//.test(caminho);
    if (regressao && !novo) return `teste de regressão existente alterado: ${caminho}`;
    if (modo === 'postmortem' && !regressao && !(caminho.startsWith(`${pastaPostmortem}/`) && caminho.endsWith('.md')))
      return `o postmortem só cria o documento e testes de regressão: ${caminho}`;
  }
  return null;
}

/** Apaga o que parece credencial e desarma @menção e palavra que fecha issue. */
export function limpar(texto, { fecha = null } = {}) {
  let t = String(texto ?? '')
    .replace(/sk-ant-[\w-]{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glc_[\w=+/-]{20,}|AKIA[0-9A-Z]{16}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, '[credencial removida]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[credencial removida]')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '[imagem removida: $1]') // imagem externa pode carregar dado na URL
    .replace(/<img\b[^>]*>/gi, '[imagem removida]')
    .replace(/(^|[^\w`/.])@(?=[a-z\d])/gi, '$1@\u200B')
    .replace(/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)(:?\s+)(#\d+|[\w.-]+\/[\w.-]+#\d+|https:\/\/github\.com\/\S+\/issues\/\d+)/gi, '$1$2`$3`')
    .slice(0, 60_000);
  if (fecha) t = `Fixes #${fecha}\n\n${t}`;
  return t;
}
const linha = (t, max = 120) => limpar(t).replace(/\s+/g, ' ').trim().slice(0, max);

export function lerPatch(numstat, resumo, brutos) {
  const novos = new Set([...resumo.matchAll(/^ create mode \d+ (.+)$/gm)].map((m) => m[1]));
  const especiais = /^(new file mode (120000|160000)|old mode|new mode|deleted file mode (120000|160000)|rename |copy )/m.test(brutos);
  return numstat.split('\0').filter(Boolean).map((l) => {
    const caminho = l.split('\t').slice(2).join('\t');
    return { caminho, novo: novos.has(caminho), especial: especiais };
  });
}

function principal([modo, pasta, numeroArg]) {
  if (modo === 'limpar') return process.stdout.write(limpar(readFileSync(pasta, 'utf8')));
  if (!['incidente', 'postmortem'].includes(modo) || !pasta) throw new Error('uso: publicar.mjs incidente|postmortem <pasta> [issue]');
  const run = (cmd, args, extra = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...extra });
  const gh = (...a) => run('gh', a).trim();
  const git = (...a) => run('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.quotePath=false', ...a]);
  const corpo = (texto) => { const f = join(pasta, 'corpo.md'); writeFileSync(f, texto); return f; };
  const numeroDe = (url) => url.match(/\/(\d+)\s*$/)?.[1];

  const config = JSON.parse(readFileSync('observabilidade/config.json', 'utf8'));
  const pastaPm = (config.postmortem?.pasta ?? 'docs/postmortems').replace(/\/$/, '');
  let saida = null;
  try { saida = JSON.parse(readFileSync(join(pasta, 'saida.json'), 'utf8')); } catch { /* a IA não terminou */ }

  // 1. A issue do incidente existe sempre, mesmo que a IA tenha falhado.
  let issue = numeroArg;
  if (modo === 'incidente') {
    const alerta = JSON.parse(readFileSync(join(pasta, 'alerta.json'), 'utf8'));
    const nome = linha(alerta.alertname ?? 'alerta', 80);
    const texto = limpar(saida?.issue ?? `**A IA não terminou a análise.** Veja o log do workflow.\n\n${alerta.resumo ?? ''}\n\nInício: ${alerta.inicio ?? 'não informado'}`);
    const aberta = JSON.parse(gh('issue', 'list', '--label', 'incidente', '--state', 'open', '--limit', '100', '--json', 'number,title') || '[]')
      .find((i) => i.title.startsWith(`Incidente: ${nome} (`));
    if (aberta) {
      issue = String(aberta.number);
      gh('issue', 'comment', issue, '--body-file', corpo(texto));
    } else {
      const dia = (Number.isNaN(Date.parse(alerta.inicio)) ? new Date() : new Date(alerta.inicio)).toISOString().slice(0, 10);
      issue = numeroDe(gh('issue', 'create', '--title', `Incidente: ${nome} (${dia})`, '--label', 'incidente', '--body-file', corpo(texto)));
    }
    console.log(`Incidente registrado na issue #${issue}.`);
  }
  if (!/^\d+$/.test(issue ?? '')) throw new Error('sem número da issue');
  if (!saida) { if (modo === 'postmortem') throw new Error('a IA não escreveu o saida.json'); return; }

  // 2. Só depois de conferir a mudança inteira é que algo vai para o repositório.
  const patch = join(pasta, 'mudancas.patch');
  if (!existsSync(patch) || !readFileSync(patch, 'utf8').trim()) {
    if (modo === 'postmortem') throw new Error('a IA não escreveu o documento');
    return console.log('Sem correção proposta: só a issue.');
  }
  const mudancas = lerPatch(git('apply', '--numstat', '-z', patch), git('apply', '--summary', patch), readFileSync(patch, 'utf8'));
  const motivo = mudancas.length ? recusar(modo, mudancas, pastaPm) : 'mudança vazia';
  if (motivo) {
    gh('issue', 'comment', issue, '--body-file', corpo(`**A mudança proposta pela IA foi recusada** (${limpar(motivo)}). Nada foi enviado ao repositório. Se ela for mesmo necessária, faça à mão.`));
    console.log(`::error::Mudança recusada: ${motivo}`);
    process.exitCode = 1;
    return;
  }

  // 3. Ações do postmortem viram issues; {{ACAO-1}} no documento vira o número.
  const criadas = [];
  if (modo === 'postmortem') {
    for (const a of (Array.isArray(saida.acoes) ? saida.acoes : []).slice(0, 8)) {
      const tipo = TIPOS.includes(a.tipo) ? a.tipo : 'outra';
      const labels = tipo === 'outra' ? ['--label', 'acao-postmortem'] : ['--label', 'acao-postmortem', '--label', tipo];
      criadas.push(numeroDe(gh('issue', 'create', '--title', linha(a.titulo), ...labels, '--body-file', corpo(`Incidente: #${issue}\n\n${limpar(a.corpo)}`))));
    }
  }

  const slug = linha(saida.titulo ?? 'correcao').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'correcao';
  const execucao = process.env.GITHUB_RUN_ID ?? Date.now();
  const ramo = modo === 'incidente' ? `incidente/${issue}-${slug}-${execucao}` : `postmortem/${issue}-${execucao}`;
  const titulo = modo === 'incidente' ? `fix: ${linha(saida.titulo, 80)}` : `docs(postmortem): ${linha(saida.titulo, 80)}`;
  git('checkout', '-q', '-b', ramo);
  git('apply', patch);
  for (const { caminho } of mudancas) {
    if (!existsSync(caminho)) continue;
    let t = readFileSync(caminho, 'utf8');
    if (modo === 'postmortem') t = t.replace(/\{\{ACAO-(\d+)\}\}/g, (_, n) => criadas[n - 1] ?? 'sem issue');
    writeFileSync(caminho, caminho.endsWith('.md') ? limpar(t) : t);
  }
  git('add', '--', ...mudancas.map((m) => m.caminho));
  git('-c', 'user.name=observabilidade[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-q', '-m', titulo);
  git('push', '-q', 'origin', `HEAD:refs/heads/${ramo}`);

  const semGate = process.env.TOKEN_DISPARA_GATE === 'false'
    ? '\n\n> Este PR foi aberto com o token padrão do GitHub, que não dispara o quality gate. Feche e reabra o PR para o gate rodar (ou configure o GitHub App da release).' : '';
  const texto = modo === 'incidente'
    ? limpar(saida.pr, { fecha: issue })
    : `Incidente: #${issue}\n\n${limpar(saida.resumo)}\n\nAções: ${criadas.map((n) => `#${n}`).join(', ') || 'nenhuma issue aberta'}`;
  const url = gh('pr', 'create', '--head', ramo, '--title', titulo, '--label', modo, '--label', 'precisa-humano',
    '--body-file', corpo(`${texto}\n\nRFC/ADR: n/a${semGate}`));
  gh('issue', 'comment', issue, '--body-file', corpo(`${modo === 'incidente' ? 'Correção proposta' : 'Postmortem para revisar'}: ${url}`));
  console.log(url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal(process.argv.slice(2));
