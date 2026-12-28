#!/usr/bin/env node
// Diário da Forja: o que cada skill cobriu, não cobriu ou deixou escapar neste projeto. Sem dependências.
//   instalar    cria o diário, liga o gancho do Claude Code e põe a regra no CLAUDE.md / AGENTS.md
//   anotar      acrescenta uma linha
//   conferir    compara a branch com o combinado da Forja e anota o que fugiu
//   relatorio   junta os repetidos, de um ou mais projetos
//   gancho      chamado pelo Claude Code depois de cada comando; só age quando um PR é aberto
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { lerRfcs, problemasDasRfcs } from './rfc.mjs';

export const DIARIO = 'docs/forja/diario.md';
export const TIPOS = {
  'nao-cobre': 'a skill não previa o caso',
  ausente: 'a Forja resolveria, mas a skill não estava no projeto',
  atrapalhou: 'a skill pediu algo que não servia ali',
  pulada: 'a skill devia ter sido usada e não foi',
  falhou: 'a regra existia e não foi seguida',
  correcao: 'o usuário precisou corrigir ou pedir de novo',
  travou: 'uma trava barrou a ação',
  funcionou: 'deu certo e vale repetir',
  aceito: 'o usuário viu a fuga e escolheu seguir assim',
};
const CABECALHO = `# Diário da Forja neste projeto

O que as skills da Forja cobriram, não cobriram ou deixaram escapar. A IA e os scripts escrevem; para
virar melhoria, rode \`/registrar-aprendizado\`. Sem dado pessoal, nome de cliente, código ou segredo.

| Data | Branch | Skill | Tipo | O que aconteceu | O que foi feito | Quem anotou |
| --- | --- | --- | --- | --- | --- | --- |
`;

class ErroDeUso extends Error {}
const git = (dir, ...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trim();
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const raizDe = (dir) => tentar(() => git(dir, 'rev-parse', '--show-toplevel'), resolve(dir));

// ---------- anotar ----------

// Pega o descuido comum. Nome de pessoa e de cliente nenhum padrão reconhece: isso fica com quem escreve.
const PESSOAL = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/, 'e-mail'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, 'CPF ou telefone'],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/, 'CNPJ'],
  [/\(?\b\d{2}\)?[ -]?9?\d{4}-\d{4}\b/, 'telefone'],
  [/\b(gh[pousr]_|github_pat_|sk-|xox[abpr]-|AKIA|AIza|eyJ)[\w-]{10,}/, 'chave ou token'],
  [/\b(senha|password|secret|token|api[_-]?key)\s*[:=]\s*\S+/i, 'senha ou token'],
];
const celula = (t) => String(t ?? '').replace(/\s+/g, ' ').replaceAll('|', '/').trim() || '-';

export function anotar(raiz, { skill, tipo, oQue, feito, quem = 'IA' }) {
  if (!skill || !oQue) throw new ErroDeUso('Faltou --skill ou --o-que.');
  if (!Object.hasOwn(TIPOS, tipo ?? '')) throw new ErroDeUso(`--tipo precisa ser um destes: ${Object.keys(TIPOS).join(', ')}.`);
  for (const [padrao, nome] of PESSOAL)
    if (padrao.test(`${oQue} ${feito ?? ''}`)) throw new ErroDeUso(`Não anotei: o texto parece ter ${nome}. Escreva sem esse dado.`);
  const arquivo = join(raiz, DIARIO);
  if (!existsSync(arquivo)) { mkdirSync(dirname(arquivo), { recursive: true }); writeFileSync(arquivo, CABECALHO); }
  const branch = tentar(() => git(raiz, 'branch', '--show-current'));
  const linha = [branch, skill, tipo, oQue, feito, quem].map(celula);
  const atual = readFileSync(arquivo, 'utf8');
  appendFileSync(arquivo, `${atual.endsWith('\n') ? '' : '\n'}| ${new Date().toISOString().slice(0, 10)} | ${linha.join(' | ')} |\n`);
  return true;
}

const lerTexto = (texto) => texto.split(/\r?\n/).filter((l) => /^\| \d{4}-/.test(l)).map((l) => {
  const [data, branch, skill, tipo, oQue, feito, quem] = l.split('|').slice(1, -1).map((c) => c.trim());
  return { data, branch, skill, tipo, oQue, feito, quem };
});
export function ler(raiz) {
  const arquivo = join(raiz, DIARIO);
  return existsSync(arquivo) ? lerTexto(readFileSync(arquivo, 'utf8')) : [];
}

// ---------- conferir ----------

export const CODIGO = /\.(m?[jt]sx?|cjs|vue|svelte|py|java|kt|go|rb|php|cs|rs|swift|dart)$/i;
export const TESTE = /(^|\/)(tests?|testes|__tests__|e2e|spec)\/|[._](test|spec)\.\w+$|(^|\/)test_\w+\.py$|(^|\/)(tests?|testes)\.\w+$|Tests?\.(java|kt|cs)$/i;
export const CASO = /^\s*(?:(?:it|test)(?:\.(?!skip|todo)\w+)*\s*\(|@(?:Parameterized)?Test\b|(?:async\s+)?def\s+test_|func\s+Test\w)|[;{]\s*(?:it|test)\s*\(\s*['"`]/gm;
export const PULADO = /\b(?:it|test|describe)\.(?:skip|only|fixme)\s*\(|\bx(?:it|describe)\s*\(|@Disabled\b|@pytest\.mark\.skip/g;
export const COMMIT = /^(feat|fix|docs|refactor|test|chore|ci|style|perf|build|revert)(\([^)]+\))?!?: \S/;
export const IA = /claude|anthropic|codex|openai|gemini|copilot/i;
export const FORA = /(^|\/)(node_modules|dist|build|\.claude|\.agents)\//;

export const temSkill = (raiz, s) => [raiz, homedir()].some((b) => ['.claude', '.agents'].some((p) => existsSync(join(b, p, 'skills', s))));

function acharBase(raiz, pedida) {
  const atual = tentar(() => git(raiz, 'branch', '--show-current'));
  const padrao = tentar(() => git(raiz, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'));
  const nomes = pedida ? [`origin/${pedida}`, pedida] : [padrao, 'origin/main', 'origin/master', 'main', 'master'];
  return nomes.find((n) => n && n.replace(/^origin\//, '') !== atual && tentar(() => git(raiz, 'rev-parse', '--verify', '-q', `${n}^{commit}`)));
}

export function conferir(raiz, { base: pedida } = {}) {
  const base = acharBase(raiz, pedida);
  const inicio = base && tentar(() => git(raiz, 'merge-base', base, 'HEAD'));
  if (!inicio) return { erro: `Não achei de onde esta branch saiu${pedida ? ` (${pedida})` : ''}. Diga com --base <branch>.` };
  const commits = git(raiz, 'log', '--no-merges', '--format=%h%x1f%s%x1f%an <%ae>%x1f%(trailers:key=Co-authored-by,separator=%x20)%x1e', `${inicio}..HEAD`)
    .split('\x1e').map((c) => c.trim()).filter(Boolean).map((c) => { const [hash, titulo, autor, juntos] = c.split('\x1f'); return { hash, titulo, autor, juntos }; });
  const mudancas = git(raiz, '-c', 'core.quotepath=off', 'diff', '--name-status', '--no-renames', inicio, 'HEAD')
    .split('\n').filter(Boolean).map((l) => { const [s, ...n] = l.split('\t'); return { s, nome: n.join('\t') }; }).filter((m) => !FORA.test(m.nome));
  const testes = mudancas.filter((m) => TESTE.test(m.nome) && CODIGO.test(m.nome));
  const codigo = mudancas.filter((m) => m.s !== 'D' && CODIGO.test(m.nome) && !TESTE.test(m.nome));

  const contar = (rev, padrao) => testes.reduce((n, m) =>
    n + (tentar(() => git(raiz, 'show', `${rev}:${m.nome}`)).match(padrao)?.length ?? 0), 0);
  const sumiram = contar(inicio, CASO) - contar('HEAD', CASO);
  const pulados = contar('HEAD', PULADO) - contar(inicio, PULADO);
  const semPadrao = commits.filter((c) => !COMMIT.test(c.titulo));
  const comIa = commits.filter((c) => IA.test(c.autor) || IA.test(c.juntos));
  const funcionalidades = commits.filter((c) => /^feat\b/.test(c.titulo));

  const itens = [];
  const item = (skill, combinado, ok, fuga, detalhe) => itens.push({ skill, combinado, ok, fuga, detalhe });
  if (codigo.length) item('testes', 'Mudança de código vem com teste', testes.some((m) => m.s !== 'D'), 'Código mudou sem nenhum teste junto', `${codigo.length} arquivo(s) de código`);
  if (testes.length) {
    item('testes', 'Nenhum teste some', sumiram <= 0, 'A branch terminou com menos testes do que começou', `${sumiram} a menos`);
    item('testes', 'Nenhum teste pulado', pulados <= 0, 'Teste novo pulado ou com .only', `${pulados} a mais`);
  }
  if (funcionalidades.length && temSkill(raiz, 'spec')) {
    // Vale a spec escrita ou marcada nesta branch, commit a commit. Só arquivar uma antiga não conta.
    const specs = new Set(git(raiz, '-c', 'core.quotepath=off', 'log', '--no-merges', '--no-renames', '--diff-filter=AM', '--name-only', '--format=', `${inicio}..HEAD`, '--', 'openspec/changes')
      .split('\n').map((n) => n.split('/')[2]).filter((n) => n && n !== 'archive'));
    item('spec', 'Funcionalidade nova tem spec', specs.size > 0, 'Funcionalidade nova sem spec', `${specs.size} spec(s) para ${funcionalidades.length} commit(s) feat`);
  }
  // Só as RFCs desta branch: as antigas são cobradas quando um turno da tempo começa.
  const rfcs = lerRfcs(raiz).filter((r) => r.situacao === 'vigor' && mudancas.some((m) => m.s !== 'D' && m.nome === `docs/rfc/${r.nome}.md`));
  if (rfcs.length) {
    const p = problemasDasRfcs(rfcs);
    item('rfc', 'Tecnologia da RFC tem resposta do usuário', !p.length, 'RFC aprovada com tecnologia sem resposta do usuário', p.join('; '));
  }
  if (codigo.length && temSkill(raiz, 'seguranca'))
    item('seguranca', 'Segurança conferida no CI', ['seguranca', 'quality-gate'].some((w) => existsSync(join(raiz, `.github/workflows/${w}.yml`))), 'Skill de segurança presente, mas sem o workflow no CI', 'rode a skill seguranca');
  if (commits.length) {
    item('commit', 'Títulos em Conventional Commits', !semPadrao.length, 'Commit fora do padrão de título', semPadrao.map((c) => c.hash).slice(0, 5).join(', '));
    item('commit', 'Sem atribuição de IA', !comIa.length, 'Commit com IA como autora ou coautora', `${comIa.length} de ${commits.length}`);
  }
  return { base, inicio, commits: commits.length, itens };
}

function tabela({ base, commits, itens }) {
  if (!itens.length) return `Nada para conferir contra ${base} (${commits} commits).`;
  return [`Conferência contra ${base} (${commits} commits)`, '', '| Combinado | Skill | Bateu? |', '| --- | --- | --- |',
    ...itens.map((i) => `| ${i.combinado} | \`${i.skill}\` | ${i.ok ? `✅${i.skill === 'spec' ? ` ${i.detalhe}` : ''}` : `❌ ${i.fuga} (${i.detalhe})`} |`)].join('\n');
}

function conferirEAnotar(raiz, op) {
  const r = conferir(raiz, op);
  if (r.erro) return { texto: r.erro, fugas: 0, repetidas: [], erro: true };
  const branch = celula(tentar(() => git(raiz, 'branch', '--show-current')));
  // O que o diário já dizia antes desta branch. Na nuvem o nome da branch se repete, então só o nome não basta.
  const antes = lerTexto(tentar(() => git(raiz, 'show', `${r.inicio}:${DIARIO}`))), agora = ler(raiz);
  const fugas = r.itens.filter((i) => !i.ok), repetidas = [];
  for (const i of fugas) {
    const igual = (l) => l.skill === i.skill && l.oQue === i.fuga;
    const daqui = agora.filter((l) => igual(l) && l.tipo === 'falhou' && l.branch === branch).length - antes.filter((l) => igual(l) && l.tipo === 'falhou' && l.branch === branch).length;
    const jaHavia = antes.some((l) => igual(l) && l.tipo === 'falhou') || agora.some((l) => igual(l) && l.tipo === 'falhou' && l.branch !== branch);
    if (jaHavia && !agora.some((l) => igual(l) && l.tipo === 'aceito')) repetidas.push(i);
    // O script confere o mesmo PR mais de uma vez: a mesma fuga conta uma só por branch.
    if (daqui <= 0) anotar(raiz, { skill: i.skill, tipo: 'falhou', oQue: i.fuga, quem: 'script' });
  }
  const aviso = repetidas.length ? `\n\nRepetida, já tinha acontecido antes: ${repetidas.map((i) => `${i.fuga} (${i.skill})`).join('; ')}.` : '';
  return { texto: tabela(r) + aviso, fugas: fugas.length, repetidas };
}

// ---------- relatorio ----------

export function relatorio(pastas) {
  const grupos = new Map();
  let total = 0;
  for (const p of pastas) {
    const raiz = raizDe(p);
    for (const l of ler(raiz)) {
      total++;
      const chave = `${l.skill}|${l.tipo}|${l.oQue.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
      const g = grupos.get(chave) ?? { ...l, vezes: 0, projetos: new Set() };
      g.vezes++; g.projetos.add(basename(raiz)); g.ultima = l.data > (g.ultima ?? '') ? l.data : g.ultima;
      if (l.feito !== '-') g.feito = l.feito;
      grupos.set(chave, g);
    }
  }
  if (!total) return 'O diário está vazio.';
  const ordem = [...grupos.values()].sort((a, b) => b.projetos.size - a.projetos.size || b.vezes - a.vezes || b.ultima.localeCompare(a.ultima));
  const linhas = (lista) => lista.map((g) => `| ${g.vezes} | \`${g.skill}\` | ${g.tipo} | ${g.oQue} | ${g.feito} | ${[...g.projetos].join(', ')} | ${g.ultima} |`);
  const parte = (titulo, lista) => (lista.length ? ['', `## ${titulo}`, '', '| Vezes | Skill | Tipo | O que aconteceu | O que foi feito | Projetos | Última |', '| --- | --- | --- | --- | --- | --- | --- |', ...linhas(lista)] : []);
  const bom = (g) => ['funcionou', 'travou'].includes(g.tipo), aceito = (g) => g.tipo === 'aceito';
  return [`# Relatório do diário da Forja`, '', `${total} anotação(ões), ${grupos.size} assunto(s) diferente(s).`,
    ...parte('Para melhorar', ordem.filter((g) => !bom(g) && !aceito(g))), ...parte('O usuário escolheu seguir assim', ordem.filter(aceito)), ...parte('O que funcionou', ordem.filter(bom))].join('\n');
}

// ---------- gancho ----------

export function abriuPr({ tool_name: ferramenta = '', tool_input: dados = {} }) {
  if (/create_pull_request$/.test(ferramenta)) return true;
  const c = ferramenta === 'Bash' ? String(dados.command ?? '') : '';
  if (/\bgh\s+pr\s+create\b/.test(c)) return true;
  return /\bgh\s+api\b[\s\S]*\/pulls(?=["'\s]|$)/.test(c) && /\s(-f|-F|--field|--raw-field|--input|--method[ =]POST|-X ?POST)/.test(c) && !/(-X ?|--method[ =])(GET|PUT|PATCH|DELETE)/.test(c);
}

function gancho() {
  const entrada = JSON.parse(readFileSync(0, 'utf8'));
  if (!abriuPr(entrada)) return;
  const raiz = [entrada.cwd, process.env.CLAUDE_PROJECT_DIR].filter(Boolean).map(raizDe).find((r) => existsSync(join(r, DIARIO)));
  if (!raiz) return;
  const { texto, fugas, repetidas } = conferirEAnotar(raiz, {});
  const additionalContext = `Diário da Forja: um PR foi aberto e a branch foi conferida.\n\n${texto}\n\n` +
    (fugas ? 'Conserte o que der nesta branch e diga ao usuário, em uma linha, o que fugiu. O script já anotou essas fugas. ' : '') +
    (repetidas.length ? `\n\nPARE ANTES DO PRÓXIMO PR. O que está como "repetida" já foi avisado e continua acontecendo. Pergunte ao usuário agora, em linguagem simples: o que é, o risco e se ele quer que você resolva já. ` +
      `Se ele escolher seguir assim, registre com as palavras dele, e a pergunta não volta:\n${repetidas.map((i) => `${comando(raiz)} anotar --skill ${i.skill} --tipo aceito --o-que "${i.fuga}" --feito "<motivo dele>"`).join('\n')}\n\n` : '') +
    'Se nesta tarefa alguma skill não cobriu o caso, atrapalhou ou foi pulada, ou se o usuário precisou te corrigir, anote agora ' +
    `(${comando(raiz)} anotar --skill <nome> --tipo <tipo> --o-que "..." --feito "..."). Se nada fugiu, não anote. ` +
    `Se ${DIARIO} mudou, faça commit dele nesta branch.`;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } }));
}

// ---------- instalar ----------

const PASTA = 'skills/registrar-aprendizado/scripts/diario.mjs';
const comando = (raiz) => `node ${['.claude', '.agents'].map((p) => `${p}/${PASTA}`).find((c) => existsSync(join(raiz, c))) ?? `"${fileURLToPath(import.meta.url)}"`}`;
const [ABRE, FECHA] = ['<!-- forja:diario:inicio -->', '<!-- forja:diario:fim -->'];
const regra = (cmd) => `${ABRE}
## Diário da Forja

As skills da Forja melhoram com o que acontece aqui. Vale em toda tarefa, com o usuário junto ou não.

- **Siga a skill da etapa.** Se ela não cobre o caso, siga com o que der, sem fingir que cobriu, e anote.
- **Anote na hora**, em uma linha, quando uma skill não cobriu, atrapalhou ou foi pulada, e quando o usuário
  precisou corrigir ou pedir de novo: \`${cmd} anotar --skill <nome> --tipo <tipo> --o-que "..." --feito "..."\`.
  Tipos: ${Object.keys(TIPOS).join(', ')}.
- **Ao abrir um PR**, rode \`${cmd} conferir\` (no Claude Code, um gancho roda sozinho).
- Escreva de forma genérica: nada de dado pessoal, nome de cliente, trecho de código, conversa ou segredo.
- Anotar não autoriza mudar a skill nem pular a regra. Quem decide é o usuário, com \`/registrar-aprendizado\`.
${FECHA}
`;

function gravarRegra(arquivo, texto) {
  const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '';
  const [a, b] = [atual.indexOf(ABRE), atual.indexOf(FECHA)];
  const novo = a >= 0 && b > a ? atual.slice(0, a) + texto.trimEnd() + atual.slice(b + FECHA.length) : `${atual.trimEnd()}${atual.trim() ? '\n\n' : ''}${texto}`;
  if (novo !== atual) writeFileSync(arquivo, novo);
  return novo !== atual;
}

export function instalar(raiz) {
  const feitos = [];
  const settings = join(raiz, '.claude/settings.json');
  const noClaude = existsSync(join(raiz, '.claude', PASTA)), noAgents = existsSync(join(raiz, '.agents', PASTA));
  if (!noClaude && !noAgents) throw new ErroDeUso('A skill registrar-aprendizado não está neste projeto. Rode "npx github:MathSMB/forja init --blocos rotina".');
  // Lê antes de gravar qualquer coisa: settings.json quebrado não pode deixar a instalação pela metade.
  let cfg = {};
  if (noClaude && existsSync(settings)) {
    try { cfg = JSON.parse(readFileSync(settings, 'utf8')); } catch { throw new ErroDeUso('.claude/settings.json não é um JSON válido. Corrija e rode de novo.'); }
  }
  if (!existsSync(join(raiz, DIARIO))) { mkdirSync(join(raiz, dirname(DIARIO)), { recursive: true }); writeFileSync(join(raiz, DIARIO), CABECALHO); feitos.push(DIARIO); }
  if (noClaude) {
    const depois = ((cfg.hooks ??= {}).PostToolUse ??= []);
    if (!JSON.stringify(depois).includes('diario.mjs')) {
      depois.push({ matcher: 'Bash|mcp__.*create_pull_request', hooks: [{ type: 'command', command: `node "$CLAUDE_PROJECT_DIR/.claude/${PASTA}" gancho`, timeout: 30 }] });
      writeFileSync(settings, `${JSON.stringify(cfg, null, 2)}\n`);
      feitos.push('.claude/settings.json');
    }
    if (gravarRegra(join(raiz, 'CLAUDE.md'), regra(`node .claude/${PASTA}`))) feitos.push('CLAUDE.md');
  }
  if (noAgents && gravarRegra(join(raiz, 'AGENTS.md'), regra(`node .agents/${PASTA}`))) feitos.push('AGENTS.md');
  return feitos;
}

// ---------- linha de comando ----------

function principal() {
  const { values: v, positionals: [cmd, ...resto] } = parseArgs({
    allowPositionals: true,
    options: { skill: { type: 'string' }, tipo: { type: 'string' }, 'o-que': { type: 'string' }, feito: { type: 'string' }, base: { type: 'string' } },
  });
  const raiz = raizDe(process.cwd());
  if (cmd === 'anotar') { anotar(raiz, { skill: v.skill, tipo: v.tipo, oQue: v['o-que'], feito: v.feito }); console.log(`Anotado em ${DIARIO}.`); }
  else if (cmd === 'conferir') { const r = conferirEAnotar(raiz, { base: v.base }); console.log(r.texto); if (r.erro) process.exitCode = 2; }
  else if (cmd === 'relatorio') console.log(relatorio(resto.length ? resto : [raiz]));
  else if (cmd === 'instalar') { const f = instalar(raiz); console.log(f.length ? `Diário ligado: ${f.join(', ')}.` : 'O diário já estava ligado.'); }
  else throw new ErroDeUso(`Use: diario.mjs instalar | anotar | conferir [--base main] | relatorio [pasta...]\nTipos:\n${Object.entries(TIPOS).map(([t, d]) => `  ${t}: ${d}`).join('\n')}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  // O gancho nunca atrapalha o trabalho: erro nele é silencioso.
  if (process.argv[2] === 'gancho') tentar(gancho);
  else try { principal(); } catch (e) {
    const uso = e instanceof ErroDeUso || String(e.code).startsWith('ERR_PARSE_ARGS');
    console.error(uso ? e.message : e);
    process.exitCode = uso ? 2 : 1;
  }
}
