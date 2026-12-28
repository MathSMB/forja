// Lê nas RFCs a tabela "Escolhas técnicas". Usado pela tempo (para recusar) e pelo diário (para avisar).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const semMarca = (x) => x.replace(/[*_`]/g, '').trim();
const colunas = (l) => l.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => semMarca(c.replaceAll('\\|', '|')));
export const semResposta = (r) => !r || /^["“”'\s?.…—–-]*$/.test(r) || /^["“']?\(?(pendente|a definir|aguardando|em aberto)\b/i.test(r);

/** O que cada RFC diz sobre as escolhas difíceis de trocar. Confere que há resposta, não que ela é verdadeira. */
export function lerRfc(nome, texto) {
  const linhas = texto.replace(/\r\n/g, '\n').split('\n');
  const status = linhas.slice(0, 40).map((l) => semMarca(l).match(/\bstatus\b[\s:|]*(.*)/i)?.[1]).find((x) => x !== undefined) ?? '';
  const situacao = /^\W*(rejeitad|substitu[ií]d|cancelad)/i.test(status) ? 'fora' : /^\W*(rascunho|em revis|proposta|draft)/i.test(status) ? 'rascunho' : 'vigor';
  let nivel = 0, codigo = false;
  const secao = [];
  for (const l of linhas) {
    if (/^\s*(```|~~~)/.test(l)) codigo = !codigo;
    const h = !codigo && l.match(/^(#{1,6})\s+(.*)/);
    if (h) { if (nivel && h[1].length <= nivel) break; if (!nivel && /^[\d.)\s]*escolhas t[eé]cnicas/i.test(semMarca(h[2]))) { nivel = h[1].length; continue; } }
    if (nivel && !codigo) secao.push(l);
  }
  const tabela = secao.filter((l) => /^\s*\|/.test(l)).map(colunas), cabeca = tabela[0] ?? [];
  const r = cabeca.findIndex((c) => /^resposta/i.test(c)), o = cabeca.findIndex((c) => /^(recomendada|escolhida|op[cç][aã]o)/i.test(c));
  const escolhas = r < 0 ? [] : tabela.slice(1).filter((c) => !c.every((x) => /^:?-*:?$/.test(x)) || c.some((x) => x && !/^:?-+:?$/.test(x)))
    .map((c) => ({ escolha: c[0], opcao: c[o] ?? '', resposta: semResposta(c[r]) ? '' : c[r], de: nome }));
  return { nome, situacao, escolhas, temSecao: escolhas.length > 0 || /nenhuma escolha dif[ií]cil de trocar/i.test(secao.join(' ')) };
}

export function lerRfcs(raiz) {
  const pasta = join(raiz, 'docs/rfc');
  return existsSync(pasta) ? readdirSync(pasta).filter((f) => /\.md$/i.test(f) && !/^(readme|_|modelo|template)/i.test(f)).sort().map((f) => lerRfc(f.replace(/\.md$/i, ''), readFileSync(join(pasta, f), 'utf8'))) : [];
}

export function problemasDasRfcs(rfcs) {
  return rfcs.filter((r) => r.situacao === 'vigor').flatMap((r) => (!r.temSecao
    ? [`docs/rfc/${r.nome}.md não tem a seção "## Escolhas técnicas" preenchida. Liste nela o que é difícil de trocar (banco, login, hospedagem...), com a resposta do usuário, ou escreva "Nenhuma escolha difícil de trocar."`]
    : r.escolhas.filter((e) => !e.resposta).map((e) => `docs/rfc/${r.nome}.md: "${e.escolha}" está sem resposta do usuário`)));
}
