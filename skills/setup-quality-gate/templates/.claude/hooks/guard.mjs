// .claude/hooks/guard.mjs
// Hook "PreToolUse" do Claude Code: roda antes de cada ação do agente.
// Sair com código 2 bloqueia a ação; a mensagem em stderr volta para o agente.
//
// O que ele barra:
//   - editar arquivos protegidos (o gate, os testes protegidos, dependências, a pasta .claude)
//   - comandos de terminal que fazem merge, furam proteção, forçam push ou instalam pacotes
//   - comandos de terminal que escrevem em caminho protegido (>, tee, sed -i, mv, cp, rm)
//
// Ele vale só para o agente. Para mudar um arquivo protegido, edite você mesmo.
// Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync, existsSync } from 'node:fs';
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
//   { "protegidosExtras": ["apps/web/e2e/"], "apenasAdicao": ["packages/core/test/regression/"] }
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

function bloquear(motivo) {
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

if (ferramenta === 'Bash') {
  const comando = dados.command ?? '';
  for (const [regra, motivo] of COMANDOS_PROIBIDOS) {
    if (regra.test(comando)) bloquear(`${motivo} (comando: ${comando})`);
  }
  const textoComando = normalizar(comando);
  const tocaProtegido = PROTEGIDOS.some((p) => textoComando.includes(p.toLowerCase()));
  if (ESCRITA.test(comando) && tocaProtegido) bloquear(`escrita em caminho protegido (comando: ${comando})`);
}

process.exit(0);
