#!/usr/bin/env node
// Leva as travas da Forja ao Antigravity (Gemini): traduz o gancho dele para o formato que os scripts já entendem.
//   antigravity.mjs <trava|trilho>     chamado pelo Antigravity, conforme .agents/hooks.json
// Formato conferido em https://antigravity.google/docs/hooks em 30/12/2026.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EU = fileURLToPath(import.meta.url), SCRIPT = 'skills/registrar-aprendizado/scripts/antigravity.mjs';
const MODULOS = { trava: 'registrar-aprendizado/scripts/trava.mjs', trilho: 'forja/scripts/trilho.mjs' };
const tentar = (f, senao) => { try { return f(); } catch { return senao; } };

// ---------- traduzir ----------

/** Ferramenta do Antigravity no nome e nos campos do Claude Code. Os nomes antigos ficam para quem não atualizou. */
export function traduzir({ name = '', args: a = {} } = {}) {
  const arq = a.Path ?? a.TargetFile ?? a.AbsolutePath;
  if (name === 'run_command') return { tool_name: 'Bash', tool_input: { command: String(a.CommandLine ?? '') } };
  if (['write_file', 'write_to_file'].includes(name)) return { tool_name: 'Write', tool_input: { file_path: arq, content: a.Content ?? a.CodeContent ?? '' } };
  if (['edit_file', 'replace_file_content', 'multi_replace_file_content'].includes(name)) return { tool_name: 'Edit', tool_input: { file_path: arq, new_string: a.Replacement ?? a.ReplacementContent ?? JSON.stringify(a.ReplacementChunks ?? '') } };
  if (['read_file', 'view_file'].includes(name)) return { tool_name: 'Read', tool_input: { file_path: arq } };
  return null;
}

/** Quantas mensagens do usuário há no registro da conversa. null: não deu para saber. */
function contarFalas(arquivo) {
  return tentar(() => {
    const n = readFileSync(arquivo.replace(/^~/, process.env.HOME ?? process.env.USERPROFILE ?? '~'), 'utf8').split('\n').filter((l) => {
      const m = tentar(() => JSON.parse(l), null);
      return m && /^user([_-]?(input|message|explicit))?$/i.test(String(m.type ?? m.role ?? m.source ?? ''));
    }).length;
    return n || null;
  }, null);
}

/** A mensagem do usuário vem em toda chamada ao modelo: só conta quando é nova. */
export function falaNova(e, antes) {
  const fala = String(e.lastUserInput ?? '').trim();
  if (!fala || (e.rootConversationId && e.rootConversationId !== e.conversationId)) return null; // em subagente, quem fala é outra IA
  const n = contarFalas(e.transcriptPath ?? ''), marca = createHash('sha256').update(fala).digest('hex');
  const mesma = antes.conversa === e.conversationId && antes.marca === marca;
  // "sim" duas vezes seguidas são duas respostas; a mesma mensagem relida no meio do trabalho não é.
  const nova = !mesma || (n !== null && antes.falas != null ? n > antes.falas : Boolean(antes.parou));
  return { fala: nova ? fala : null, estado: { conversa: e.conversationId, marca, falas: n, parou: false } };
}

function principal(modulo) {
  const e = JSON.parse(readFileSync(0, 'utf8')), ev = e.hookEventName;
  const raiz = resolve(dirname(EU), '../../../..'), script = join(raiz, '.agents/skills', MODULOS[modulo]);
  const cwd = e.toolCall?.args?.Cwd || e.cwd || e.workspacePaths?.[0] || raiz;
  const git = spawnSync('git', ['rev-parse', '--git-path', `forja-antigravity-${modulo}.json`], { cwd: raiz, encoding: 'utf8' });
  const memoria = git.status === 0 ? resolve(raiz, git.stdout.trim()) : join(tmpdir(), `forja-antigravity-${modulo}-${createHash('sha1').update(raiz).digest('hex').slice(0, 12)}.json`);
  const antes = tentar(() => JSON.parse(readFileSync(memoria, 'utf8')), {});
  const chamar = (dados) => {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: raiz, FORJA_GANCHO: 'antigravity' };
    delete env.CLAUDECODE;
    return spawnSync(process.execPath, [script, 'gancho'], { cwd: raiz, env, encoding: 'utf8', input: JSON.stringify({ cwd, ...dados }) });
  };
  const injetar = (r) => { const t = tentar(() => JSON.parse(r.stdout).hookSpecificOutput.additionalContext, ''); return t ? { injectSteps: [{ systemMessage: { systemMessage: t } }] } : {}; };

  if (ev === 'Stop') { if (e.fullyIdle !== false) writeFileSync(memoria, JSON.stringify({ ...antes, parou: true })); return { decision: '' }; }
  if (ev === 'SessionStart') return injetar(chamar({ hook_event_name: 'SessionStart' }));
  if (ev === 'PreInvocation') {
    const f = falaNova(e, antes);
    if (!f) return {};
    writeFileSync(memoria, JSON.stringify(f.estado));
    return f.fala ? injetar(chamar({ hook_event_name: 'UserPromptSubmit', prompt: f.fala })) : {};
  }
  if (ev === 'PreToolUse') {
    const t = traduzir(e.toolCall);
    if (!t) return { decision: 'allow' };
    const r = chamar({ hook_event_name: 'PreToolUse', ...t });
    // Aqui quem barra é o JSON, com saída 0: qualquer outro código deixaria passar.
    return r.status === 2 ? { decision: 'deny', reason: r.stderr.trim() } : { decision: 'allow' };
  }
  return {};
}

// ---------- ligar ----------

/** Põe ou tira um módulo em .agents/hooks.json, sem mexer nos ganchos do usuário. */
export function ligarNoAntigravity(raiz, modulo, tirar = false) {
  const arq = join(raiz, '.agents/hooks.json'), nome = `forja-${modulo}`;
  if (!tirar && !['skills/' + MODULOS[modulo], SCRIPT].every((f) => existsSync(join(raiz, '.agents', f)))) return false;
  let cfg = {};
  if (existsSync(arq)) try { cfg = JSON.parse(readFileSync(arq, 'utf8')); } catch { throw new Error('.agents/hooks.json não é um JSON válido. Corrija e rode de novo.'); }
  const antes = JSON.stringify(cfg);
  if (tirar) delete cfg[nome];
  else {
    // O caminho é relativo à pasta .agents, onde fica o hooks.json.
    const h = { type: 'command', command: `node ./${SCRIPT} ${modulo}`, timeout: 20 };
    const ligado = cfg[nome]?.enabled; // se o usuário desligou, continua desligado
    cfg[nome] = { ...(ligado === undefined ? {} : { enabled: ligado }), ...(modulo === 'trilho' ? { SessionStart: [h] } : {}), PreInvocation: [h], PreToolUse: [{ matcher: '*', hooks: [h] }], Stop: [h] };
  }
  if (JSON.stringify(cfg) === antes) return false;
  writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`);
  return true;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  // Erro no gancho nunca atrapalha o trabalho, e a saída é sempre um JSON só.
  const saida = Object.hasOwn(MODULOS, process.argv[2] ?? '') ? tentar(() => principal(process.argv[2]), {}) : {};
  process.stdout.write(JSON.stringify(saida));
}
