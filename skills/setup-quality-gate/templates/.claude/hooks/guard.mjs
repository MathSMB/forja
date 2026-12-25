// .claude/hooks/guard.mjs
// Hook "PreToolUse" do Claude Code: roda antes de cada ação do agente.
// Sair com código 2 bloqueia a ação; a mensagem em stderr volta para o agente.
//
// O que ele barra:
//   - editar arquivos protegidos (o gate, os testes protegidos, dependências, a pasta .claude)
//   - comandos de terminal que fazem merge, furam proteção, forçam push ou instalam pacotes
//   - comandos de terminal que escrevem em caminho protegido (>, tee, sed -i, mv, cp, rm)
//   - curl, wget e afins para domínio fora da lista (dado saindo do projeto)
//   - leitura de .env e das variáveis de ambiente (segredo)
// Ele lê o comando como texto: barra o descuido e a instrução injetada comum, não quem programa a
// fuga (um script em Node pode abrir conexão). A trava forte é a IA do CI rodar sem segredo e sem escrita.
//
// Ele vale só para o agente. Para mudar um arquivo protegido, edite você mesmo.
// Arquivo protegido: mudanças passam por revisão humana.
import { appendFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const PADRAO_PROTEGIDOS = [
  '.github/', '.claude/', 'quality/',
  'tests/contract/', 'tests/regression/', 'tests/authz/', 'tests/e2e/',
  'package.json', 'package-lock.json', 'eslint.config.js', 'stryker.config.mjs',
  'CLAUDE.md', 'REVIEW.md',
];

const COMANDOS_PROIBIDOS = [
  [/\bgh\s+pr\s+merge\b/, 'merge é feito só pelo robô de merge'],
  [/\bgh\s+api\b.*\/merge\b/, 'merge é feito só pelo robô de merge'],
  [/--admin\b/, 'furar a proteção do repositório não é permitido'],
  [/\bgit\s+push\b.*(--force|-f\b)/, 'push forçado não é permitido'],
  [/\bgit\s+push\b.*\b(main|master)\b/, 'push direto na branch principal não é permitido'],
  [/\b(npm|pnpm|yarn|bun)\s+(i|install|add)\b(\s+-\S+)*\s+[^-\s]/, 'pacote novo precisa de revisão humana'],
  [/\bgh\s+label\s+delete\b/, 'labels do gate não podem ser removidas'],
  [/\bgh\s+pr\s+edit\b.*--remove-label\s+\S*(precisa-humano|risco-alto)/, 'essas labels só o humano remove'],
];
const ESCRITA = /(>|\btee\b|\bsed\s+-i\b|\bmv\b|\bcp\b|\brm\b|\btruncate\b)/;

// Pastas onde o agente pode CRIAR arquivo novo, mas não alterar nem apagar os que já existem.
// É assim que todo bug corrigido ganha um teste de regressão sem o agente mexer nos antigos.
const PADRAO_APENAS_ADICAO = ['tests/regression/'];

// Normaliza caminhos do Windows e do Git Bash para comparar: c:\x\y e /c/x/y viram c:/x/y
const normalizar = (p) =>
  p.replaceAll('\\', '/').replace(/^\/([a-zA-Z])\//, '$1:/').toLowerCase();

// Ajustes do projeto em quality/guard.config.json:
//   { "protegidosExtras": ["apps/web/e2e/"], "apenasAdicao": ["packages/core/test/regression/"],
//     "dominiosPermitidos": ["api.minhaempresa.com"] }
const raizProjeto = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const arquivoConfig = join(raizProjeto, 'quality', 'guard.config.json');
const config = existsSync(arquivoConfig) ? JSON.parse(readFileSync(arquivoConfig, 'utf8')) : {};
const APENAS_ADICAO = [...PADRAO_APENAS_ADICAO, ...(config.apenasAdicao ?? [])];
const PROTEGIDOS = [...PADRAO_PROTEGIDOS, ...(config.protegidosExtras ?? []), ...APENAS_ADICAO];

function relativoAoProjeto(caminho) {
  const raiz = normalizar(raizProjeto).replace(/\/?$/, '/');
  const alvo = normalizar(caminho);
  return alvo.startsWith(raiz) ? alvo.slice(raiz.length) : alvo;
}

const ehProtegido = (relativo) =>
  PROTEGIDOS.some((p) => {
    const item = p.toLowerCase();
    return item.endsWith('/') ? relativo.startsWith(item) : relativo === item;
  });

// Rede: só estes domínios (e os subdomínios de quem está em dominiosPermitidos).
const DOMINIOS = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0', ...(config.dominiosPermitidos ?? [])].map((d) => d.toLowerCase());
// Começo de comando: início, depois de ; & | ( ` ou quebra, dentro de sh -c "...", com env/sudo/xargs na frente.
const INICIO = String.raw`(?:^|[;&|(\`\n]|\b(?:ba|z)?sh\s+-\w*c\s+["'])\s*(?:\w+=\S*\s+)*(?:(?:sudo|env|xargs|time|nohup|exec|command)\s+(?:-\S+\s+)*(?:\w+=\S*\s+)*)*(?:\S*\/)?`;
const REDE = new RegExp(`${INICIO}(curl|wget)(?=\\s|$)`, 'gi');
const REDE_CRUA = new RegExp(`${INICIO}(nc|ncat|netcat|telnet|ftp|sftp|scp|socat)\\s`, 'i');
const DESPEJA_AMBIENTE = new RegExp(`${INICIO}(printenv\\b|env\\s*(?:$|[|>;&\\n]))`, 'i');

// Separa os argumentos do comando, respeitando aspas, até o ; | & ou quebra de linha.
function argumentosDe(texto) {
  const args = [];
  let atual = null, aspas = null;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) { if (c === aspas) aspas = null; else atual += c; continue; }
    if (c === '"' || c === "'") { aspas = c; atual ??= ''; continue; }
    if (c === '\\' && texto[i + 1] === '\n') { i++; continue; }
    if (/[;|&\n)]/.test(c)) break;
    if (/\s/.test(c)) { if (atual !== null) args.push(atual); atual = null; continue; }
    atual = (atual ?? '') + c;
  }
  if (atual !== null) args.push(atual);
  return args;
}
// Opções cujo valor vem no argumento seguinte e não é endereço.
const COM_VALOR = /^(-[a-zA-Z]*[oOHdFXuAbcwmTDeEYyzCQ]|--(output|output-document|header|data|data-raw|data-binary|data-urlencode|form|form-string|json|request|method|user|user-agent|cookie|cookie-jar|write-out|max-time|connect-timeout|retry|retry-delay|upload-file|post-data|post-file|body-data|timeout|tries|directory-prefix|cacert|cert|key))$/;
const DESVIA = /^(-x|-K|-i|--proxy|--preproxy|--socks.*|--config|--resolve|--connect-to|--input-file|--doh-url)(=|$)/;

function saidaDeRede(comando) {
  if (REDE_CRUA.test(comando)) return 'conexão direta para fora do projeto';
  for (const m of comando.matchAll(REDE)) {
    const programa = m[1].toLowerCase();
    const args = argumentosDe(comando.slice(m.index + m[0].length));
    const enderecos = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (DESVIA.test(a) && !(programa === 'curl' && a === '-i')) return `${programa} com ${a} (desvia o endereço)`;
      if (a.startsWith('--url')) { enderecos.push(a.includes('=') ? a.split('=').slice(1).join('=') : args[++i] ?? ''); continue; }
      if (/^\d*[<>]/.test(a)) { if (/^\d*[<>]+$/.test(a)) i++; continue; }
      if (programa === 'wget' ? /^(-[OPUoTt]|--\w[\w-]*)$/.test(a) && COM_VALOR.test(a) : COM_VALOR.test(a)) { i++; continue; }
      if (!a.startsWith('-')) enderecos.push(a);
    }
    if (!enderecos.length && args.every((a) => /^(--version|-V|--help|-h)$/.test(a)) && args.length) continue;
    if (!enderecos.length) return `${programa} sem endereço escrito no comando (escreva a URL inteira)`;
    for (const e of enderecos) {
      const host = e.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].split('@').pop().replace(/:\d+$/, '').toLowerCase();
      if (/[$`\\{}*]/.test(host) || !DOMINIOS.some((d) => host === d || host.endsWith(`.${d}`)))
        return `${programa} para ${host || e}, que não está em dominiosPermitidos (quality/guard.config.json)`;
    }
  }
  return null;
}

const EXEMPLO = '(?:exemplo|example|sample|template)';
const ehEnv = (caminho) => new RegExp(`(^|/)\\.env(\\.(?!${EXEMPLO}$)[\\w.-]+)?$`, 'i').test(normalizar(caminho)) ||
  /^\/proc\/[^/]+\/environ$/.test(caminho);

function leSegredo(comando) {
  if (/\/proc\/\S*environ\b/.test(comando) || DESPEJA_AMBIENTE.test(comando)) return true;
  return comando.split(/[;&|\n]+/).some((parte) => {
    const resto = parte
      .replace(/--env-file[= ]\S+/g, '') // docker compose lê o arquivo, o agente não
      .replace(new RegExp(`\\bcp\\s+(-\\S+\\s+)*\\S*\\.env\\.${EXEMPLO}\\s+\\S+`, 'g'), ''); // criar o .env a partir do exemplo
    if (/^\s*(git\s+(check-ignore|ls-files|status|rm\s+--cached)|ls|echo|printf|test|\[|touch)\b/.test(resto) && !/<\s*\S*\.env/.test(resto)) return false;
    return resto.split(/[\s"'=<>()`]+/).some((p) => p && ehEnv(p));
  });
}

// Se o projeto tem o diário da Forja, a trava anota o que barrou. Só o motivo: comando pode ter dado sensível.
function anotarNoDiario(motivo) {
  try {
    const diario = join(raizProjeto, 'docs/forja/diario.md');
    if (!existsSync(diario)) return;
    const texto = motivo.replace(/ \(comando:[\s\S]*$/, '').replace(/\s+/g, ' ').replaceAll('|', '/');
    appendFileSync(diario, `| ${new Date().toISOString().slice(0, 10)} | - | setup-quality-gate | travou | ${texto} | Barrado | guard |\n`);
  } catch { /* anotar nunca pode impedir o bloqueio */ }
}

function bloquear(motivo) {
  anotarNoDiario(motivo);
  console.error(
    `Bloqueado pelo quality gate: ${motivo}. ` +
      'Não tente contornar. Explique no PR o que precisa mudar e aplique a label precisa-humano.',
  );
  process.exit(2);
}

let entrada;
try {
  entrada = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0); // sem entrada válida, não há o que checar
}
const { tool_name: ferramenta, tool_input: dados = {} } = entrada;

if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(ferramenta)) {
  const caminho = dados.file_path ?? dados.notebook_path ?? '';
  const relativo = relativoAoProjeto(caminho);
  const arquivoNovo = ferramenta === 'Write' && caminho && !existsSync(caminho);
  const podeCriar = arquivoNovo && APENAS_ADICAO.some((p) => relativo.startsWith(p));
  if (!podeCriar && ehProtegido(relativo)) bloquear(`${relativo} é um arquivo protegido`);
}

if (ferramenta === 'Read' || ferramenta === 'Grep') {
  const alvos = [dados.file_path, dados.path, dados.glob].filter(Boolean);
  if (alvos.some(ehEnv)) bloquear('arquivo com segredo não pode ser lido (use o .env.exemplo)');
}

if (ferramenta === 'Bash') {
  const comando = dados.command ?? '';
  const rede = saidaDeRede(comando);
  if (rede) bloquear(rede);
  if (leSegredo(comando)) bloquear('leitura de .env ou das variáveis de ambiente (use o .env.exemplo)');
  for (const [regra, motivo] of COMANDOS_PROIBIDOS) {
    if (regra.test(comando)) bloquear(`${motivo} (comando: ${comando})`);
  }
  const textoComando = normalizar(comando);
  const tocaProtegido = PROTEGIDOS.some((p) => textoComando.includes(p.toLowerCase()));
  if (ESCRITA.test(comando) && tocaProtegido) bloquear(`escrita em caminho protegido (comando: ${comando})`);
}

process.exit(0);
