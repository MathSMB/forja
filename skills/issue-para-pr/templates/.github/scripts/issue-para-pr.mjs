// issue-para-pr.mjs · os passos SEM IA do fluxo issue → PR. A IA só lê e escreve arquivos; quem decide,
// comenta, faz push e abre o PR é este script.
//
//   preparar <pasta>             lê o evento e diz o que fazer: triar | codigo | corrigir | nada
//   decidir  <pasta>             lê a triagem da IA e escolhe: codigo | spec | rfc | parar
//   publicar <pasta> <caminho>   confere a mudança da IA e abre o PR (ou faz push da correção)
//
// O estado de cada issue (rodadas, custo, documento aprovado) fica escondido no último comentário que
// este robô fez nela. Config: quality/gate.config.json (correcao.maxRodadas, issueParaPr).
//
// Instalado pela skill issue-para-pr. Arquivo protegido: mudanças passam por revisão humana.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cercar } from '../../quality/nao-confiavel.mjs';
import { lerPatch, limpar, linha, recusarProtegidos } from '../../quality/saida-segura.mjs';

const REPO = process.env.GITHUB_REPOSITORY;
const RAMO = /^forja\/issue-(\d+)-(codigo|spec|rfc)-\d+$/;
const MARCA = /^<!-- forja:estado (\{[^\n]*\}) -->$/m;
const LABEL = { fazer: 'forja:fazer', fazendo: 'forja:fazendo', bloqueada: 'forja:bloqueada' };
const MAX_TEXTO = 40_000;

const cfg = JSON.parse(readFileSync('quality/gate.config.json', 'utf8'));
const MAX_RODADAS = cfg.correcao?.maxRodadas ?? 3;
const MAX_CUSTO = cfg.issueParaPr?.custoMaximoUsd ?? 5;

const run = (cmd, args, extra = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...extra });
const git = (...a) => run('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.quotePath=false', ...a]);
const api = (caminho, metodo = 'GET', corpo = null) => {
  const saida = run('gh', ['api', '-X', metodo, caminho, ...(corpo ? ['--input', '-'] : [])], corpo ? { input: JSON.stringify(corpo) } : {});
  return saida.trim() ? JSON.parse(saida) : null;
};
const tentar = (f, padrao = null) => { try { return f(); } catch { return padrao; } };
const saida = (o) => { for (const [k, v] of Object.entries(o)) { const l = `${k}=${String(v).replace(/[\r\n]+/g, ' ')}`; console.log(l); if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${l}\n`); } };
const lerJson = (p) => tentar(() => JSON.parse(readFileSync(p, 'utf8')));

const resumoDoTexto = (issue) => createHash('sha256').update(`${issue.title}\n${issue.body ?? ''}`).digest('hex').slice(0, 24);
const eu = () => (process.env.APP_SLUG ? `${process.env.APP_SLUG}[bot]` : api('user').login);

function lerEstado(n) {
  const nome = eu();
  for (let pagina = 1, ultimo = null; ; pagina++) {
    const lote = api(`repos/${REPO}/issues/${n}/comments?per_page=100&page=${pagina}`);
    for (const c of lote) if (c.user?.login === nome) ultimo = tentar(() => JSON.parse(c.body.match(MARCA)[1]), ultimo);
    if (lote.length < 100) return ultimo;
  }
}
const comentar = (n, texto, estado) =>
  api(`repos/${REPO}/issues/${n}/comments`, 'POST', { body: `${texto}\n\n<!-- forja:estado ${JSON.stringify(estado)} -->` });
function etiqueta(n, nova) {
  for (const l of Object.values(LABEL)) if (l !== nova) tentar(() => api(`repos/${REPO}/issues/${n}/labels/${encodeURIComponent(l)}`, 'DELETE'));
  if (nova) api(`repos/${REPO}/issues/${n}/labels`, 'POST', { labels: [nova] });
}
function bloquear(n, motivo, estado, pr = null) {
  comentar(n, `🛑 **Parei e preciso de você.** ${motivo}\n\nDepois de resolver, ponha a label \`${LABEL.fazer}\` de novo para eu continuar.`, estado);
  etiqueta(n, LABEL.bloqueada);
  if (pr) api(`repos/${REPO}/issues/${pr}/labels`, 'POST', { labels: ['precisa-humano'] });
  saida({ fazer: 'nada', caminho: 'parar' });
}
const prAberto = (n) => api(`repos/${REPO}/pulls?state=open&per_page=100`).find((p) => p.head.repo?.full_name === REPO && RAMO.exec(p.head.ref)?.[1] === String(n));
const custoDaIA = () => { // valor quebrado ou ausente conta como a parte que sobrava: na dúvida, para antes
  const v = process.env.CUSTO, resto = Number(process.env.ORCAMENTO) || 0;
  return v && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : resto;
};
const somar = (estado) => { estado.custo = Math.round((estado.custo + custoDaIA()) * 10_000) / 10_000; return estado; };
const placar = (e) => `Rodadas de correção: ${e.rodadas} de ${MAX_RODADAS} · custo estimado: US$ ${e.custo.toFixed(2)} de ${MAX_CUSTO}`;

function gravarIssue(pasta, issue) {
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'issue.txt'), cercar(`# ${issue.title}\n\n${String(issue.body ?? '').slice(0, MAX_TEXTO)}`, `issue #${issue.number}`));
}
function comecar(pasta, issue, estado, fazer, extra = {}) {
  gravarIssue(pasta, issue);
  writeFileSync(join(pasta, 'contexto.json'), JSON.stringify({ issue: issue.number, documento: estado.documento ?? null, rodada: estado.rodadas }, null, 2));
  etiqueta(issue.number, LABEL.fazendo);
  saida({ fazer, issue: issue.number, documento: estado.documento ?? '', orcamento: Math.max(0.01, MAX_CUSTO - estado.custo).toFixed(2), ...extra });
}
function corrigir(pasta, issue, estado, pr, execucao) {
  const partes = [];
  const relatorio = tentar(() => run('gh', ['run', 'download', String(execucao), '--repo', REPO, '--name', 'quality-reports', '--dir', join(pasta, 'relatorios')]));
  if (relatorio !== null) for (const f of ['reports/decisao.md', 'reports/cobertura-linhas-novas.md']) partes.push(tentar(() => `## ${f}\n${readFileSync(join(pasta, 'relatorios', f), 'utf8')}`, ''));
  const log = tentar(() => run('gh', ['run', 'view', String(execucao), '--repo', REPO, '--log-failed']), '(sem log)');
  partes.push(`## Log do que falhou (fim)\n${log.slice(-MAX_TEXTO)}`);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'gate.txt'), cercar(partes.join('\n\n'), 'relatório e log do quality gate'));
  estado.rodadas += 1;
  comentar(issue.number, `🔧 O gate reprovou o PR #${pr.number}. Vou corrigir.\n\n${placar(estado)}`, estado);
  comecar(pasta, issue, estado, 'corrigir', { ramo: pr.head.ref, sha: pr.head.sha, pr: pr.number });
}

function preparar(pasta) {
  const nome = process.env.GITHUB_EVENT_NAME, ev = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));

  if (nome === 'issues') {
    const issue = ev.issue, n = issue.number, quem = ev.sender.login; // o texto é o que estava na issue quando a label entrou
    if (ev.label?.name !== LABEL.fazer || issue.pull_request) return saida({ fazer: 'nada' });
    const nivel = tentar(() => api(`repos/${REPO}/collaborators/${encodeURIComponent(quem)}/permission`).permission, 'none');
    if (!['admin', 'write'].includes(nivel)) {
      api(`repos/${REPO}/issues/${n}/comments`, 'POST', { body: `Não vou rodar: a label \`${LABEL.fazer}\` só vale quando quem põe tem permissão de escrita no repositório.` });
      tentar(() => api(`repos/${REPO}/issues/${n}/labels/${encodeURIComponent(LABEL.fazer)}`, 'DELETE'));
      return saida({ fazer: 'nada' });
    }
    const antes = lerEstado(n), hash = resumoDoTexto(issue);
    // A label é o seu "pode": rodadas e custo recomeçam. O documento aprovado só vale se a issue não mudou.
    const estado = { hash, rodadas: 0, custo: 0, documento: antes?.hash === hash ? antes?.documento ?? null : null };
    if (issue.state !== 'open') return bloquear(n, 'A issue está fechada.', estado);
    if (process.env.TOKEN_DISPARA_GATE !== 'true')
      return bloquear(n, 'Falta o GitHub App (variável `RELEASE_APP_ID` e secret `RELEASE_APP_KEY`) ou o secret `RELEASE_TOKEN`. Com o token padrão do GitHub, o PR não dispara o quality gate.', estado);
    if (process.env.TEM_CHAVE !== 'true') return bloquear(n, 'Falta o secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`.', estado);
    const pr = prAberto(n);
    if (pr) {
      tentar(() => api(`repos/${REPO}/issues/${pr.number}/labels/precisa-humano`, 'DELETE'));
      const ultima = api(`repos/${REPO}/actions/workflows/quality-gate.yml/runs?head_sha=${pr.head.sha}&per_page=1`).workflow_runs?.[0];
      if (ultima?.conclusion === 'failure') return corrigir(pasta, issue, estado, pr, ultima.id);
      comentar(n, `Já existe um PR aberto para esta issue: #${pr.number}. Sigo a partir dele quando o gate terminar.`, estado);
      etiqueta(n, LABEL.fazendo);
      return saida({ fazer: 'nada' });
    }
    comentar(n, estado.documento ? `▶️ Comecei. O documento \`${estado.documento}\` já está aprovado: vou para o código.` : '▶️ Comecei. Primeiro a triagem: é pequena, precisa de spec ou de RFC?', estado);
    return comecar(pasta, issue, estado, estado.documento ? 'codigo' : 'triar');
  }

  const ramo = nome === 'workflow_run' ? ev.workflow_run.head_branch : ev.pull_request?.head.ref;
  const m = RAMO.exec(ramo ?? '');
  if (!m) return saida({ fazer: 'nada' });
  const n = Number(m[1]), tipo = m[2], estado = lerEstado(n);
  if (!estado) return saida({ fazer: 'nada' });
  const issue = api(`repos/${REPO}/issues/${n}`);

  if (nome === 'pull_request') {
    const pr = ev.pull_request;
    if (!pr.merged) return bloquear(n, `O PR #${pr.number} foi fechado sem merge.`, estado);
    if (tipo === 'codigo') {
      comentar(n, `✅ PR #${pr.number} mergeado. Pronto.\n\n${placar(estado)}`, estado);
      etiqueta(n, null);
      return saida({ fazer: 'nada' });
    }
    if (issue.state !== 'open') return saida({ fazer: 'nada' });
    if (resumoDoTexto(issue) !== estado.hash) return bloquear(n, 'O texto da issue mudou depois que a label foi posta. Confira se ainda é isso.', estado);
    Object.assign(estado, { documento: estado.proposto, proposto: null, rodadas: 0 });
    if (estado.custo >= MAX_CUSTO) return bloquear(n, `O documento foi aprovado, mas o limite de custo já foi usado. ${placar(estado)}.`, estado);
    comentar(n, `📄 \`${estado.documento}\` aprovado (PR #${pr.number}). Agora o código.`, estado);
    return comecar(pasta, issue, estado, 'codigo');
  }

  // workflow_run: o gate terminou
  const gate = ev.workflow_run, pr = prAberto(n);
  if (!pr || pr.head.sha !== gate.head_sha || pr.labels.some((l) => l.name === 'precisa-humano')) return saida({ fazer: 'nada' });
  if (gate.conclusion === 'success') {
    const texto = tipo !== 'codigo' ? 'É documento de decisão: **está esperando a sua aprovação.** O merge é o seu "pode".'
      : cfg.mergeSempreHumano ? '**Está esperando o seu merge** (`mergeSempreHumano` ligado).'
        : 'Risco baixo ou médio, o robô faz o merge. Risco alto, está esperando você.';
    comentar(n, `🟢 Gate verde no PR #${pr.number}. ${texto}`, estado);
    return saida({ fazer: 'nada' });
  }
  if (gate.conclusion !== 'failure') return saida({ fazer: 'nada' });
  if (resumoDoTexto(issue) !== estado.hash) return bloquear(n, 'O texto da issue mudou depois que a label foi posta. Confira se ainda é isso.', estado, pr.number);
  if (estado.rodadas >= MAX_RODADAS) return bloquear(n, `O gate do PR #${pr.number} continua vermelho depois de ${estado.rodadas} rodada(s) de correção.`, estado, pr.number);
  if (estado.custo >= MAX_CUSTO) return bloquear(n, `O limite de custo desta issue acabou. ${placar(estado)}.`, estado, pr.number);
  corrigir(pasta, issue, estado, pr, gate.id);
}

const risco = (arquivos) => run('node', ['quality/risk.mjs', '0'], { input: arquivos.map((a) => `${a.novo ? 'added' : 'modified'}\t${a.caminho}`).join('\n') }).trim();

function decidir(pasta) {
  const n = Number(process.env.ISSUE), estado = somar(lerEstado(n)), t = lerJson(join(pasta, 'triagem.json'));
  if (!t || !['codigo', 'spec', 'rfc', 'duvida'].includes(t.caminho)) return bloquear(n, 'A triagem não terminou (veja o log do workflow).', estado);
  const motivo = linha(t.motivo, 400);
  if (t.caminho === 'duvida') return bloquear(n, `Tenho dúvidas antes de começar:\n\n${(Array.isArray(t.perguntas) ? t.perguntas : []).slice(0, 5).map((p) => `- ${linha(p, 300)}`).join('\n') || motivo}\n\nResponda **editando o texto da issue**.`, estado);
  // A IA diz quais arquivos vai mexer; caminho de alto risco pede RFC, mesmo que ela ache que não.
  const arquivos = (Array.isArray(t.arquivos) ? t.arquivos : []).filter((a) => typeof a === 'string').slice(0, 100).map((caminho) => ({ caminho, novo: false }));
  let { caminho } = t, nota = '';
  if (caminho !== 'rfc' && arquivos.length && risco(arquivos) === 'alto') { caminho = 'rfc'; nota = ' Mexe em caminho de alto risco, então precisa de RFC.'; }
  if (estado.custo >= MAX_CUSTO) return bloquear(n, `O limite de custo acabou na triagem. ${placar(estado)}.`, estado);
  estado.tipo = t.tipo === 'fix' ? 'fix' : 'feat';
  const texto = { codigo: 'pequena, vou direto para o código', spec: 'funcionalidade nova, escrevo primeiro a spec e você aprova', rfc: 'grande ou arriscada, escrevo primeiro a RFC e você aprova' }[caminho];
  comentar(n, `🔎 Triagem: ${texto}.${nota}\n\n> ${motivo}`, estado);
  saida({ caminho, orcamento: Math.max(0.01, MAX_CUSTO - estado.custo).toFixed(2) });
}

function publicar(pasta, caminho) {
  const n = Number(process.env.ISSUE), estado = somar(lerEstado(n)), corrigindo = caminho === 'corrigir';
  const s = lerJson(join(pasta, 'saida.json')), patch = join(pasta, 'mudancas.patch');
  const pr = corrigindo ? prAberto(n) : null;
  const parar = (motivo) => bloquear(n, motivo, estado, pr?.number);
  if (s?.bloqueio) return parar(`${linha(s.bloqueio, 600)}`);
  if (!s || !existsSync(patch) || !readFileSync(patch, 'utf8').trim()) return parar('A IA terminou sem deixar uma mudança (veja o log do workflow).');
  if (corrigindo && (!pr || pr.head.sha !== process.env.SHA)) return parar('O PR mudou enquanto eu corrigia. Não sobrescrevi nada.');
  if (corrigindo) git('checkout', '-q', '--detach', process.env.SHA);

  const mudancas = lerPatch(git('apply', '--numstat', '-z', patch), git('apply', '--summary', patch), readFileSync(patch, 'utf8'));
  const tipo = corrigindo ? RAMO.exec(pr.head.ref)[2] : caminho;
  const extras = (tentar(() => JSON.parse(readFileSync('quality/guard.config.json', 'utf8')).protegidosExtras, []) ?? []).map((p) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  let motivo = mudancas.length ? recusarProtegidos(mudancas, [/^deploy\//, /^observabilidade\//, ...extras]) : 'mudança vazia';
  const pastaRfc = cfg.intencao?.pastasDocs ?? ['docs/adr', 'docs/rfc'];
  const documentos = mudancas.map((m) => m.caminho);
  if (!motivo && tipo === 'codigo') {
    const contrato = documentos.find((c) => c.startsWith('openspec/') && !/^openspec\/changes\/[^/]+\/tasks\.md$/.test(c));
    if (contrato) motivo = `o PR de código não muda a spec aprovada: ${contrato}`;
    else if (!estado.documento && risco(mudancas) === 'alto') motivo = 'a mudança chegou em caminho de alto risco sem RFC aprovada';
  }
  if (!motivo && tipo !== 'codigo') {
    const fora = documentos.find((c) => !(tipo === 'spec' ? c.startsWith('openspec/changes/') : c.startsWith('docs/') || pastaRfc.some((p) => c.startsWith(`${p}/`))));
    if (fora) motivo = `o PR de ${tipo} só traz o documento: ${fora}`;
  }
  let documento = estado.documento;
  if (!motivo && !corrigindo && tipo !== 'codigo') {
    documento = tipo === 'spec' ? documentos[0].split('/').slice(0, 3).join('/') : documentos.find((c) => /rfc/i.test(c) && c.endsWith('.md'));
    if (!documento) motivo = 'não achei o arquivo da RFC na mudança';
  }
  if (motivo) return parar(`Recusei a mudança que a IA propôs: ${linha(motivo, 200)}. Nada foi enviado ao repositório.`);

  const bruto = linha(s.titulo, 80) || `resolve a issue ${n}`;
  const base = bruto.replace(/^(feat|fix|docs|refactor|test|chore|ci|style|perf)(\([^)]*\))?!?:\s*/i, '');
  const prefixo = tipo === 'spec' ? 'docs(spec)' : tipo === 'rfc' ? 'docs(rfc)' : /^(fix|perf|refactor)/.exec(bruto)?.[0] ?? estado.tipo ?? 'feat';
  const titulo = `${prefixo}: ${base}`;
  const ramo = corrigindo ? pr.head.ref : `forja/issue-${n}-${tipo}-${process.env.GITHUB_RUN_ID}`;
  if (!corrigindo) git('checkout', '-q', '-b', ramo);
  git('apply', '--index', patch);
  git('-c', 'user.name=forja[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-q', '-m', corrigindo ? `fix: corrige o que o gate apontou (rodada ${estado.rodadas})` : titulo, '-m', `Refs #${n}`);
  git('push', '-q', 'origin', `HEAD:refs/heads/${ramo}`); // sem forçar: se alguém fez push no meio, falha

  if (corrigindo) {
    comentar(n, `🔧 Correção enviada ao PR #${pr.number}. O gate vai rodar de novo.\n\n> ${linha(s.resumo, 400)}\n\n${placar(estado)}`, estado);
    return saida({ publicado: 'sim' });
  }
  if (tipo !== 'codigo') estado.proposto = documento;
  const spec = tipo === 'codigo' && documento?.startsWith('openspec/') ? documento : 'n/a';
  const rfc = tipo === 'codigo' && documento && spec === 'n/a' ? documento : 'n/a';
  const corpo = [`RFC/ADR: ${rfc}`, `Spec: ${spec}`, '', '## O que muda', limpar(s.resumo), '', '## Como testar', limpar(s.comoTestar ?? 'O quality gate roda os testes.'), '',
    '## Fora do escopo', limpar(s.foraDoEscopo ?? 'Nada a declarar.'), '', tipo === 'codigo' ? `Closes #${n}` : `Refs #${n}\n\nO merge deste PR é a aprovação: em seguida eu começo o código.`].join('\n');
  const novo = api(`repos/${REPO}/pulls`, 'POST', { title: titulo, head: ramo, base: cfg.defaultBranch, body: corpo });
  if (prefixo.startsWith('fix')) api(`repos/${REPO}/issues/${novo.number}/labels`, 'POST', { labels: ['bug'] }); // o gate cobra o teste de regressão
  comentar(n, `${tipo === 'codigo' ? '📬 PR aberto' : `📄 ${tipo === 'spec' ? 'Spec' : 'RFC'} para você aprovar`}: #${novo.number}. Agora é a vez do gate.\n\n${placar(estado)}`, estado);
  saida({ publicado: 'sim' });
}

const [acao, pasta = '.forja-issue', caminho] = process.argv.slice(2);
if (acao === 'preparar') preparar(pasta);
else if (acao === 'decidir') decidir(pasta);
else if (acao === 'publicar') publicar(pasta, caminho);
else { console.error('uso: issue-para-pr.mjs preparar|decidir|publicar <pasta> [caminho]'); process.exitCode = 2; }
