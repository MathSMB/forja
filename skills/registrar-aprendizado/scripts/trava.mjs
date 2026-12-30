#!/usr/bin/env node
// Trava básica da Forja: barra o comando que apaga sem volta, e o essencial de segurança enquanto não há quality gate.
//   ligar | desligar      põe ou tira os ganchos do projeto (.claude/settings.json)
//   testar "<comando>"    diz se barraria, sem executar nada
//   gancho                chamado pelo Claude Code e, com antigravity.mjs no meio, pelo Antigravity
// O comando é lido como texto. Barra o descuido, não um programa que apaga por dentro: backup continua necessário.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ligarNoAntigravity } from './antigravity.mjs';
import { DIARIO, anotar } from './diario.mjs';

const EU = fileURLToPath(import.meta.url), SCRIPT = 'skills/registrar-aprendizado/scripts/trava.mjs';
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const git = (dir, ...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trimEnd();
const raizDe = (dir) => tentar(() => git(dir, 'rev-parse', '--show-toplevel'), resolve(dir));

// ---------- ler o comando ----------

/** Quebra o texto em comandos simples: [{ args, entrada, cano }]. "cano" liga os que estão no mesmo pipe. */
export function comandos(texto) {
  const saida = [], pendentes = [];
  let args = [], atual = null, aspas = null, cano = 0, dentroDe = [];
  const palavra = () => { if (atual !== null) args.push(atual); atual = null; };
  const fecha = (mesmoCano) => { palavra(); if (args.length) saida.push({ args, entrada: '', cano }); args = []; if (!mesmoCano) cano++; };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === aspas) aspas = null;
      else if (aspas === '"' && c === '\\' && /["\\$`]/.test(texto[i + 1] ?? '')) atual += texto[++i];
      else atual += c;
      continue;
    }
    if (c === '"' || c === "'") { aspas = c; atual ??= ''; continue; }
    if (c === '\\') { if (texto[i + 1] === '\n') i++; else atual = (atual ?? '') + (texto[++i] ?? ''); continue; }
    if (c === '#' && atual === null) { while (i + 1 < texto.length && texto[i + 1] !== '\n') i++; continue; }
    const doc = c === '<' && texto.slice(i).match(/^<<-?\s*(["']?)([\w.-]+)\1/);
    if (doc && texto[i + 2] !== '<') { palavra(); pendentes.push([doc[2], saida.length]); i += doc[0].length - 1; continue; }
    if (c === '\n') {
      fecha(false);
      for (const [fim, n] of pendentes.splice(0)) {
        const resto = texto.slice(i + 1), m = resto.match(new RegExp(`(^|\\n)[\\t ]*${fim.replace(/[.\\-]/g, '\\$&')}[\\t ]*(?=\\n|$)`));
        const corpo = m ? resto.slice(0, m.index) : resto;
        if (saida[n]) saida[n].entrada += corpo;
        i += m ? m.index + m[0].length : resto.length;
      }
      continue;
    }
    if (c === '|' && texto[i + 1] !== '|') { fecha(true); continue; }
    if (/[;&|()`]/.test(c) && !(c === '&' && (texto[i - 1] === '>' || texto[i + 1] === '>')) && !(c === '(' && atual?.endsWith('$'))) { fecha(false); continue; }
    if (c === '(' ) { atual = atual.slice(0, -1) || null; fecha(false); continue; }
    if (/\s/.test(c)) { palavra(); continue; }
    atual = (atual ?? '') + c;
  }
  fecha(false);
  // O que vem dentro de aspas duplas com $( ) também roda.
  for (const { args: a } of [...saida]) for (const x of a) for (const m of x.matchAll(/\$\(([^()]+)\)/g)) dentroDe.push(m[1]);
  return [...saida, ...dentroDe.flatMap((t) => comandos(t).map((x) => ({ ...x, cano: `s${cano++}` })))];
}

const FRENTE = new Set(['sudo', 'env', 'time', 'nohup', 'exec', 'command', 'xargs', 'then', 'do', 'else', '{', '!', 'npx', 'bunx', 'pnpx', 'dotenv', '--']);
/** Tira sudo, VAR=valor, npx, xargs... da frente. */
function limpar(args) {
  const a = [...args], amb = {};
  while (a.length) {
    const v = a[0].match(/^(\w+)=(.*)$/s);
    if (v) { amb[v[1]] = v[2]; a.shift(); } else if (FRENTE.has(a[0])) { a.shift(); while (a[0]?.startsWith('-') && a.length > 1) a.shift(); } else break;
  }
  return { nome: basename((a[0] ?? '').replaceAll('\\', '/')).replace(/\.exe$/i, ''), args: a.slice(1), amb };
}

// ---------- pastas e arquivos ----------

const GERADAS = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.svelte-kit', '.cache', '.turbo', '.parcel-cache', '.vite', 'target', '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache',
  '.gradle', '.venv', 'venv', 'tmp', 'temp', 'test-results', 'playwright-report', '.nyc_output', 'bin', 'obj', '.angular', '.expo', '.dart_tool', '.terraform']);
const BANCO = /\.(db|sqlite3?|mdb)$/i;
const dentroDe = (pai, f) => { const r = relative(pai, f); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };

/** Dá para recuperar? Pasta gerada, temporária, que não existe, ou igual ao que está no git. */
function temVolta(alvo, dir, raiz, texto) {
  let p = alvo.replace(/^~(?=\/|$)/, homedir()).replace(/^\$\{?HOME\}?/, homedir()).replace(/^\$\{?(TMPDIR|RUNNER_TEMP)\}?/, tmpdir()).replace(/^"?\$\{?(PWD|CLAUDE_PROJECT_DIR)\}?/, raiz);
  const v = p.match(/^\$\{?(\w+)\}?/);
  if (v) return new RegExp(`\\b${v[1]}=["']?\\$\\(mktemp`).test(texto); // variável: só se nasceu de um mktemp aqui mesmo
  p = p.replace(/\/?\*+$/, '') || '.';
  const abs = resolve(dir, p), temp = [tmpdir(), '/tmp', '/var/tmp', '/private/tmp'];
  if (temp.some((t) => dentroDe(t, abs) && abs !== t) && !dentroDe(raiz, abs)) return true;
  if (dentroDe(abs, raiz) || abs === homedir()) return false; // o projeto inteiro, ou algo acima dele
  if (/[*?[{]/.test(p)) return relative(raiz, abs).split(/[\\/]/).slice(0, -1).some((s) => GERADAS.has(s));
  if (!existsSync(abs)) return true;
  if (!dentroDe(raiz, abs)) return false;
  const rel = relative(raiz, abs), partes = rel.split(/[\\/]/);
  if (partes.includes('.git')) return false;
  if (partes.some((s) => GERADAS.has(s))) return true;
  return tentar(() => Boolean(git(raiz, 'ls-files', '--', rel)) && !git(raiz, 'status', '--porcelain', '--ignored', '--', rel), false);
}

// ---------- banco ----------

const CLIENTES = /^(psql|mysql|mariadb|sqlite3|sqlcmd|duckdb|bq|cockroach|clickhouse-client|wrangler|turso|prisma|supabase)$/;
export function sqlPerigoso(sql) {
  const t = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''");
  if (/\bdrop\s+(table|database|schema|column)\b/i.test(t)) return 'apaga tabela, coluna ou banco inteiro';
  if (/\btruncate\s+(table\s+)?["`\w]/i.test(t)) return 'esvazia a tabela inteira';
  for (const c of t.split(';')) {
    if (/\bdelete\s+from\s+\S+/i.test(c) && !/\bwhere\b/i.test(c)) return 'DELETE sem WHERE apaga todas as linhas';
    if (/\bupdate\s+\S+\s+set\b/i.test(c) && !/\bwhere\b/i.test(c)) return 'UPDATE sem WHERE muda todas as linhas';
  }
  return null;
}
const RESETS = [
  [/\bprisma\s+migrate\s+reset\b|\bprisma\s+db\s+push\b.*--(force-reset|accept-data-loss)/, 'recria o banco do zero'],
  [/\b(rails|rake)\s+(\S+\s+)*db:(drop|reset|migrate:reset|purge)/, 'apaga o banco'],
  [/\bartisan\s+(migrate:(fresh|reset|refresh)|db:wipe)\b/, 'apaga as tabelas'],
  [/\bmanage\.py\s+(flush|reset_db)\b/, 'esvazia o banco'],
  [/\balembic\s+downgrade\s+base\b|\bflyway\b.*\bclean\b|\bknex\s+migrate:rollback\b.*--all|\bsequelize(-cli)?\s+db:(drop|migrate:undo:all)|\btypeorm\S*\s+.*schema:drop|\bsupabase\s+db\s+reset\b/, 'desfaz ou apaga o banco'],
  [/^dropdb\b|^mysqladmin\b.*\bdrop\b|\bheroku\s+pg:reset\b/, 'apaga o banco'],
  [/^redis-cli\b.*\bflush(all|db)\b/i, 'esvazia o Redis'],
  [/^mongo(sh)?\b.*(dropDatabase\(|\.drop\(|deleteMany\(\s*\{\s*\}\s*\))/, 'apaga dados do Mongo'],
];
const INFRA = [
  [/^(terraform|tofu|pulumi|cdk)\b.*(\s|^)-?-?destroy\b/, 'destrói a infraestrutura'],
  [/^docker(-compose)?\b.*\bdown\b.*\s(-v|--volumes)\b|^docker\s+volume\s+(rm|prune)\b|^docker\s+system\s+prune\b.*--volumes/, 'apaga os volumes, onde fica o banco'],
  [/^kubectl\s+delete\b.*(\b(ns|namespaces?|pvc?|persistentvolume\w*)\b|--all\b)/, 'apaga recursos com dados do cluster'],
  [/^aws\s+s3\s+(rb\b|rm\b.*--recursive)|^aws\s+(rds|dynamodb)\s+delete-|^gsutil\b.*\srm\b.*\s-\w*r|^gcloud\b.*\b(projects|sql|buckets|databases)\b.*\bdelete\b|^fly(ctl)?\s+(apps?|volumes?)\s+destroy\b/, 'apaga dados na nuvem'],
  [/^gh\s+repo\s+delete\b|^gh\s+api\b(?=.*(-X|--method)[ =]?DELETE\b).*\brepos\/[^/\s]+\/[^/\s]+\/?(\s|$)/, 'apaga o repositório'],
  [/^mkfs|^dd\b.*\bof=\/dev\//, 'apaga o disco'],
];

// ---------- git ----------

function gitPerigoso(args, dir, basico) {
  const a = [...args];
  while (a[0]?.startsWith('-')) { if (a[0] === '-C') dir = resolve(dir, a[1] ?? '.'); a.splice(0, /^(-C|-c)$/.test(a[0]) ? 2 : 1); }
  const [sub, ...r] = a, tem = (...x) => r.some((y) => x.includes(y)), curta = (l) => r.some((x) => new RegExp(`^-[a-zA-Z]*${l}`).test(x) && !x.startsWith('--'));
  const solto = (...alvo) => tentar(() => git(dir, 'status', '--porcelain', '--untracked-files=no', ...(alvo.length ? ['--', ...alvo] : [])));
  if (sub === 'reset' && tem('--hard') && solto()) return 'joga fora mudanças que ainda não têm commit';
  if (sub === 'clean' && (curta('f') || tem('--force')) && !curta('n') && !tem('--dry-run')) {
    const lista = tentar(() => git(dir, 'clean', '-n', ...r.filter((x) => !/^--(force|quiet)$/.test(x)).map((x) => (/^-[a-zA-Z]+$/.test(x) ? x.replace(/[fqi]/g, '') : x)).filter((x) => x !== '-')), 'x').split('\n').filter(Boolean);
    if (lista.some((l) => !GERADAS.has(basename(l.replace(/^Would (remove|skip repository) /, '').replace(/\/$/, ''))))) return 'apaga arquivos que o git ainda não guardou';
  }
  if ((sub === 'checkout' || sub === 'switch') && (curta('f') || tem('--force', '--discard-changes')) && solto()) return 'joga fora mudanças que ainda não têm commit';
  if (sub === 'checkout' && !tem('-b', '-B')) { const i = r.indexOf('--'), alvo = i >= 0 ? r.slice(i + 1) : r.filter((x) => x === '.' || (!x.startsWith('-') && existsSync(resolve(dir, x)))); if (alvo.length && solto(...alvo)) return 'desfaz mudanças que ainda não têm commit'; }
  if (sub === 'restore' && (!tem('--staged', '-S') || tem('--worktree', '-W'))) { const alvo = r.filter((x) => !x.startsWith('-')); if (alvo.length && solto(...alvo)) return 'desfaz mudanças que ainda não têm commit'; }
  if (sub === 'stash' && ['drop', 'clear'].includes(r[0]) && tentar(() => git(dir, 'stash', 'list'))) return 'apaga o trabalho guardado no stash';
  if (sub === 'push' && basico) {
    const refs = r.filter((x) => !x.startsWith('-')).slice(1), aqui = tentar(() => git(dir, 'branch', '--show-current'));
    const destinos = (refs.length ? refs : [aqui]).map((x) => (x === 'HEAD' ? aqui : x)).map((x) => x.replace(/^\+/, '').split(':').pop().replace('refs/heads/', ''));
    if (curta('f') || tem('--force') || refs.some((x) => x.startsWith('+'))) return 'push forçado apaga o que está no GitHub (se precisar mesmo, use --force-with-lease)';
    // O primeiro push de um repositório novo é na principal mesmo.
    const p = destinos.find((x) => ['main', 'master'].includes(x) && tentar(() => git(dir, 'rev-parse', '-q', '--verify', `refs/remotes/origin/${x}`)));
    if (p) return `push direto na ${p}: abra uma branch e um PR`;
  }
  return null;
}

// ---------- decidir ----------

const ENV = /(^|\/)\.env(\.(?!(exemplo|example|sample|template)$)[\w.-]+)?$/i;
const LE = /^(cat|less|more|head|tail|bat|grep|rg|awk|sed|cut|sort|strings|xxd|base64|source|\.|cp|mv|curl|nl|tac|Get-Content|gc|type)$/i;
const DE_TESTE = (amb, t) => /^test/i.test(amb.NODE_ENV ?? amb.RAILS_ENV ?? amb.APP_ENV ?? '') || /[_-]test\b/i.test(amb.DATABASE_URL ?? '') || /--env[= ]test\b/.test(t);

/** Motivo para barrar, ou null. basico: sem quality gate, cuida também de segredo e de push. */
export function perigo(texto, { raiz, dir = raiz, basico = true } = {}, fundo = 0) {
  if (fundo > 4) return null;
  const lista = comandos(texto);
  for (const cmd of lista) {
    const { nome, args, amb } = limpar(cmd.args), linha = [nome, ...args].join(' ');
    if (nome === 'cd' && args[0]) { dir = resolve(dir, args[0].replace(/^~/, homedir())); continue; }
    if (/^(ba|z|da)?sh$/.test(nome) || nome === 'eval') {
      const i = args.findIndex((x) => /^-\w*c$/.test(x)), dentro = nome === 'eval' ? args.join(' ') : i >= 0 ? args[i + 1] : cmd.entrada, m = dentro && perigo(dentro, { raiz, dir, basico }, fundo + 1);
      if (m) return m;
      continue;
    }
    if (nome === 'git') { const m = gitPerigoso(args, dir, basico); if (m) return m; continue; }

    const rm = nome === 'rm', win = /^(Remove-Item|ri|rmdir|rd|del|erase)$/i.test(nome) && args.some((x) => /^(-Recurse|-r|\/s)$/i.test(x));
    if (rm || win) {
      const fundoTodo = win || args.some((x) => /^-[a-zA-Z]*[rR]/.test(x) || x === '--recursive');
      const alvos = args.filter((x, i) => !/^-|^\/[a-z]$/i.test(x) && !/^\d*[<>]/.test(x) && !/^\d*>+$/.test(args[i - 1] ?? ''));
      if (fundoTodo && !alvos.length && cmd.args.includes('xargs')) return 'apaga pastas de uma lista que não dá para conferir';
      const ruim = alvos.find((x) => (fundoTodo || BANCO.test(x)) && !temVolta(x, dir, raiz, texto));
      if (ruim) return `apaga ${ruim}, que não está salvo no git`;
    }
    if (nome === 'find' && (args.includes('-delete') || args.some((x, i) => x === '-exec' && /(^|\/)rm$/.test(args[i + 1] ?? '')))) {
      const lixo = args.some((x, i) => /^-i?name$/.test(args[i - 1] ?? '') && (/\.(pyc|log|tmp|bak|map|class|o)$/i.test(x) || GERADAS.has(x) || x === '.DS_Store'));
      const onde = args[0] && !args[0].startsWith('-') ? args[0] : '.';
      if (!lixo && !temVolta(onde, dir, raiz, texto)) return `apaga em lote dentro de ${onde}`;
    }
    for (const [re, m] of INFRA) if (re.test(linha)) return m;
    if (!DE_TESTE(amb, linha)) for (const [re, m] of RESETS) if (re.test(linha)) return m;

    if ([nome, ...args].some((x) => CLIENTES.test(basename(x))) && !/^(echo|printf|grep|rg|cat|which|man|brew|apt|apt-get|npm|pnpm|yarn|pip)$/.test(nome) && !DE_TESTE(amb, linha)) {
      const arq = args.filter((x, i) => nome !== 'sqlite3' || i > args.findIndex((y) => !y.startsWith('-'))), banco = args.find((x) => !x.startsWith('-')) ?? '';
      if (nome === 'sqlite3' && (banco === ':memory:' || (/^(\/tmp|\/var\/tmp|\$TMPDIR)\//.test(banco)))) continue;
      const irmaos = lista.filter((x) => x.cano === cmd.cano), arquivos = irmaos.flatMap((x) => x.args).map((x) => x.replace(/^(--?file=|<|\.read )/, '')).filter((x) => /\.sql$/i.test(x));
      // Um argumento por linha: "--command" não pode virar comentário de SQL e esconder o resto.
      const sql = [arq.join('\n;\n'), ...irmaos.map((x) => `${x.args.join('\n;\n')}\n;\n${x.entrada}`), ...arquivos.map((f) => tentar(() => readFileSync(resolve(dir, f), 'utf8').slice(0, 1 << 20)))].join('\n;\n'), m = sqlPerigoso(sql);
      if (m) return m;
    }
    if (basico && LE.test(nome) && args.some((x) => ENV.test(x.replaceAll('\\', '/').replace(/^[<@]/, '')))) return 'lê o .env, onde ficam as senhas (use o .env.exemplo)';
  }
  return null;
}

// ---------- gancho ----------

const guardado = (raiz) => tentar(() => resolve(raiz, git(raiz, 'rev-parse', '--git-path', 'forja-trava.json'))) || join(tmpdir(), `forja-trava-${createHash('sha1').update(raiz).digest('hex').slice(0, 12)}.json`);
const ler = (raiz) => tentar(() => JSON.parse(readFileSync(guardado(raiz), 'utf8')), {});
const gravar = (raiz, d) => writeFileSync(guardado(raiz), JSON.stringify(d));
const marca = (raiz, c) => createHash('sha256').update(`${raiz}\n${c}`).digest('hex'); // só a marca: o comando pode ter senha
const LIBERA = /\blibera(r|do|da)?\b[^.!?\n]{0,20}\bapaga/i, NEGA = /\b(n[aã]o|nunca|jamais)\b[^.!?\n]{0,15}\blibera/i;
export const liberou = (t) => LIBERA.test(t) && !NEGA.test(t);

function gancho() {
  if (process.env.GITHUB_ACTIONS) return;
  const e = JSON.parse(readFileSync(0, 'utf8')), raiz = raizDe(process.env.CLAUDE_PROJECT_DIR ?? e.cwd ?? process.cwd());
  const fala = e.hook_event_name === 'UserPromptSubmit' ? String(e.prompt ?? '') : e.hook_event_name === 'PostToolUse' ? Object.values(e.tool_response?.answers ?? {}).flat().join('\n') : null;
  if (fala !== null) {
    const d = ler(raiz);
    if (d.ultimo && !fala.trim().startsWith('<') && liberou(fala)) {
      gravar(raiz, { liberado: d.ultimo, ate: Date.now() + 30 * 60000 });
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: e.hook_event_name, additionalContext: 'O usuário liberou o último comando barrado pela trava da Forja: exatamente aquele, uma vez, nos próximos 30 minutos.' } }));
    }
    return;
  }
  if (e.hook_event_name !== 'PreToolUse') return;
  const d = e.tool_input ?? {}, basico = process.env.FORJA_GANCHO === 'antigravity' || !existsSync(join(raiz, '.claude/hooks/guard.mjs')); // o guard do gate só roda no Claude Code
  let motivo = null, c = '';
  if (['Bash', 'PowerShell'].includes(e.tool_name)) {
    c = String(d.command ?? '');
    motivo = /forja-trava\.json/.test(c) ? 'o registro da trava não se mexe' : perigo(c, { raiz, dir: e.cwd ?? raiz, basico });
  } else if (basico && [d.file_path, d.path, d.glob].filter(Boolean).some((x) => ENV.test(String(x).replaceAll('\\', '/')))) { motivo = 'lê o .env, onde ficam as senhas (use o .env.exemplo)'; c = `ler ${d.file_path ?? d.path ?? d.glob}`; }
  if (!motivo) return;
  const g = ler(raiz), m = marca(raiz, c);
  if (g.liberado === m && g.ate > Date.now()) { gravar(raiz, {}); return; }
  tentar(() => gravar(raiz, { ...g, ultimo: m }));
  if (existsSync(join(raiz, DIARIO))) tentar(() => anotar(raiz, { skill: 'registrar-aprendizado', tipo: 'travou', oQue: `Comando sem volta: ${motivo.replace(/apaga \S+, que/, 'apaga algo que')}`, feito: 'Barrado', quem: 'trava' }));
  console.error(`Barrado pela trava da Forja: ${motivo}.\nProcure um jeito que tenha volta: commit, git stash, backup, ou apagar só o que precisa. Não contorne com outro comando.\n` +
    'Se for mesmo necessário: diga ao usuário, em linguagem simples, o que será perdido, peça para ele responder "libera apagar" e espere. A liberação vale só para este comando, igual, uma vez.');
  process.exit(2);
}

// ---------- ligar e desligar ----------

export function ligar(raiz, tirar = false) {
  const arq = join(raiz, '.claude/settings.json');
  const [claude, agents] = ['.claude', '.agents'].map((p) => existsSync(join(raiz, p, SCRIPT)));
  if (!tirar && !claude && !agents) throw new Error('A skill registrar-aprendizado não está neste projeto. Rode "npx github:MathSMB/forja init --blocos rotina".');
  const noGemini = ligarNoAntigravity(raiz, 'trava', tirar);
  if (!tirar && !claude) return noGemini;
  let cfg = {};
  if (existsSync(arq)) try { cfg = JSON.parse(readFileSync(arq, 'utf8')); } catch { throw new Error('.claude/settings.json não é um JSON válido. Corrija e rode de novo.'); }
  const antes = JSON.stringify(cfg);
  for (const [ev, matcher] of [['PreToolUse', 'Bash|PowerShell|Read|Grep'], ['UserPromptSubmit'], ['PostToolUse', 'AskUserQuestion']]) {
    const l = (cfg.hooks ??= {})[ev] ?? [];
    if (tirar) { const fica = l.filter((x) => !JSON.stringify(x).includes('scripts/trava.mjs')); if (fica.length) cfg.hooks[ev] = fica; else delete cfg.hooks[ev]; }
    else if (!JSON.stringify(l).includes('scripts/trava.mjs')) cfg.hooks[ev] = [...l, { ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: `node "$CLAUDE_PROJECT_DIR/.claude/${SCRIPT}" gancho`, timeout: 20 }] }];
  }
  if (tirar && cfg.hooks && !Object.keys(cfg.hooks).length) delete cfg.hooks;
  if (JSON.stringify(cfg) === antes) return noGemini;
  writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`);
  return true;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  const [cmd, ...resto] = process.argv.slice(2), raiz = raizDe(process.cwd());
  // Erro no gancho nunca atrapalha o trabalho.
  if (cmd === 'gancho') tentar(gancho);
  else try {
    if (cmd === 'ligar') console.log(ligar(raiz) ? 'Trava contra comando que apaga sem volta ligada. Vale a partir da próxima sessão.' : 'A trava já estava ligada.');
    else if (cmd === 'desligar') console.log(ligar(raiz, true) ? 'Trava desligada. Vale a partir da próxima sessão.' : 'A trava já estava desligada.');
    else if (cmd === 'testar' && resto.length) { const m = perigo(resto.join(' '), { raiz, dir: process.cwd() }); console.log(m ? `Barraria: ${m}.` : 'Passaria.'); }
    else throw new Error('Use: trava.mjs ligar | desligar | testar "<comando>"');
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
