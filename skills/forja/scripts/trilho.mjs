#!/usr/bin/env node
// Trilho da Forja: em que etapa o trabalho está, o que falta e o que ainda não pode ser feito. Sem dependências.
//   ligar                                   liga os ganchos e a instrução no projeto
//   situacao                                projeto, trabalho aberto, mapa e o que está desligado
//   abrir "<título>" --risco baixo|medio|alto --porque "..." [--tela] [--rfc <arquivo aprovado>]
//   onde                                    a etapa atual e a skill que se deve abrir
//   feito <etapa> --arquivo <doc>           etapa que não pede aprovação (ideia, prd, codigo)
//   pedir <etapa> [--arquivo <doc>]         confere a etapa e registra que ela foi mostrada ao usuário
//   aprovar <etapa> --palavras "<fala>" [--com-ajuste "<mudança que ele pediu>"]   só com fala posterior ao pedir
//   pular <etapa> --motivo "..." --palavras "<fala>"
//   subir medio|alto --porque "..."         o risco era maior
//   encerrar [--pr <link>] [--sem-teste "<motivo>"] · largar "<motivo>" --palavras "<fala>"
//   mapa [--recusado --palavras "<fala>"] · ligar-depois <skill> --palavras "<fala>"
//   gancho                                  chamado pelo Claude Code e, com antigravity.mjs no meio, pelo Antigravity
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ligarNoAntigravity } from '../../registrar-aprendizado/scripts/antigravity.mjs';
import { CODIGO, DIARIO, TESTE, anotar } from '../../registrar-aprendizado/scripts/diario.mjs';
import { lerRfc } from '../../registrar-aprendizado/scripts/rfc.mjs';

export const PASTA = 'docs/forja/trilho';
export const MAPA = 'docs/mapa-do-projeto.md';
const HISTORICO = 'docs/forja/trilho.md', LIMITE = 200;
const EU = fileURLToPath(import.meta.url), SCRIPT = 'skills/forja/scripts/trilho.mjs';

class ErroDeUso extends Error {}
const falhar = (m) => { throw new ErroDeUso(m); };
const git = (dir, ...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trimEnd();
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const raizDe = (dir) => tentar(() => git(dir, 'rev-parse', '--show-toplevel'), resolve(dir));
const lerJson = (arq, senao = null) => tentar(() => JSON.parse(readFileSync(arq, 'utf8')), senao);
const comando = (raiz) => { const c = ['.claude', '.agents'].map((p) => `${p}/${SCRIPT}`).find((x) => existsSync(join(raiz, x))); return `node ${c ?? `"${EU}"`}`; };

// ---------- etapas ----------

const ETAPAS = {
  ideia: { nome: 'pesquisa da ideia', skill: 'brainstorm', aprova: false },
  prd: { nome: 'perguntas e PRD', skill: 'rfc', aprova: false },
  tecnologias: { nome: 'escolha das tecnologias', skill: 'rfc', aprova: true },
  rfc: { nome: 'RFC', skill: 'rfc', aprova: true },
  design: { nome: 'direção visual', skill: 'design', aprova: true },
  spec: { nome: 'spec da funcionalidade', skill: 'spec', aprova: true },
  codigo: { nome: 'código com teste', skill: null, aprova: false },
  pr: { nome: 'commit e PR', skill: 'commit', aprova: false },
};
const RISCOS = ['baixo', 'medio', 'alto'];

export function caminhoDe({ risco, tela, rfc, novo, temVisual }) {
  if (risco === 'baixo') return ['codigo', 'pr'];
  const visual = tela && !temVisual ? ['design'] : [];
  if (risco === 'medio' || rfc) return [...(risco === 'alto' ? visual : []), 'spec', 'codigo', 'pr'];
  return [...(novo ? ['ideia'] : []), 'prd', 'tecnologias', 'rfc', ...visual, 'spec', 'codigo', 'pr'];
}
const etapaAtual = (w) => w.caminho.find((e) => !w.etapas[e]);
const antesDoCodigo = (w) => w.caminho.indexOf(etapaAtual(w)) < w.caminho.indexOf('codigo') && !w.etapas.codigo;

// ---------- projeto ----------

const DE_FORA = /^(\.claude|\.agents|\.github|docs|design|openspec|quality|node_modules)\//;
const ehCodigo = (f) => (CODIGO.test(f) || /\.(html?|s?css|sql|astro)$/i.test(f)) && !DE_FORA.test(f);
const temCodigo = (raiz) => tentar(() => git(raiz, 'ls-files')).split('\n').some((f) => ehCodigo(f) && !TESTE.test(f));
const temVisual = (raiz) => ['docs/design-system.md', 'design/tokens.json'].some((f) => existsSync(join(raiz, f)));

const SENSIVEL = /(^|[/_.-])(auth\w*|login|senhas?|passwords?|permiss\w*|pagamentos?|payments?|cobran\w*|billing|checkout|migrations?|migrate|infra|terraform)([/_.-]|$)/i;
export function sensivel(raiz, f) {
  const lista = lerJson(join(raiz, 'quality/risk-paths.json'))?.alto;
  if (Array.isArray(lista) && lista.some((p) => typeof p === 'string' && (p.endsWith('/') ? f.startsWith(p) : f === p))) return true;
  return SENSIVEL.test(f);
}

/** Linhas de código do produto (sem teste) mudadas desde a base, com o que ainda não tem commit. */
function tamanho(raiz, base) {
  const linhas = tentar(() => git(raiz, 'diff', '--numstat', ...(base ? [base] : []))).split('\n').map((l) => l.split('\t'))
    .filter(([, , f]) => f && ehCodigo(f) && !TESTE.test(f)).reduce((s, [a, d]) => s + (Number(a) || 0) + (Number(d) || 0), 0);
  const novos = tentar(() => git(raiz, 'ls-files', '--others', '--exclude-standard')).split('\n').filter((f) => f && ehCodigo(f) && !TESTE.test(f));
  return novos.reduce((s, f) => s + tentar(() => readFileSync(join(raiz, f), 'utf8').split('\n').length, 0), linhas);
}
function mudouTeste(raiz, base) {
  return [...tentar(() => git(raiz, 'diff', '--name-only', ...(base ? [base] : []))).split('\n'), ...tentar(() => git(raiz, 'ls-files', '--others', '--exclude-standard')).split('\n')].some((f) => TESTE.test(f));
}

// A tempo tem o próprio trilho: com um turno aberto, este aqui se cala.
function turnoAberto(raiz) {
  const pasta = join(raiz, 'docs/forja/tempo');
  const id = existsSync(pasta) && readdirSync(pasta).filter((f) => f.endsWith('.json')).sort().at(-1);
  const t = id && lerJson(join(pasta, id));
  return Boolean(t && t.estado !== 'encerrado');
}

// ---------- o que a instalação não liga ----------

export const LIGAR = [
  ['testes', 'Testes conferidos em cada PR', ['testes', 'quality-gate'], 'peça "configura os testes no CI"'],
  ['seguranca', 'Segurança conferida em cada PR', ['seguranca', 'quality-gate'], 'peça "configura a segurança no CI"'],
  ['setup-quality-gate', 'Quality gate, com merge por risco', ['quality-gate'], '/setup-quality-gate'],
  ['issue-para-pr', 'Issue que vira PR sozinha', ['issue-para-pr'], '/issue-para-pr'],
  ['observabilidade', 'Métricas, alertas e painel', ['observabilidade-metricas'], '/observabilidade'],
  ['gravar-demo', 'Prints e vídeo em cada PR', ['demo-pr'], 'peça "instala a gravação automática nos PRs"'],
  ['release', 'Versão e CHANGELOG a cada merge', ['release'], '/release'],
  ['deploy', 'Publicação e volta de versão', ['deploy'], '/deploy'],
];
const temSkill = (raiz, s) => ['.claude', '.agents'].some((p) => existsSync(join(raiz, p, 'skills', s, 'SKILL.md')));
export function desligados(raiz) {
  const adiados = config(raiz).adiados ?? {};
  return LIGAR.filter(([s, , wf]) => temSkill(raiz, s) && !adiados[s] && !wf.some((w) => existsSync(join(raiz, `.github/workflows/${w}.yml`))));
}

// ---------- estado ----------

const config = (raiz) => lerJson(join(raiz, PASTA, 'config.json'), {});
const gravar = (raiz, nome, dado) => { mkdirSync(join(raiz, PASTA), { recursive: true }); writeFileSync(join(raiz, PASTA, `${nome}.json`), `${JSON.stringify(dado, null, 2)}\n`); };
const salvar = (raiz, w) => gravar(raiz, w.id, w);
export function abertos(raiz) {
  const pasta = join(raiz, PASTA);
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).filter((f) => f.endsWith('.json') && f !== 'config.json').map((f) => lerJson(join(pasta, f))).filter((w) => w?.estado === 'aberto' && Array.isArray(w.caminho) && w.etapas)
    .sort((a, b) => (a.em < b.em ? 1 : -1));
}
const atual = (raiz) => abertos(raiz)[0] ?? falhar('Nenhum trabalho aberto. Comece com: abrir "<título>" --risco baixo|medio|alto --porque "..."');

// ---------- as falas do usuário ----------
// Ficam só dentro do .git, fora do repositório. Servem para conferir que a aprovação citada existiu.

const arqFalas = (raiz) => {
  const p = tentar(() => resolve(raiz, git(raiz, 'rev-parse', '--git-path', 'forja-falas.json')));
  return p || join(tmpdir(), `forja-falas-${createHash('sha1').update(raiz).digest('hex').slice(0, 12)}.json`);
};
const plano = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function ouvir(raiz, texto) {
  const l = lerJson(arqFalas(raiz), []);
  l.push({ em: new Date().toISOString(), texto: String(texto).slice(0, 8000) });
  writeFileSync(arqFalas(raiz), JSON.stringify(l.slice(-100)));
}
const ganchoLigado = (raiz) => tentar(() => readFileSync(join(raiz, '.claude/settings.json'), 'utf8')).includes('trilho.mjs');

/** Acha a fala citada. Sem os ganchos (outra IA), aceita e registra que ninguém conferiu. */
function conferirFala(raiz, palavras, desde) {
  const p = plano(palavras ?? '');
  if (!p) falhar('Falta --palavras "<o que o usuário respondeu>".');
  if (!existsSync(arqFalas(raiz))) {
    if (ganchoLigado(raiz) && process.env.CLAUDECODE) falhar('Os ganchos da Forja ainda não estão valendo nesta sessão. Peça ao usuário para abrir uma sessão nova.');
    return { palavras: palavras.trim(), conferida: false };
  }
  const achada = lerJson(arqFalas(raiz), []).filter((f) => f.em >= desde).find((f) => ` ${plano(f.texto)} `.includes(` ${p} `));
  if (!achada) falhar(`Não achei "${palavras}" em nenhuma mensagem do usuário depois do pedido. Copie as palavras dele, sem resumir. Se ele ainda não respondeu, pergunte e espere.`);
  const ressalva = plano(achada.texto).length > p.length + 3 && /\b(nao|mas|porem|so que|antes|troca|muda|tira)\b/.test(plano(achada.texto));
  return { palavras: palavras.trim().slice(0, 200), conferida: true, ressalva };
}

// ---------- provas de cada etapa ----------

const dentro = (raiz, arq) => {
  if (!arq) falhar('Falta --arquivo <caminho do documento>.');
  const abs = resolve(raiz, arq), rel = relative(raiz, abs).replaceAll('\\', '/');
  if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(abs)) falhar(`${arq} não existe neste projeto.`);
  return rel;
};
function marca(raiz, rel) {
  const h = createHash('sha256'), soma = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) soma(join(p, f)); else h.update(p).update(readFileSync(p)); };
  soma(join(raiz, rel));
  return h.digest('hex').slice(0, 16);
}
function lerRfcDe(raiz, arq) {
  const rel = dentro(raiz, arq);
  if (!/^docs\/rfc\/.+\.md$/.test(rel)) falhar('A RFC fica em docs/rfc/.');
  return { rel, r: lerRfc(rel.replace(/^docs\/rfc\/|\.md$/g, ''), readFileSync(join(raiz, rel), 'utf8')) };
}

function provar(raiz, w, etapa, arquivo, final = false) {
  if (etapa === 'ideia' || etapa === 'prd') {
    const rel = dentro(raiz, arquivo);
    if (etapa === 'prd' && !rel.startsWith('docs/prd/')) falhar('O PRD fica em docs/prd/.');
    if (!/\.md$/.test(rel) || readFileSync(join(raiz, rel), 'utf8').trim().length < 400) falhar(`${rel} está curto demais para ser ${ETAPAS[etapa].nome}. Siga a skill ${ETAPAS[etapa].skill}.`);
    return { arquivo: rel };
  }
  if (etapa === 'tecnologias' || etapa === 'rfc') {
    const { rel, r } = lerRfcDe(raiz, arquivo ?? w.etapas.tecnologias?.arquivo ?? w.pedido?.arquivo);
    if (!r.temSecao) falhar(`${rel} não tem a tabela "## Escolhas técnicas" preenchida (skill rfc, passo 0.6). Liste tudo o que é difícil de trocar: banco, login, hospedagem, framework.`);
    const vazias = r.escolhas.filter((e) => !e.opcao), sem = r.escolhas.filter((e) => !e.resposta);
    if (vazias.length) falhar(`Falta a sua recomendação em: ${vazias.map((e) => e.escolha).join(', ')}.`);
    if ((final || etapa === 'rfc') && sem.length) falhar(`Falta a resposta do usuário na tabela: ${sem.map((e) => e.escolha).join(', ')}. Escreva com as palavras dele.`);
    if (etapa === 'rfc' && readFileSync(join(raiz, rel), 'utf8').trim().length < 1500) falhar(`${rel} ainda não é uma RFC: faltam contexto, proposta, impacto e plano de entrega.`);
    return { arquivo: rel, escolhas: r.escolhas };
  }
  if (etapa === 'design') {
    const rel = arquivo ? dentro(raiz, arquivo) : ['design/direcoes.html', 'design/direcoes.json', 'docs/design-system.md'].find((f) => existsSync(join(raiz, f)));
    if (!rel) falhar('Não achei as direções visuais em design/. Siga a skill design.');
    if (final && !temVisual(raiz)) falhar('Falta gravar a direção escolhida: skill design, "escolher" (cria design/tokens.json e docs/design-system.md).');
    return { arquivo: rel };
  }
  if (etapa === 'spec') {
    const rel = dentro(raiz, arquivo ?? w.pedido?.arquivo).replace(/\/$/, '');
    if (!/^openspec\/changes\/(?!archive)[^/]+$/.test(rel)) falhar('A spec fica em openspec/changes/<nome>. Passe a pasta em --arquivo.');
    const s = ['.claude', '.agents'].map((p) => join(raiz, p, 'skills/spec/scripts/spec.mjs')).concat(join(dirname(EU), '../../spec/scripts/spec.mjs')).find(existsSync);
    const r = s && spawnSync(process.execPath, [s, 'validar', rel], { cwd: raiz, encoding: 'utf8' });
    if (r && r.status !== 0) falhar(`A spec tem problemas:\n${r.stdout}${r.stderr}`);
    return { arquivo: rel };
  }
  // A decisão de arquitetura que virou regra é conferida aqui também, antes de o PR ficar vermelho.
  if (etapa === 'codigo' && w.base && existsSync(join(raiz, 'quality/arquitetura.mjs'))) {
    const r = spawnSync(process.execPath, ['quality/arquitetura.mjs'], { cwd: raiz, encoding: 'utf8', env: { ...process.env, BASE: w.base, GITHUB_STEP_SUMMARY: '' } });
    if (r.status === 1 && /Arquitetura:/.test(r.stdout)) falhar(r.stdout.replace(/^::\w+ [^:]*::/gm, '- ').trim());
  }
  return {};
}

// ---------- o que dizer à IA ----------

const NOME_RISCO = { baixo: 'baixo', medio: 'médio', alto: 'alto' };
const linhaDoCaminho = (w) => w.caminho.map((e) => (w.etapas[e]?.pulada ? `~${e}~` : w.etapas[e] ? `✓ ${e}` : e === etapaAtual(w) ? `▶ ${e.toUpperCase()}` : e)).join(' → ');
const abrirSkill = (raiz, s) => { const p = ['.claude', '.agents'].map((x) => `${x}/skills/${s}/SKILL.md`).find((x) => existsSync(join(raiz, x))); return p ? `Abra e siga ${p}` : `A skill ${s} não está instalada: diga ao usuário`; };

export function onde(raiz, w = abertos(raiz)[0]) {
  const c = comando(raiz);
  if (!w) return `Nenhum trabalho aberto. Se o pedido muda o produto, diga ao usuário o risco (baixo, médio ou alto) e por quê, e rode: ${c} abrir "<título>" --risco <risco> --porque "<motivo>" [--tela]`;
  const e = etapaAtual(w), linhas = [`Trabalho: ${w.titulo} · risco ${NOME_RISCO[w.risco]}`, linhaDoCaminho(w)];
  if (!e || e === 'pr') linhas.push(`Agora: commit e PR (${abrirSkill(raiz, 'commit')}). Com o PR aberto: ${c} encerrar --pr <link>`);
  else if (w.pedido?.etapa === e) linhas.push(`Esperando a resposta do usuário sobre ${ETAPAS[e].nome}. Aprovou? ${c} aprovar ${e} --palavras "<fala dele>". Pediu mudança? Ajuste e rode pedir de novo.`);
  else if (e === 'codigo') linhas.push(`Agora: teste e código. Quando acabar, com os testes passando: ${c} feito codigo`);
  else linhas.push(`Agora: ${ETAPAS[e].nome}. ${abrirSkill(raiz, ETAPAS[e].skill)}.`,
    ETAPAS[e].aprova ? `Pronto? Rode ${c} pedir ${e} --arquivo <caminho>, mostre ao usuário no chat e ESPERE a resposta.` : `Pronto? ${c} feito ${e} --arquivo <caminho>`,
    `Acha que não vale a pena aqui? Sugira pular, com o motivo, e espere. Só com o sim dele: ${c} pular ${e} --motivo "..." --palavras "<fala dele>"`);
  const outros = abertos(raiz).filter((x) => x.id !== w.id);
  if (outros.length) linhas.push(`Também abertos: ${outros.map((x) => `${x.titulo} (em ${etapaAtual(x)})`).join('; ')}.`);
  return linhas.join('\n');
}

export function situacao(raiz) {
  const linhas = [onde(raiz)], falta = desligados(raiz), c = comando(raiz);
  if (temCodigo(raiz) && !existsSync(join(raiz, MAPA)) && !config(raiz).mapaRecusado)
    linhas.push('', `Este projeto já tem código e não tem mapa (${MAPA}). Ofereça ao usuário mapear antes de mexer: references/mapa.md da skill forja. Não precisa de aprovação do documento. Ele não quer? ${c} mapa --recusado --palavras "<fala dele>"`);
  if (falta.length) linhas.push('', `Instalado mas desligado: ${falta.map(([s, n]) => `${n} (${s})`).join('; ')}. Ofereça ligar, uma parte por vez, na ordem da skill forja. Fica para depois? ${c} ligar-depois <skill> --palavras "<fala dele>"`);
  return linhas.join('\n');
}

// ---------- travas ----------

const alvosDoTerminal = (c) => [...c.matchAll(/(?:(?<![=\-\d&])>>?|\btee\b(?:\s+-a)?)\s*["']?([^\s"'|;&<>()]+)/g)].map((m) => m[1])
  .concat([...c.matchAll(/\bsed\s+-i[^|;&\n]*?\s["']?([^\s"'|;&<>]+\.\w+)["']?(?=\s*(?:$|[|;&\n]))/g)].map((m) => m[1]));

/** O que vai entrar no commit, contando o "git add" que vem no mesmo comando. */
function noCommit(raiz, c, rel) {
  if (tentar(() => git(raiz, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'))) return []; // conclusão de merge
  const linhas = (...a) => tentar(() => git(raiz, ...a)).split('\n').filter(Boolean);
  const mudados = () => [...linhas('diff', '--name-only'), ...linhas('ls-files', '--others', '--exclude-standard')];
  const adds = [...c.matchAll(/\bgit\b[^;&|\n]*?\badd\s+([^;&|\n]+)/g)].flatMap((m) => m[1].split(/\s+/)).map((x) => x.replace(/["']/g, '')).filter(Boolean);
  const tudo = adds.some((x) => ['-A', '--all', '-u', '.', '*'].includes(x));
  const pedidos = adds.filter((x) => !x.startsWith('-')).map((x) => rel(x).replace(/\/$/, ''));
  return [...linhas('diff', '--cached', '--name-only'),
    ...(adds.length ? mudados().filter((f) => tudo || pedidos.some((p) => f === p || f.startsWith(`${p}/`))) : []),
    ...(/\bcommit\s+(-\S+\s+)*(-[a-z]*a[a-z]*\b|--all\b)/.test(c) ? linhas('diff', '--name-only') : [])];
}

// O comando é lido como texto: barra o descuido, não um script escrito para fugir. O commit é a segunda conferência.
export function barrar(raiz, { tool_name: nome = '', tool_input: d = {} }, cwd = raiz) {
  const rel = (p) => relative(raiz, resolve(cwd, p)).replaceAll('\\', '/');
  const c = nome === 'Bash' ? String(d.command ?? '') : '', escrita = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(nome);
  const alvos = (escrita ? [d.file_path ?? d.notebook_path ?? ''] : alvosDoTerminal(c)).filter(Boolean).map(rel).filter((f) => !f.startsWith('..') && !isAbsolute(f));
  if (alvos.some((f) => f.startsWith(`${PASTA}/`)) || (c.includes(PASTA) && /\b(sed\s+-i|mv|cp|rm)\b/.test(c))) return 'os arquivos do trilho só mudam pelo script';
  if (/forja-falas/.test(c)) return 'o registro das falas do usuário não se mexe';
  const w = abertos(raiz)[0], cmd = comando(raiz);
  if (escrita && alvos.some((f) => f.startsWith('docs/rfc/')) && !w?.etapas.rfc && w?.caminho.includes('rfc')
    && /^[\s|*_-]*status\b[\s:|*_]*aprovad/im.test(String(d.new_string ?? d.content ?? ''))) return `a RFC só vira Aprovada com a resposta do usuário. Rode: ${cmd} pedir rfc`;

  const mexidos = alvos.filter(ehCodigo);
  if (/\bgit\b[^;&|\n]*\bcommit\b/.test(c)) mexidos.push(...noCommit(raiz, c, rel).filter(ehCodigo));
  if (!mexidos.length) return null;
  if (!w) return `nenhum trabalho está aberto. Diga ao usuário o risco e o porquê, e rode: ${cmd} abrir "<título>" --risco baixo|medio|alto --porque "<motivo>"`;
  if (antesDoCodigo(w)) return `"${w.titulo}" tem risco ${NOME_RISCO[w.risco]} e ainda está na etapa "${ETAPAS[etapaAtual(w)].nome}". ${onde(raiz, w)}`;
  if (w.risco === 'baixo' && !w.etapas.risco) {
    const s = mexidos.find((f) => !TESTE.test(f) && sensivel(raiz, f)), n = s ? 0 : tamanho(raiz, w.base) - (w.inicio ?? 0);
    const saida = `Rode: ${cmd} subir medio --porque "<motivo>". Se acha que continua pequeno, sugira ao usuário manter e, com o sim dele: ${cmd} pular risco --motivo "..." --palavras "<fala dele>"`;
    if (s) return `${s} é área sensível (login, dinheiro, permissão, banco), e o trabalho foi aberto como risco baixo. ${saida}`;
    if (n > LIMITE) return `a mudança já passa de ${LIMITE} linhas (${n}), e foi aberta como risco baixo. ${saida}`;
  }
  return null;
}

function gancho() {
  if (process.env.GITHUB_ACTIONS) return; // no CI, quem conduz é o workflow issue-para-pr
  const e = JSON.parse(readFileSync(0, 'utf8')), ev = e.hook_event_name;
  const raiz = raizDe(process.env.CLAUDE_PROJECT_DIR ?? e.cwd ?? process.cwd());
  const contexto = (additionalContext) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: ev, additionalContext } }));
  if (ev === 'PostToolUse') { // resposta dada pela caixa de perguntas
    const r = e.tool_response?.answers ?? e.tool_input?.answers;
    if (r && typeof r === 'object') ouvir(raiz, Object.values(r).flat().join('\n'));
    return;
  }
  const fala = String(e.prompt ?? '').trim();
  if (ev === 'UserPromptSubmit' && fala && !fala.startsWith('<')) ouvir(raiz, fala);
  if (turnoAberto(raiz) && process.env.FORJA_GANCHO !== 'antigravity') return; // lá a tempo não tem travas
  if (ev === 'SessionStart') contexto(`Este projeto é conduzido pela skill forja: siga as etapas na ordem e nunca pule calado.${process.env.FORJA_GANCHO === 'antigravity' ? ' Peça aprovação numa mensagem comum e espere a resposta escrita: o que ele escolhe em ask_question não conta como fala.' : ''}\n${situacao(raiz)}`);
  else if (ev === 'UserPromptSubmit') { if (fala && !fala.startsWith('<')) contexto(`Trilho da Forja. ${onde(raiz)}\nPergunta ou conversa: só responda. Pedido novo: é outro trabalho, abra com o risco dele.`); }
  else if (ev === 'PreToolUse') {
    const motivo = barrar(raiz, e, e.cwd ?? raiz);
    if (!motivo) return;
    if (existsSync(join(raiz, DIARIO))) tentar(() => anotar(raiz, { skill: 'forja', tipo: 'travou', oQue: `Código antes da hora ou fora do risco (${abertos(raiz)[0] ? etapaAtual(abertos(raiz)[0]) : 'sem trabalho aberto'})`, feito: 'Barrado', quem: 'forja' }));
    console.error(`Barrado pelo trilho da Forja: ${motivo}\nNão contorne por outro caminho.`);
    process.exit(2);
  }
}

// ---------- ligar ----------

const [ABRE, FECHA] = ['<!-- forja:trilho:inicio -->', '<!-- forja:trilho:fim -->'];
const instrucao = (p) => `${ABRE}
## Como se desenvolve neste projeto

Todo pedido que muda o produto passa pela skill \`forja\` (\`${p}/skills/forja/SKILL.md\`), mesmo que o usuário não cite.

- **Antes de programar**, diga o risco e por quê, e rode \`node ${p}/${SCRIPT} abrir\`. Baixo: registra e segue, com teste.
  Médio: spec aprovada antes. Alto: PRD, tecnologias, RFC, visual (se houver tela) e spec, nessa ordem.
- **Em cada etapa, abra o SKILL.md dela e siga.** \`node ${p}/${SCRIPT} onde\` diz qual é.
- **As tecnologias aparecem no chat, uma por uma**, com alternativas, prós, contras e custo. O usuário responde antes da RFC.
- **Nunca pule calado.** Etapa que não vale a pena você sugere pular, com o motivo, e espera o sim.
- Trava que barrou é aviso para voltar à etapa, não para achar outro caminho.
${FECHA}
`;
function gravarBloco(arquivo, texto) {
  const t = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '', a = t.indexOf(ABRE), b = t.indexOf(FECHA);
  const novo = a >= 0 && b > a ? t.slice(0, a) + texto.trimEnd() + t.slice(b + FECHA.length) : `${t.trimEnd()}${t.trim() ? '\n\n' : ''}${texto}`;
  if (novo !== t) writeFileSync(arquivo, novo);
  return novo !== t;
}
export function ligar(raiz) {
  const claude = existsSync(join(raiz, '.claude', SCRIPT)), agents = existsSync(join(raiz, '.agents', SCRIPT)), feitos = [];
  if (!claude && !agents) falhar('A skill forja não está neste projeto. Rode "npx github:MathSMB/forja init --blocos decisao".');
  const arq = join(raiz, '.claude/settings.json');
  let cfg = {};
  if (claude && existsSync(arq)) try { cfg = JSON.parse(readFileSync(arq, 'utf8')); } catch { falhar('.claude/settings.json não é um JSON válido. Corrija e rode de novo.'); }
  if (claude) {
    let mudou = false;
    for (const [ev, matcher] of [['SessionStart'], ['UserPromptSubmit'], ['PreToolUse', 'Bash|Edit|Write|MultiEdit|NotebookEdit'], ['PostToolUse', 'AskUserQuestion']]) {
      const l = ((cfg.hooks ??= {})[ev] ??= []);
      if (JSON.stringify(l).includes('trilho.mjs')) continue;
      l.push({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: `node "$CLAUDE_PROJECT_DIR/.claude/${SCRIPT}" gancho`, timeout: 20 }] });
      mudou = true;
    }
    if (mudou) { writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`); feitos.push('.claude/settings.json'); }
    if (gravarBloco(join(raiz, 'CLAUDE.md'), instrucao('.claude'))) feitos.push('CLAUDE.md');
  }
  if (agents && ligarNoAntigravity(raiz, 'trilho')) feitos.push('.agents/hooks.json');
  if (agents && gravarBloco(join(raiz, 'AGENTS.md'), instrucao('.agents'))) feitos.push('AGENTS.md');
  return feitos;
}

// ---------- linha de comando ----------

const hoje = () => new Date().toISOString();
const celula = (t) => String(t ?? '').replace(/\s+/g, ' ').replaceAll('|', '/').trim() || '-';
function fechar(raiz, w, pr) {
  const arq = join(raiz, HISTORICO);
  if (!existsSync(arq)) { mkdirSync(dirname(arq), { recursive: true }); writeFileSync(arq, '# O que foi feito, e por qual caminho\n\nEscrito pelo trilho da Forja, uma linha por trabalho.\n\n| Data | Trabalho | Risco | Por quê | Etapas puladas | PR |\n| --- | --- | --- | --- | --- | --- |\n'); }
  const puladas = Object.entries(w.etapas).filter(([, x]) => x.pulada).map(([e, x]) => `${e}: ${x.motivo}`).join('; ');
  appendFileSync(arq, `| ${hoje().slice(0, 10)} | ${[w.titulo, NOME_RISCO[w.risco], w.porque, puladas, pr].map(celula).join(' | ')} |\n`);
}

function principal() {
  const { values: v, positionals: [cmd, ...resto] } = parseArgs({ allowPositionals: true, options: {
    risco: { type: 'string' }, porque: { type: 'string' }, tela: { type: 'boolean' }, rfc: { type: 'string' }, arquivo: { type: 'string' }, palavras: { type: 'string' },
    motivo: { type: 'string' }, 'com-ajuste': { type: 'string' }, pr: { type: 'string' }, 'sem-teste': { type: 'string' }, recusado: { type: 'boolean' } } });
  const raiz = raizDe(process.cwd()), texto = resto.join(' ').trim(), risco = (x) => { const r = plano(x ?? ''); return RISCOS.includes(r) ? r : falhar('--risco é baixo, medio ou alto.'); };
  const mostrar = (w) => { salvar(raiz, w); console.log(onde(raiz)); };
  const naVez = (w, etapa) => { if (etapaAtual(w) !== etapa) falhar(`A etapa da vez é "${etapaAtual(w)}", não "${etapa}".\n${onde(raiz, w)}`); };

  if (cmd === 'ligar') { const f = ligar(raiz); console.log(f.length ? `Trilho da Forja ligado: ${f.join(', ')}. Vale a partir da próxima sessão.` : 'O trilho já estava ligado.'); }
  else if (cmd === 'situacao') console.log(situacao(raiz));
  else if (cmd === 'onde') console.log(onde(raiz));
  else if (cmd === 'abrir') {
    const r = risco(v.risco), novo = !temCodigo(raiz);
    if (!texto || !v.porque?.trim()) falhar('Use: abrir "<título>" --risco baixo|medio|alto --porque "<por que este risco>" [--tela]');
    if (novo && r !== 'alto') falhar('O projeto ainda não tem código: o primeiro trabalho decide tecnologia e estrutura, então é risco alto.');
    let rfc;
    if (v.rfc) {
      const l = lerRfcDe(raiz, v.rfc); rfc = l.rel;
      if (l.r.situacao !== 'vigor' || !/status[\s:|*_]*aprovad/i.test(readFileSync(join(raiz, rfc), 'utf8')) || !l.r.temSecao || l.r.escolhas.some((x) => !x.resposta)) falhar(`${rfc} não está aprovada, com resposta do usuário em todas as escolhas técnicas.`);
    }
    const nome = `${hoje().slice(0, 10)}-${plano(texto).replaceAll(' ', '-').slice(0, 50)}`;
    let id = nome; for (let i = 2; existsSync(join(raiz, PASTA, `${id}.json`)); i++) id = `${nome}-${i}`;
    const base = tentar(() => git(raiz, 'rev-parse', 'HEAD')) || null, dados = { risco: r, tela: Boolean(v.tela), rfc, novo, temVisual: temVisual(raiz) };
    mostrar({ id, titulo: texto, porque: v.porque.trim(), ...dados, estado: 'aberto', em: hoje(), base, inicio: tamanho(raiz, base), caminho: caminhoDe(dados), etapas: {} });
    console.log(`\nDiga ao usuário, em uma frase: risco ${NOME_RISCO[r]}, porque ${v.porque.trim()}. Ele pode discordar.`);
  } else if (cmd === 'feito') {
    const w = atual(raiz); naVez(w, texto);
    if (ETAPAS[texto].aprova) falhar(`Esta etapa precisa da resposta do usuário: rode pedir ${texto}, mostre e espere.`);
    if (texto === 'pr') falhar('Use encerrar --pr <link>.');
    w.etapas[texto] = { em: hoje(), ...provar(raiz, w, texto, v.arquivo) }; mostrar(w);
  } else if (cmd === 'pedir') {
    const w = atual(raiz); naVez(w, texto);
    if (!ETAPAS[texto].aprova) falhar(`Esta etapa não pede aprovação: rode feito ${texto}.`);
    const p = provar(raiz, w, texto, v.arquivo);
    w.pedido = { etapa: texto, em: hoje(), arquivo: p.arquivo, ...(['rfc', 'spec'].includes(texto) ? { marca: marca(raiz, p.arquivo) } : {}) }; salvar(raiz, w);
    if (texto === 'tecnologias' || texto === 'rfc') console.log(`Mostre no chat, uma por uma, com alternativas, prós, contras, custo e o que custa trocar depois:\n${p.escolhas.length ? p.escolhas.map((e) => `- ${e.escolha}: recomendo ${e.opcao}${e.resposta ? ` · ele já respondeu: ${e.resposta}` : ' · SEM RESPOSTA'}`).join('\n') : '- Nenhuma escolha difícil de trocar. Diga isso a ele.'}`);
    console.log(`\nMostre ${p.arquivo} ao usuário com um resumo em linguagem simples, pergunte se aprova e TERMINE a sua vez. Não continue antes da resposta.`);
  } else if (cmd === 'aprovar') {
    const w = atual(raiz); naVez(w, texto);
    if (w.pedido?.etapa !== texto) falhar(`Rode antes: pedir ${texto}. O usuário precisa ver o que está aprovando.`);
    const f = conferirFala(raiz, v.palavras, w.pedido.em), p = provar(raiz, w, texto, v.arquivo ?? w.pedido.arquivo, true);
    // "Sim, mas troca X" já é resposta: não faz o usuário dizer sim duas vezes. O ajuste fica escrito.
    const ajuste = v['com-ajuste']?.trim(), mudou = w.pedido.marca && marca(raiz, p.arquivo) !== w.pedido.marca;
    if (ajuste && f.conferida && !f.ressalva) falhar('--com-ajuste só vale quando a mensagem dele aprova e pede a mudança. Esta não pede.');
    if (mudou && !ajuste) falhar(`${p.arquivo} mudou depois que você mostrou. Se ele aprovou pedindo exatamente essa mudança: --com-ajuste "<o que ele pediu>". Senão, rode pedir ${texto} de novo e mostre a versão atual.`);
    if (ajuste && !mudou && w.pedido.marca) falhar(`${p.arquivo} ainda não mudou. Faça o ajuste que ele pediu e aprove depois.`);
    w.etapas[texto] = { em: hoje(), arquivo: p.arquivo, palavras: f.palavras, ...(ajuste ? { ajuste } : {}), ...(f.conferida ? {} : { conferida: false }) }; delete w.pedido; mostrar(w);
    if (ajuste) console.log('\nDiga ao usuário, em uma linha, como o ajuste ficou. E siga.');
    else if (f.ressalva) console.log('\nATENÇÃO: a mensagem dele tem ressalva. Se ele pediu mudança, ela precisa estar no documento antes de seguir.');
    if (texto === 'rfc') console.log('\nAgora mude o status da RFC para Aprovada, registre as decisões e crie as issues (skill rfc, seção 3).');
  } else if (cmd === 'pular') {
    const w = atual(raiz);
    if (!v.motivo?.trim()) falhar('Falta --motivo "<por que não vale a pena>".');
    if (texto !== 'risco') naVez(w, texto);
    if (['codigo', 'pr'].includes(texto)) falhar('Código e PR não se pulam. Para desistir: largar "<motivo>".');
    const f = conferirFala(raiz, v.palavras, w.em);
    w.etapas[texto] = { em: hoje(), pulada: true, motivo: v.motivo.trim(), palavras: f.palavras, ...(f.conferida ? {} : { conferida: false }) }; delete w.pedido;
    if (existsSync(join(raiz, DIARIO))) tentar(() => anotar(raiz, { skill: ETAPAS[texto]?.skill ?? 'forja', tipo: 'aceito', oQue: `Etapa ${texto} pulada com o sim do usuário`, feito: v.motivo.trim(), quem: 'forja' }));
    mostrar(w);
  } else if (cmd === 'subir') {
    const w = atual(raiz), r = risco(texto);
    if (RISCOS.indexOf(r) <= RISCOS.indexOf(w.risco)) falhar(`O risco já é ${NOME_RISCO[w.risco]}. Baixar é decisão do usuário: ele escolhe quais etapas pular.`);
    if (!v.porque?.trim()) falhar('Falta --porque "<motivo>".');
    Object.assign(w, { risco: r, porque: `${w.porque}; subiu: ${v.porque.trim()}` });
    w.caminho = caminhoDe({ ...w, temVisual: temVisual(raiz) }); delete w.etapas.codigo; delete w.pedido; mostrar(w);
  } else if (cmd === 'encerrar') {
    const w = atual(raiz), e = etapaAtual(w);
    if (e && e !== 'pr') falhar(`Ainda falta: ${e}.\n${onde(raiz, w)}`);
    if (!v['sem-teste']?.trim() && w.base && !mudouTeste(raiz, w.base)) falhar('Nenhum teste mudou neste trabalho. Escreva o teste, ou explique: encerrar --sem-teste "<motivo>".');
    w.etapas.pr = { em: hoje(), ...(v.pr ? { arquivo: v.pr } : {}), ...(v['sem-teste'] ? { semTeste: v['sem-teste'] } : {}) }; w.estado = 'feito'; salvar(raiz, w); fechar(raiz, w, v.pr);
    console.log(`Encerrado e registrado em ${HISTORICO}. Leve ${HISTORICO} e ${PASTA}/ no mesmo PR.\n\n${situacao(raiz)}`);
  } else if (cmd === 'largar') {
    const w = atual(raiz); if (!texto) falhar('Diga o motivo: largar "<motivo>" --palavras "<fala do usuário>".');
    w.largado = { motivo: texto, ...conferirFala(raiz, v.palavras, w.em) }; w.estado = 'largado'; salvar(raiz, w); console.log(onde(raiz));
  } else if (cmd === 'mapa') {
    if (v.recusado) { gravar(raiz, 'config', { ...config(raiz), mapaRecusado: conferirFala(raiz, v.palavras, '') }); console.log('Registrado. Não ofereço de novo.'); return; }
    if (!existsSync(join(raiz, MAPA))) falhar(`Falta ${MAPA}. Siga references/mapa.md da skill forja.`);
    const t = readFileSync(join(raiz, MAPA), 'utf8'), falta = SECOES.filter((s) => !new RegExp(`^## ${s}[^\\n]*\\n+(?!## )\\S`, 'mi').test(t));
    if (falta.length) falhar(`${MAPA}: falta preencher ${falta.join(', ')}.`);
    console.log('Mapa completo. Mostre o resumo ao usuário e proponha os testes e o pente fino.');
  } else if (cmd === 'ligar-depois') {
    if (!LIGAR.some(([s]) => s === texto)) falhar(`Skill: ${LIGAR.map(([s]) => s).join(', ')}.`);
    const cfg = config(raiz); gravar(raiz, 'config', { ...cfg, adiados: { ...cfg.adiados, [texto]: conferirFala(raiz, v.palavras, '') } }); console.log(`Registrado: ${texto} fica para depois.`);
  } else falhar(`Use: ${readFileSync(EU, 'utf8').split('\n').slice(2, 15).map((l) => l.replace(/^\/\/ {2,3}/, '  ')).join('\n')}`);
}
export const SECOES = ['O que o sistema faz', 'Tecnologias', 'Como está organizado', 'Dados', 'Integrações', 'Como rodar e testar', 'Riscos e dúvidas'];

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  // Erro no gancho nunca atrapalha o trabalho.
  if (process.argv[2] === 'gancho') tentar(gancho);
  else try { principal(); } catch (e) {
    const uso = e instanceof ErroDeUso || String(e.code).startsWith('ERR_PARSE_ARGS');
    console.error(uso ? e.message : e);
    process.exitCode = uso ? 2 : 1;
  }
}
