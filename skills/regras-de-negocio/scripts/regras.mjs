#!/usr/bin/env node
// Registro de regras de negócio do projeto: cria, liga a instrução permanente e confere. Sem dependências.
//   criar                      cria docs/regras-de-negocio.md, ou mostra o documento que já existe
//   ligar                      põe a instrução no CLAUDE.md / AGENTS.md e o gancho do Claude Code
//   conferir [--base main]     avisa código repetido, código que não existe e spec sem regra citada
//   pendentes [--desde <rev>] [--json]   regras criadas pela IA que o usuário ainda não confirmou
//   gancho                     chamado pelo Claude Code; só age quando um PR é aberto
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const EU = fileURLToPath(import.meta.url), PASTA = 'skills/regras-de-negocio/scripts/regras.mjs';
export const PADRAO = 'docs/regras-de-negocio.md';
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const git = (dir, ...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trimEnd();
const raizDe = (dir) => tentar(() => git(dir, 'rev-parse', '--show-toplevel'), resolve(dir));
const comando = (raiz) => `node ${['.claude', '.agents'].map((p) => `${p}/${PASTA}`).find((c) => existsSync(join(raiz, c))) ?? `"${EU}"`}`;

// ---------- o documento ----------

/** O do modelo, ou um parecido que o projeto já tinha. */
export function acharDocumento(raiz) {
  if (existsSync(join(raiz, PADRAO))) return PADRAO;
  const arqs = tentar(() => git(raiz, 'ls-files', '--cached', '--others', '--exclude-standard', '--', '*.md')).split('\n');
  return arqs.find((f) => f && !/(^|\/)(node_modules|\.claude|\.agents|openspec)\//.test(f) && existsSync(join(raiz, f))
    && /(^|\/)(regras?[-_ ]?(de[-_ ]?)?neg[oó]cios?|business[-_ ]?rules)\.md$/i.test(f)) ?? null;
}

const colunas = (l) => l.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replaceAll('\\|', '|').replace(/[*`]/g, '').trim());
const CODIGO = /^[A-Z][A-Z0-9]{1,7}-\d{2,}$/;

/** Só as tabelas que definem regra: têm as colunas Código, Regra e Origem. As outras apenas citam. */
export function lerRegras(texto) {
  const regras = [];
  let cab = null, bloco = false;
  for (const l of texto.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(l)) bloco = !bloco;
    if (bloco || !/^\s*\|/.test(l)) { cab = null; continue; }
    const c = colunas(l);
    if (!cab) { cab = { cod: c.findIndex((x) => /^c[oó]digo$/i.test(x)), regra: c.findIndex((x) => /^regra/i.test(x)), origem: c.findIndex((x) => /^origem/i.test(x)) }; continue; }
    if (cab.cod < 0 || cab.regra < 0 || cab.origem < 0 || !CODIGO.test(c[cab.cod] ?? '')) continue;
    regras.push({ codigo: c[cab.cod], regra: c[cab.regra] ?? '', origem: c[cab.origem] ?? '' });
  }
  return regras;
}
const daIa = (r) => /^ia\b/i.test(r.origem) && !/\bconfirmad[ao]\b/i.test(r.origem);

function acharBase(raiz, pedida) {
  const atual = tentar(() => git(raiz, 'branch', '--show-current')), padrao = tentar(() => git(raiz, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'));
  const nome = (pedida ? [`origin/${pedida}`, pedida] : [padrao, 'origin/main', 'origin/master', 'main', 'master'])
    .find((n) => n && n.replace(/^origin\//, '') !== atual && tentar(() => git(raiz, 'rev-parse', '--verify', '-q', `${n}^{commit}`)));
  return nome && tentar(() => git(raiz, 'merge-base', nome, 'HEAD'));
}

/** Regras da IA que esperam o usuário. Com --desde, só as que não estavam lá naquele ponto. */
export function pendentes(raiz, desde) {
  const doc = acharDocumento(raiz);
  if (!doc) return [];
  const antes = new Set(desde ? lerRegras(tentar(() => git(raiz, 'show', `${desde}:${doc}`))).filter(daIa).map((r) => r.codigo) : []);
  return lerRegras(readFileSync(join(raiz, doc), 'utf8')).filter((r) => daIa(r) && !antes.has(r.codigo));
}

// ---------- conferir ----------

/** A linha "Regras:" da proposta. null = não tem a linha. */
export function regrasCitadas(texto) {
  const l = texto.split(/\r?\n/).map((x) => x.replace(/[*_`]/g, '').trim()).find((x) => /^-?\s*regras( de neg[oó]cio)?\s*:/i.test(x));
  if (!l) return null;
  return { nenhuma: /sem regra|nenhuma/i.test(l), codigos: l.match(/\b[A-Z][A-Z0-9]{1,7}-\d{2,}\b/g) ?? [] };
}

export function conferir(raiz, pedida) {
  const doc = acharDocumento(raiz);
  if (!doc) return { doc: null, avisos: [], novas: [] };
  const texto = readFileSync(join(raiz, doc), 'utf8'), codigos = lerRegras(texto).map((r) => r.codigo), avisos = [];
  for (const c of new Set(codigos.filter((x, i) => codigos.indexOf(x) !== i))) avisos.push(`O código ${c} aparece em mais de uma regra em ${doc}. Dê um código novo a uma delas.`);
  const base = acharBase(raiz, pedida);
  const specs = base ? tentar(() => git(raiz, 'diff', '--name-only', '--no-renames', '--diff-filter=AM', base, 'HEAD', '--', 'openspec/changes')).split('\n').filter((f) => /^openspec\/changes\/(?!archive\/)[^/]+\/proposal\.md$/.test(f) && existsSync(join(raiz, f))) : [];
  for (const f of specs) {
    const r = regrasCitadas(readFileSync(join(raiz, f), 'utf8')), nome = f.split('/')[2];
    if (!r || (!r.nenhuma && !r.codigos.length)) avisos.push(`A spec ${nome} não diz que regras de negócio segue. Ponha em proposal.md: "Regras: PED-01" ou "Regras: sem regra de negócio".`);
    else for (const c of r.codigos) if (!codigos.includes(c)) avisos.push(`A spec ${nome} cita ${c}, que não existe em ${doc}.`);
  }
  return { doc, avisos, novas: base ? pendentes(raiz, base) : [] };
}

const lista = (rs) => rs.map((r) => `- ${r.codigo}: ${r.regra}`).join('\n');
function textoDa({ doc, avisos, novas }) {
  if (!doc) return 'Este projeto ainda não tem registro de regras de negócio.';
  return [avisos.length ? `Regras de negócio, a acertar:\n${avisos.map((a) => `- ${a}`).join('\n')}` : `Regras de negócio: ${doc} e as specs desta branch batem.`,
    ...(novas.length ? [`Regras que a IA criou nesta branch e o usuário ainda não confirmou:\n${lista(novas)}`] : [])].join('\n\n');
}

export function abriuPr({ tool_name: f = '', tool_input: d = {} }) {
  if (/create_pull_request$/.test(f)) return true;
  const c = f === 'Bash' ? String(d.command ?? '') : '';
  if (/\bgh\s+pr\s+create\b/.test(c)) return true;
  return /\bgh\s+api\b[\s\S]*\/pulls(?=["'\s]|$)/.test(c) && /\s(-f|-F|--field|--raw-field|--input|--method[ =]POST|-X ?POST)/.test(c) && !/(-X ?|--method[ =])(GET|PUT|PATCH|DELETE)/.test(c);
}

function gancho() {
  const e = JSON.parse(readFileSync(0, 'utf8'));
  if (!abriuPr(e)) return;
  const raiz = [e.cwd, process.env.CLAUDE_PROJECT_DIR].filter(Boolean).map(raizDe).find(acharDocumento);
  if (!raiz) return;
  const r = conferir(raiz);
  if (!r.avisos.length && !r.novas.length) return;
  const additionalContext = `${textoDa(r)}\n\n${r.avisos.length ? 'É aviso, não bloqueio: acerte nesta branch. ' : ''}` +
    (r.novas.length ? `Mostre ao usuário a lista de regras criadas pela IA e pergunte se estão certas. Confirmou: a origem passa a "usuário (data)". Corrigiu: mude a regra e, se o sistema faz diferente, anote em "Diferenças a corrigir". Nunca confirme por ele.` : '');
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } }));
}

// ---------- criar e ligar ----------

export function criar(raiz) {
  const doc = acharDocumento(raiz);
  if (doc) return { doc, novo: false };
  mkdirSync(join(raiz, dirname(PADRAO)), { recursive: true });
  writeFileSync(join(raiz, PADRAO), readFileSync(join(dirname(EU), '../references/modelo.md'), 'utf8'));
  return { doc: PADRAO, novo: true };
}

const [ABRE, FECHA] = ['<!-- forja:regras:inicio -->', '<!-- forja:regras:fim -->'];
const instrucao = (cmd, pasta) => `${ABRE}
## Regras de negócio

O registro único fica em \`${PADRAO}\` (ou no documento parecido que o projeto já tinha). Vale em toda conversa.

- **Consulte antes de decidir** como o negócio funciona. Não está lá? Pergunte, ou registre como "IA, a confirmar".
- **O usuário disse uma regra? Registre na hora**, com código, origem e situação, mesmo em conversa solta.
- **Mudou a regra no código? Muda o documento no mesmo commit.**
- Pergunta que separa: se o sistema fosse trocado por papel e caneta, a regra continuaria valendo? Banco e biblioteca não
  são regra de negócio: vão para RFC e \`docs/decisoes.md\`.
- Nunca invente regra, preço ou prazo. Sem fonte, é "não confirmada". Nada de dado pessoal nem contrato confidencial.
- O documento ainda não existe? \`${cmd} criar\`. O formato está em \`${pasta}/skills/regras-de-negocio/SKILL.md\`.
${FECHA}
`;

function gravarBloco(arquivo, texto) {
  const atual = existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '', a = atual.indexOf(ABRE), b = atual.indexOf(FECHA);
  const novo = a >= 0 && b > a ? atual.slice(0, a) + texto.trimEnd() + atual.slice(b + FECHA.length) : `${atual.trimEnd()}${atual.trim() ? '\n\n' : ''}${texto}`;
  if (novo !== atual) writeFileSync(arquivo, novo);
  return novo !== atual;
}

export function ligar(raiz) {
  const claude = existsSync(join(raiz, '.claude', PASTA)), agents = existsSync(join(raiz, '.agents', PASTA)), feitos = [];
  if (!claude && !agents) throw new Error('A skill regras-de-negocio não está neste projeto. Rode "npx github:MathSMB/forja init --blocos decisao".');
  const arq = join(raiz, '.claude/settings.json');
  let cfg = {};
  if (claude && existsSync(arq)) try { cfg = JSON.parse(readFileSync(arq, 'utf8')); } catch { throw new Error('.claude/settings.json não é um JSON válido. Corrija e rode de novo.'); }
  if (claude) {
    const l = ((cfg.hooks ??= {}).PostToolUse ??= []);
    if (!JSON.stringify(l).includes('regras.mjs')) {
      l.push({ matcher: 'Bash|mcp__.*create_pull_request', hooks: [{ type: 'command', command: `node "$CLAUDE_PROJECT_DIR/.claude/${PASTA}" gancho`, timeout: 30 }] });
      writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`); feitos.push('.claude/settings.json');
    }
    if (gravarBloco(join(raiz, 'CLAUDE.md'), instrucao(`node .claude/${PASTA}`, '.claude'))) feitos.push('CLAUDE.md');
  }
  if (agents && gravarBloco(join(raiz, 'AGENTS.md'), instrucao(`node .agents/${PASTA}`, '.agents'))) feitos.push('AGENTS.md');
  return feitos;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  // O gancho nunca atrapalha o trabalho: erro nele é silencioso.
  if (process.argv[2] === 'gancho') tentar(gancho);
  else try {
    const { values: v, positionals: [cmd] } = parseArgs({ allowPositionals: true, options: { base: { type: 'string' }, desde: { type: 'string' }, json: { type: 'boolean' } } });
    const raiz = raizDe(process.cwd());
    if (cmd === 'criar') { const r = criar(raiz); console.log(r.novo ? `Criei ${r.doc}, vazio.` : `O projeto já tem ${r.doc}: use esse, sem criar outro.`); }
    else if (cmd === 'ligar') { const f = ligar(raiz); console.log(f.length ? `Registro de regras de negócio ligado: ${f.join(', ')}.` : 'O registro de regras de negócio já estava ligado.'); }
    else if (cmd === 'conferir') console.log(textoDa(conferir(raiz, v.base)));
    else if (cmd === 'pendentes') { const p = pendentes(raiz, v.desde); console.log(v.json ? JSON.stringify(p) : p.length ? lista(p) : 'Nenhuma regra da IA esperando confirmação.'); }
    else throw new Error(`Use: regras.mjs criar | ligar | conferir [--base main] | pendentes [--desde <rev>]\nComando: ${comando(raiz)}`);
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
