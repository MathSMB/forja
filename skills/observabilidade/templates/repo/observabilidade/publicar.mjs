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
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerPatch, limpar, linha, recusarProtegidos } from './saida-segura.mjs';

export { limpar };

const TIPOS = ['teste-regressao', 'aprendizado-gate', 'deteccao', 'outra'];

/** Motivo da recusa, ou null. `mudancas` = [{ caminho, novo, especial }]. */
export function recusar(modo, mudancas, pastaPostmortem = 'docs/postmortems') {
  const geral = recusarProtegidos(mudancas, [/^deploy\//, /^observabilidade\//, /(^|\/)migrations?\//]);
  if (geral || modo !== 'postmortem') return geral;
  const fora = mudancas.find(({ caminho }) => !/(^|\/)regression\//.test(caminho)
    && !(caminho.startsWith(`${pastaPostmortem}/`) && caminho.endsWith('.md')));
  return fora ? `o postmortem só cria o documento e testes de regressão: ${fora.caminho}` : null;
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

  // A IA pode apontar uma feature flag. Só vale nome que está no cadastro; quem desliga é o job seguinte.
  if (modo === 'incidente' && saida.flag && existsSync('flags/flags.json')) {
    const f = (JSON.parse(readFileSync('flags/flags.json', 'utf8')).flags ?? []).find((x) => x.nome === saida.flag);
    if (f && f.desligar_no_incidente !== false && /^[a-zA-Z0-9][\w.-]{0,99}$/.test(f.nome)) {
      console.log(`Flag suspeita: ${f.nome}`);
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `flag=${f.nome}\n`);
    }
  }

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
