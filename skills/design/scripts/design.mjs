#!/usr/bin/env node
// design.mjs · confere e publica as direções visuais da skill design. Sem IA e sem dependência.
//
//   validar  <direcoes.json>              5 direções, diferentes entre si, com contraste WCAG AA
//   html     <direcoes.json> [saida.html] página para comparar as direções no navegador
//   escolher <direcoes.json> <id>         grava design/tokens.json e docs/design-system.md
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CORES = ['fundo', 'superficie', 'texto', 'textoSuave', 'primaria', 'sobrePrimaria', 'bordaCampo', 'foco', 'erro', 'sucesso'];
// [cor da frente, fundo, mínimo]. Texto: 4,5. Botão, borda de campo e foco: 3 (WCAG 2.2 AA, 1.4.3 e 1.4.11).
export const PARES = [
  ['texto', 'fundo', 4.5], ['texto', 'superficie', 4.5], ['textoSuave', 'fundo', 4.5], ['textoSuave', 'superficie', 4.5],
  ['sobrePrimaria', 'primaria', 4.5], ['erro', 'fundo', 4.5], ['erro', 'superficie', 4.5], ['sucesso', 'fundo', 4.5], ['sucesso', 'superficie', 4.5],
  ['primaria', 'fundo', 3], ['primaria', 'superficie', 3], ['bordaCampo', 'fundo', 3], ['bordaCampo', 'superficie', 3], ['foco', 'fundo', 3], ['foco', 'superficie', 3],
];
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luz = (h) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const distancia = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

// Em quantos traços duas direções são de fato diferentes. Trocar só a cor não é outra direção.
export function diferencas(a, b) {
  const d = [];
  if (a.tipografia.titulo.toLowerCase() !== b.tipografia.titulo.toLowerCase()) d.push('fonte dos títulos');
  if (distancia(a.cores.primaria, b.cores.primaria) > 90) d.push('cor principal');
  if (distancia(a.cores.fundo, b.cores.fundo) > 60) d.push('fundo');
  if (Math.abs(a.raio - b.raio) >= 4) d.push('cantos');
  if (a.densidade !== b.densidade) d.push('densidade');
  return d;
}

export function validar(dados) {
  const erros = [], lista = dados?.direcoes;
  if (!Array.isArray(lista)) return ['falta a lista "direcoes"'];
  if (lista.length !== 5) erros.push(`são 5 direções; há ${lista.length}`);
  for (const [c, p] of [['referencia', 'a pessoa tem alguma referência?'], ['clienteRecebe', 'o que o cliente final recebe?']])
    if (typeof dados[c] !== 'string') erros.push(`falta "${c}": pergunte ${p} (use "" se a resposta for nenhuma)`);
  const dela = lista.filter((d) => String(d?.daReferencia ?? '').trim()).length;
  if (dados.referencia?.trim?.() && dela < 3) erros.push(`há referência, e só ${dela} direção(ões) partem dela; o mínimo é 3 ("daReferencia")`);
  if (dados.clienteRecebe?.trim?.()) for (const d of lista) if (!String(d?.documento ?? '').trim()) erros.push(`${d?.id || 'direção'}: falta "documento", o protótipo do que o cliente final recebe`);
  const boas = [];
  for (const [i, d] of lista.entries()) {
    const nome = d?.id || `direção ${i + 1}`, antes = erros.length;
    if (!/^[a-z0-9-]+$/.test(d?.id ?? '')) erros.push(`${nome}: "id" em letras minúsculas, números e hífen`);
    for (const c of ['nome', 'conceito', 'transmite', 'publico']) if (!String(d?.[c] ?? '').trim()) erros.push(`${nome}: falta "${c}"`);
    for (const c of ['titulo', 'corpo']) if (!String(d?.tipografia?.[c] ?? '').trim()) erros.push(`${nome}: falta "tipografia.${c}"`);
    const escala = d?.tipografia?.escala;
    if (!Array.isArray(escala) || escala.length < 4 || escala.some((v, k) => typeof v !== 'number' || (k && v <= escala[k - 1]))) erros.push(`${nome}: "tipografia.escala" precisa de 4 ou mais tamanhos em px, do menor para o maior`);
    else if (escala[0] < 12) erros.push(`${nome}: texto menor que 12 px`);
    if (typeof d?.raio !== 'number' || d.raio < 0) erros.push(`${nome}: "raio" em px`);
    if (!(typeof d?.espacamento === 'number' && d.espacamento > 0)) erros.push(`${nome}: "espacamento" (unidade base) em px`);
    if (!['compacta', 'media', 'arejada'].includes(d?.densidade)) erros.push(`${nome}: "densidade" é compacta, media ou arejada`);
    if (!Array.isArray(d?.telas) || !d.telas.length) erros.push(`${nome}: falta "telas" (as telas principais desenhadas)`);
    for (const c of CORES) if (!HEX.test(d?.cores?.[c] ?? '')) erros.push(`${nome}: cor "${c}" em hex de 6 dígitos`);
    if (CORES.every((c) => HEX.test(d?.cores?.[c] ?? ''))) for (const [f, t, min] of PARES) {
      const r = contraste(d.cores[f], d.cores[t]);
      if (r < min) erros.push(`${nome}: ${f} sobre ${t} tem contraste ${(Math.floor(r * 100) / 100).toFixed(2)}; o mínimo é ${min}`);
    }
    if (erros.length === antes || !erros.slice(antes).some((e) => /tipografia\.titulo|cor "|"raio"/.test(e))) boas.push(d);
  }
  if (new Set(lista.map((d) => d?.id)).size !== lista.length) erros.push('há "id" repetido');
  for (let i = 0; i < boas.length; i++) for (let j = i + 1; j < boas.length; j++) {
    const d = diferencas(boas[i], boas[j]);
    if (d.length < 3) erros.push(`${boas[i].id} e ${boas[j].id} são parecidas demais: só muda ${d.join(' e ') || 'o nome'}`);
  }
  return erros;
}

const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fonte = (t) => String(t).replace(/[^\p{L}\p{N} _,-]/gu, '');
const link = (t, cor) => (/^(?!.*\.\.)[\w./-]+\.html$/.test(t) ? `<a style="color:${cor}" href="${h(t)}">${h(t)}</a>` : h(t));
const PAD = { compacta: 1.5, media: 2, arejada: 3 };

export function html(dados) {
  const partes = dados.direcoes.map((d) => {
    const c = d.cores, e = d.tipografia.escala, p = d.espacamento * PAD[d.densidade];
    const vars = `--p:${p}px;--r:${d.raio}px;background:${c.fundo};color:${c.texto};font-family:'${fonte(d.tipografia.corpo)}',system-ui,sans-serif`;
    return `<section style="${vars}" id="${h(d.id)}">
<h2 style="font-family:'${fonte(d.tipografia.titulo)}',serif;font-size:${e.at(-1)}px">${h(d.nome)}</h2>
<p style="font-size:${e[1]}px">${h(d.conceito)}</p>
<p style="color:${c.textoSuave}"><b>Transmite:</b> ${h(d.transmite)} · <b>Para:</b> ${h(d.publico)}</p>
<div class="cores">${CORES.map((n) => `<div><i style="background:${c[n]}"></i>${n}<br><code>${c[n]}</code></div>`).join('')}</div>
<p style="color:${c.textoSuave}">Contraste do texto: ${contraste(c.texto, c.fundo).toFixed(1)} · texto suave: ${contraste(c.textoSuave, c.fundo).toFixed(1)} · botão: ${contraste(c.sobrePrimaria, c.primaria).toFixed(1)} (mínimo 4,5)</p>
<div class="escala">${[...e].reverse().map((t, i) => `<div style="font-size:${t}px;font-family:'${fonte(i < 2 ? d.tipografia.titulo : d.tipografia.corpo)}',sans-serif">${t}px Ação e decisão</div>`).join('')}</div>
<div class="cartao" style="background:${c.superficie}"><label>E-mail<input value="ana@exemplo.com" style="border:1px solid ${c.bordaCampo};color:${c.texto};background:${c.fundo}"></label>
<button style="background:${c.primaria};color:${c.sobrePrimaria}">Salvar</button><button style="background:${c.superficie};color:${c.texto};border:1px solid ${c.bordaCampo};outline:3px solid ${c.foco};outline-offset:2px">Em foco</button>
<p style="color:${c.erro}">Erro: confira o e-mail.</p><p style="color:${c.sucesso}">Salvo com sucesso.</p></div>
${d.daReferencia ? `<p style="color:${c.textoSuave}"><b>Da sua referência:</b> ${h(d.daReferencia)}</p>` : ''}
${d.documento ? `<p><b>O que o cliente recebe:</b> ${link(d.documento, c.texto)}</p>` : ''}
<p>Telas: ${d.telas.map((t) => link(t, c.texto)).join(' · ')}</p></section>`;
  });
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Direções visuais</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif}nav{position:sticky;top:0;background:#111;padding:12px 24px;z-index:1}nav a{color:#fff;margin-right:18px}
section{padding:48px 24px;max-width:none}section>*{max-width:960px;margin-left:auto;margin-right:auto}h2{line-height:1.1;margin-top:0}.cores{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;font-size:13px}.cores i{display:block;height:56px;border-radius:var(--r);border:1px solid #8888}
.escala{overflow-wrap:anywhere;line-height:1.35}.cartao{padding:calc(var(--p)*2);border-radius:var(--r);margin-top:24px;margin-bottom:24px}.cartao label{display:block;margin-bottom:var(--p)}input,button{font:inherit;padding:var(--p) calc(var(--p)*2);border-radius:var(--r)}input{display:block;width:100%;margin-top:4px}button{border:0;margin:0 12px 8px 0}</style></head><body>
<nav>${dados.direcoes.map((d, i) => `<a href="#${h(d.id)}">${i + 1}. ${h(d.nome)}</a>`).join('')}</nav>
${partes.join('\n')}
</body></html>
`;
}

export function tokens(d) {
  const t = (tipo, v) => ({ $type: tipo, $value: v }), px = (v) => `${v}px`, nomes = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
  return {
    $description: `Direção "${d.nome}". Gerado pela skill design; daqui em diante, edite à mão.`,
    cor: Object.fromEntries(CORES.map((c) => [c, t('color', d.cores[c].toLowerCase())])),
    fonte: { titulo: t('fontFamily', d.tipografia.titulo), corpo: t('fontFamily', d.tipografia.corpo) },
    texto: Object.fromEntries(d.tipografia.escala.map((v, i) => [nomes[i] ?? `n${i}`, t('dimension', px(v))])),
    espaco: Object.fromEntries([1, 2, 3, 4, 6, 8, 12].map((n) => [n, t('dimension', px(n * d.espacamento))])),
    raio: { padrao: t('dimension', px(d.raio)) },
  };
}

export function documento(d, clienteRecebe = '') {
  return `# Design system

Direção escolhida: **${d.nome}**. ${d.conceito}

- **Transmite:** ${d.transmite}
- **Público:** ${d.publico}
- **Densidade:** ${d.densidade}

A fonte dos valores é [\`design/tokens.json\`](../design/tokens.json). No código, use o token, nunca o valor solto.

## Cores

| Token | Valor | Uso |
| --- | --- | --- |
${CORES.map((c) => `| \`cor.${c}\` | \`${d.cores[c].toLowerCase()}\` | ${{ fundo: 'Fundo da página', superficie: 'Cartão, painel, menu', texto: 'Texto principal', textoSuave: 'Texto de apoio', primaria: 'Ação principal (botão); não use em texto pequeno', sobrePrimaria: 'Texto em cima da primária', bordaCampo: 'Contorno de campo e botão secundário', foco: 'Anel de foco do teclado', erro: 'Mensagem de erro', sucesso: 'Mensagem de sucesso' }[c]} |`).join('\n')}

Pares conferidos no contraste WCAG AA: ${PARES.map(([f, t]) => `${f} sobre ${t} (${contraste(d.cores[f], d.cores[t]).toFixed(1)})`).join(', ')}.

## Tipografia

- Títulos: **${d.tipografia.titulo}**. Corpo: **${d.tipografia.corpo}**.
- Escala: ${d.tipografia.escala.map((v) => `${v}px`).join(', ')}.

## Espaço e cantos

- Unidade base: ${d.espacamento}px. Use só os múltiplos de \`espaco\`.
- Cantos: ${d.raio}px.

## Componentes base

| Componente | Onde fica | Variações e estados |
| --- | --- | --- |
${(d.componentes?.length ? d.componentes : ['Botão', 'Campo de texto', 'Cartão', 'Aviso']).map((c) => `| ${String(c).replace(/[|\n]/g, ' ')} | ainda não criado | |`).join('\n')}

${clienteRecebe.trim() ? `## O que o cliente final recebe

${clienteRecebe.trim()}. Usa as mesmas cores, fontes e espaços. Protótipo aprovado: \`design/referencia/documento.html\`.

` : ''}## Regras

- Antes de criar componente, procure nesta tabela. Componente novo entra aqui no mesmo PR.
- Todo componente funciona só com o teclado e mostra o foco.
`;
}

function principal([acao, arquivo, extra]) {
  if (!['validar', 'html', 'escolher'].includes(acao) || !arquivo) { console.error('uso: design.mjs validar|html|escolher <direcoes.json> [saida.html | id]'); return 2; }
  const dados = JSON.parse(readFileSync(arquivo, 'utf8')), erros = validar(dados);
  if (erros.length) { console.error(erros.map((e) => `✗ ${e}`).join('\n')); return 1; }
  if (acao === 'validar') { console.log('✓ 5 direções, diferentes entre si e com contraste AA.'); return 0; }
  if (acao === 'html') { const s = extra ?? join(dirname(arquivo), 'direcoes.html'); writeFileSync(s, html(dados)); console.log(s); return 0; }
  const d = dados.direcoes.find((x) => x.id === extra);
  if (!d) { console.error(`✗ não achei a direção "${extra ?? ''}"`); return 1; }
  const saidas = [['design/tokens.json', `${JSON.stringify(tokens(d), null, 2)}\n`], ['docs/design-system.md', documento(d, dados.clienteRecebe)]];
  const jaTem = saidas.find(([c]) => existsSync(c));
  if (jaTem) { console.error(`✗ ${jaTem[0]} já existe; não sobrescrevi nada. Compare e ajuste à mão.`); return 1; }
  for (const [caminho, texto] of saidas) {
    mkdirSync(dirname(caminho), { recursive: true }); writeFileSync(caminho, texto); console.log(caminho);
  }
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = principal(process.argv.slice(2));
