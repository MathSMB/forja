// quality/contrato.mjs
// O contrato da spec foi cumprido? A IA do job avaliador só lê e dá o parecer; quem decide é este script.
//
//   node quality/contrato.mjs montar <pasta da spec>   escreve .quality-contrato/contrato.json (C1, C2...)
//   node quality/contrato.mjs julgar <pasta da spec>   lê .quality-contrato/parecer.json, escreve
//                                                      reports/contrato.md e sai com 1 se faltar algo
//
// Passa só se todo cenário tem parecer "cumprido", com o código e o teste apontados em arquivos que existem.
// Cenário sem parecer conta como faltando: a IA não consegue aprovar por omissão.
//
// Instalado pela skill setup-quality-gate. Arquivo protegido: mudanças passam por revisão humana.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cenarios } from './spec.mjs';

const PASTA = '.quality-contrato';
const ICONE = { cumprido: '✅ cumprido', faltando: '❌ faltando', contrariado: '❌ contrariado', 'sem teste': '❌ sem teste' };

export const montar = (pasta) => cenarios(pasta).map((c, i) => ({ id: `C${i + 1}`, ...c }));

function arquivoExiste(ref) {
  const caminho = String(ref ?? '').trim().replace(/^`|`$/g, '').replace(/(:\d+(-\d+)?)+$/, '');
  if (!caminho || isAbsolute(caminho) || caminho.split(/[\\/]/).includes('..')) return false;
  return existsSync(caminho) && statSync(caminho).isFile();
}

// O texto da IA pode repetir algo do PR: sem menção, link, imagem, HTML ou quebra da tabela.
const limpo = (t, max = 300) => String(t ?? '').slice(0, max).replace(/\s+/g, ' ')
  .replace(/https?:\/\/\S+/g, '(link)').replace(/[|<>`[\]!]/g, ' ').replace(/@/g, '@\u200B').trim();

export function julgar(contrato, parecer) {
  const dados = Array.isArray(parecer?.cenarios) ? parecer.cenarios : [];
  return contrato.map((c) => {
    const iguais = dados.filter((x) => x?.id === c.id);
    // Dois pareceres para o mesmo cenário: vale o pior.
    const p = iguais.find((x) => x.situacao !== 'cumprido') ?? iguais[0];
    let situacao = ['cumprido', 'contrariado'].includes(p?.situacao) ? p.situacao : 'faltando';
    let nota = p ? limpo(p.nota) : 'o avaliador não deu parecer sobre este cenário';
    if (situacao === 'cumprido' && !arquivoExiste(p.codigo)) { situacao = 'faltando'; nota = `código apontado não existe. ${nota}`; }
    else if (situacao === 'cumprido' && !arquivoExiste(p.teste)) { situacao = 'sem teste'; nota = `nenhum teste prova este cenário. ${nota}`; }
    return { ...c, situacao, nota, codigo: limpo(p?.codigo, 200), teste: limpo(p?.teste, 200) };
  });
}

export function relatorio(itens, pasta) {
  const ok = itens.filter((i) => i.situacao === 'cumprido').length;
  return [
    `### Contrato: ${ok === itens.length ? '✅' : '❌'} ${ok} de ${itens.length} cenários cumpridos`, `Spec: \`${pasta}\``, '',
    '| Cenário | Parecer | Código | Teste | Nota |', '| --- | --- | --- | --- | --- |',
    ...itens.map((i) => `| **${i.id}** ${limpo(i.cenario)} | ${ICONE[i.situacao]} | ${i.codigo || '—'} | ${i.teste || '—'} | ${i.nota || ''} |`), '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [acao, pasta] = process.argv.slice(2);
  const contrato = pasta ? montar(pasta) : [];
  if (acao === 'montar') {
    mkdirSync(PASTA, { recursive: true });
    writeFileSync(`${PASTA}/contrato.json`, JSON.stringify(contrato, null, 2));
    console.log(`${contrato.length} cenário(s) para avaliar.`);
  } else if (acao === 'julgar') {
    let parecer = null;
    try { parecer = JSON.parse(readFileSync(`${PASTA}/parecer.json`, 'utf8')); } catch { console.error('::error::O avaliador não deixou um parecer legível.'); }
    const itens = julgar(contrato, parecer);
    mkdirSync('reports', { recursive: true });
    writeFileSync('reports/contrato.md', relatorio(itens, pasta));
    const ruins = itens.filter((i) => i.situacao !== 'cumprido');
    if (ruins.length) console.error(`::error::Contrato: ${ruins.map((i) => `${i.id} ${i.situacao}`).join(', ')}. Veja a tabela no comentário do PR.`);
    process.exitCode = ruins.length ? 1 : 0;
  } else { console.error('uso: contrato.mjs montar|julgar <pasta da spec>'); process.exitCode = 2; }
}
