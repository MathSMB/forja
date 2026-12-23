// saida-segura.mjs · confere e limpa o que a IA escreveu, antes de um script publicar.
//
// A IA leu texto de fora (issue, log, comentário) e pode ter sido enganada. Estas funções recusam
// mudança em arquivo protegido e tiram do texto o que parecer credencial, menção ou link perigoso.
//
// Instalado pela Forja (o mesmo arquivo vai no quality gate e na observabilidade).

const PROTEGIDOS = [
  /^\.(?!env\.(exemplo|example)$)/, // .github, .claude, .env, .npmrc, .gitmodules...
  /^quality\//,
  /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Dockerfile|CLAUDE\.md|AGENTS\.md|REVIEW\.md)$/i,
  /(^|\/)tests?\/(contract|authz|e2e)\//,
];

/** Motivo da recusa, ou null. `mudancas` = [{ caminho, novo, especial }]. */
export function recusarProtegidos(mudancas, extras = []) {
  for (const { caminho, novo, especial } of mudancas) {
    if (caminho.startsWith('/') || caminho.split('/').includes('..')) return `caminho fora do projeto: ${caminho}`;
    if (especial) return `link simbólico, submódulo ou mudança de permissão: ${caminho}`;
    if ([...PROTEGIDOS, ...extras].some((r) => r.test(caminho))) return `arquivo protegido: ${caminho}`;
    if (/(^|\/)regression\//.test(caminho) && !novo) return `teste de regressão existente alterado: ${caminho}`;
  }
  return null;
}

/** Apaga o que parece credencial e desarma @menção e palavra que fecha issue. */
export function limpar(texto, { fecha = null } = {}) {
  let t = String(texto ?? '')
    .replace(/sk-ant-[\w-]{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glc_[\w=+/-]{20,}|AKIA[0-9A-Z]{16}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, '[credencial removida]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[credencial removida]')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '[imagem removida: $1]') // imagem externa pode carregar dado na URL
    .replace(/<img\b[^>]*>/gi, '[imagem removida]')
    .replace(/(^|[^\w`/.])@(?=[a-z\d])/gi, '$1@\u200B')
    .replace(/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)(:?\s+)(#\d+|[\w.-]+\/[\w.-]+#\d+|https:\/\/github\.com\/\S+\/issues\/\d+)/gi, '$1$2`$3`')
    .slice(0, 60_000);
  if (fecha) t = `Fixes #${fecha}\n\n${t}`;
  return t;
}
export const linha = (t, max = 120) => limpar(t).replace(/\s+/g, ' ').trim().slice(0, max);

export function lerPatch(numstat, resumo, brutos) {
  const novos = new Set([...resumo.matchAll(/^ create mode \d+ (.+)$/gm)].map((m) => m[1]));
  const especiais = /^(new file mode (120000|160000)|old mode|new mode|deleted file mode (120000|160000)|rename |copy )/m.test(brutos);
  return numstat.split('\0').filter(Boolean).map((l) => {
    const caminho = l.split('\t').slice(2).join('\t');
    return { caminho, novo: novos.has(caminho), especial: especiais };
  });
}
