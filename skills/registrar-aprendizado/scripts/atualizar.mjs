#!/usr/bin/env node
// Avisa quando a cópia da Forja neste projeto ficou velha, e troca pela versão atual se o usuário quiser.
//   ligar       liga o aviso ao abrir uma sessão do Claude Code
//   verificar   consulta agora, sem esperar os 30 dias
//   aplicar     troca todas as skills instaladas pela versão atual
//   adiar       volta a perguntar daqui a 30 dias
//   gancho      chamado pelo Claude Code quando a sessão abre
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSAO = 'docs/forja/versao.json';
const DIAS = 30, DIA = 86_400_000;
// FORJA_REPO serve para quem usa um fork ou um clone local.
const REPO = process.env.FORJA_REPO ?? 'https://github.com/MathSMB/forja';
const EU = fileURLToPath(import.meta.url);
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const rodar = (cmd, args, cwd, timeout = 8000) => execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
const raizDe = (dir) => tentar(() => rodar('git', ['rev-parse', '--show-toplevel'], dir), resolve(dir));
const ler = (raiz) => tentar(() => JSON.parse(readFileSync(join(raiz, VERSAO), 'utf8')), null);
const gravar = (raiz, v) => { mkdirSync(dirname(join(raiz, VERSAO)), { recursive: true }); writeFileSync(join(raiz, VERSAO), `${JSON.stringify(v, null, 2)}\n`); };
const hoje = () => new Date().toISOString().slice(0, 10);
const daquiA = (dias) => new Date(Date.now() + dias * DIA).toISOString().slice(0, 10);

export const versaoAtual = () => tentar(() => rodar('git', ['ls-remote', REPO, 'HEAD'], process.cwd()).match(/^[0-9a-f]{40}/)[0], null);

/** Chamado pelo forja init: guarda o que foi instalado, somando ao que já havia. */
export function registrarVersao(raiz, { commit, blocos, ias }) {
  const v = ler(raiz) ?? { blocos: [], ias: [] };
  gravar(raiz, { commit: commit ?? versaoAtual(), instaladaEm: hoje(), blocos: [...new Set([...v.blocos, ...blocos])].sort((a, b) => a - b), ias: [...new Set([...v.ias, ...ias])] });
}

function turnoAberto(raiz) {
  const pasta = join(raiz, 'docs/forja/tempo');
  return tentar(() => readdirSync(pasta).filter((f) => f.endsWith('.json')).some((f) => JSON.parse(readFileSync(join(pasta, f), 'utf8')).estado === 'aberto'), false);
}

const comando = (raiz) => { const c = ['.claude', '.agents'].map((p) => `${p}/skills/registrar-aprendizado/scripts/atualizar.mjs`).find((x) => existsSync(join(raiz, x))); return `node ${c ?? `"${EU}"`}`; };

function gancho() {
  const e = JSON.parse(readFileSync(0, 'utf8'));
  // Só sessão nova: não interrompe quem voltou ou teve o contexto resumido.
  if (e.source && e.source !== 'startup') return;
  const raiz = raizDe(process.env.CLAUDE_PROJECT_DIR ?? e.cwd ?? process.cwd()), v = ler(raiz);
  if (!v || hoje() < (v.perguntarEm ?? new Date(Date.parse(v.instaladaEm) + DIAS * DIA).toISOString().slice(0, 10)) || turnoAberto(raiz)) return;
  // Depois do prazo, consulta no máximo uma vez por dia neste clone. A marca fica no .git, fora dos commits.
  const marca = resolve(raiz, tentar(() => rodar('git', ['rev-parse', '--git-path', 'forja-verificado'], raiz), '.git/forja-verificado'));
  if (tentar(() => readFileSync(marca, 'utf8')) === hoje()) return;
  const atual = versaoAtual();
  if (!atual) return;
  tentar(() => writeFileSync(marca, hoje()));
  if (atual === v.commit) return;
  const c = comando(raiz);
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext:
    `A Forja instalada neste projeto é de ${v.instaladaEm} e saiu versão nova. Na sua primeira resposta, atenda o pedido do usuário e pergunte em uma linha: "Saiu uma versão nova da Forja. Quer atualizar este projeto?" Não atualize sem o sim dele.\n` +
    `- Sim: siga a seção "Atualizar a Forja" da skill registrar-aprendizado (${c} aplicar).\n- Não: ${c} adiar, que volta a perguntar em ${DIAS} dias.` } }));
}

export function aplicar(raiz) {
  const v = ler(raiz);
  if (!v?.blocos?.length) throw new Error('Não sei o que está instalado aqui. Rode uma vez: npx github:MathSMB/forja init --blocos <blocos> --forcar');
  const lista = v.blocos.join(','), ias = v.ias.join(',') || 'claude,agents';
  if (existsSync(join(raiz, 'quality/gate.config.json')) && !process.stdin.isTTY)
    throw new Error(`Este projeto tem o quality gate, que protege as skills. Quem roda é o usuário, no terminal: npx github:MathSMB/forja init --blocos ${lista} --ia ${ias} --forcar`);
  const atual = versaoAtual();
  if (!atual) throw new Error('Não consegui consultar a Forja agora. Nada mudou.');
  if (atual === v.commit) return { nada: true };
  // Troca tudo: o que não está em commit se perderia sem volta.
  const soltos = tentar(() => rodar('git', ['status', '--porcelain', '--', '.claude', '.agents', 'CLAUDE.md', 'AGENTS.md'], raiz));
  if (soltos) throw new Error(`Há mudança sem commit nas skills ou nas regras. Faça commit antes, para dar para voltar:\n${soltos}`);
  const init = ['init', '--blocos', lista, '--ia', ias, '--forcar'];
  // Clone, e não npx: o npx pode reaproveitar cópia antiga, e falha quando preso a um commit.
  const pasta = mkdtempSync(join(tmpdir(), 'forja-'));
  let r;
  try {
    try { rodar('git', ['clone', '-q', '--depth', '1', REPO, pasta], raiz, 3 * 60_000); } catch { throw new Error('Não consegui baixar a Forja agora. Nada mudou.'); }
    r = spawnSync(process.execPath, [join(pasta, 'bin/forja.mjs'), ...init], { cwd: raiz, encoding: 'utf8' });
  } finally { rmSync(pasta, { recursive: true, force: true }); }
  if (r.status !== 0) throw new Error(`A atualização falhou. Para voltar: git checkout -- .claude .agents\n${`${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-8).join('\n')}`);
  const de = (qual) => [...new Set([...r.stdout.matchAll(new RegExp(`^\\s+([\\w-]+): ${qual} \\(`, 'gm'))].map((m) => m[1]))];
  return { trocadas: de('trocada'), novas: de('instalada') };
}

export function ligar(raiz) {
  const arq = join(raiz, '.claude/settings.json');
  if (!existsSync(join(raiz, '.claude/skills/registrar-aprendizado/scripts/atualizar.mjs'))) throw new Error('A skill registrar-aprendizado não está em .claude/skills deste projeto.');
  const cfg = existsSync(arq) ? JSON.parse(readFileSync(arq, 'utf8')) : {};
  const l = ((cfg.hooks ??= {}).SessionStart ??= []);
  if (JSON.stringify(l).includes('atualizar.mjs')) return false;
  l.push({ hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/skills/registrar-aprendizado/scripts/atualizar.mjs" gancho', timeout: 15 }] });
  writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`);
  return true;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  const cmd = process.argv[2], raiz = raizDe(process.cwd());
  if (cmd === 'gancho') tentar(gancho);
  else try {
    const v = ler(raiz);
    if (cmd === 'ligar') console.log(ligar(raiz) ? 'Aviso de versão nova ligado: pergunta depois de 30 dias.' : 'O aviso de versão nova já estava ligado.');
    else if (cmd === 'verificar') { const a = versaoAtual(); console.log(!v ? 'Este projeto não tem o registro da versão. Rode o forja init uma vez.' : !a ? 'Não consegui consultar a Forja agora.' : a === v.commit ? 'A Forja deste projeto está na versão atual.' : `Há versão nova. A deste projeto é de ${v.instaladaEm}.`); }
    else if (cmd === 'adiar') { if (!v) throw new Error('Este projeto não tem o registro da versão.'); gravar(raiz, { ...v, perguntarEm: daquiA(DIAS) }); console.log(`Combinado: volto a perguntar em ${daquiA(DIAS)}.`); }
    else if (cmd === 'aplicar') { const r = aplicar(raiz); console.log(r.nada ? 'A Forja deste projeto já está na versão atual.' : `Atualizada. Trocadas: ${r.trocadas.join(', ') || 'nenhuma'}. Novas: ${r.novas.join(', ') || 'nenhuma'}.\nConfira o git diff, faça commit e abra uma sessão nova para valer.`); }
    else throw new Error('Use: atualizar.mjs ligar | verificar | aplicar | adiar');
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
