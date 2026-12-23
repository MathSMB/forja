#!/usr/bin/env node
// design-system.mjs · liga a regra do design system no gate já copiado para o projeto. Sem IA.
//
//   node design-system.mjs [--componentes src/components/ui] [--tokens design/tokens.json]
//                          [--documento docs/design-system.md] [--duas-propostas]
//
// Rode na raiz do projeto. Sem argumento, procura sozinho. Se o projeto não tem design system, não muda
// nada. Rodar de novo atualiza os blocos no lugar, sem duplicar.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const a = {};
for (let i = 2; i < process.argv.length; i++) {
  const nome = process.argv[i].replace(/^--/, '');
  if (nome === 'duas-propostas') a[nome] = true; else a[nome] = process.argv[++i];
}
const primeiro = (lista) => lista.find((p) => existsSync(p));
const limpo = (p) => p?.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+$/, '');
const componentes = limpo(a.componentes ?? primeiro(['src/components/ui', 'components/ui', 'src/design-system', 'packages/ui/src', 'packages/ui']));
const tokens = limpo(a.tokens ?? primeiro(['design/tokens.json', 'src/styles/tokens.css', 'src/theme/tokens.ts']));
const documento = limpo(a.documento ?? primeiro(['docs/design-system.md']));

for (const [nome, p] of [['--componentes', a.componentes], ['--tokens', a.tokens], ['--documento', a.documento]])
  if (p !== undefined && !existsSync(p ?? '')) { console.error(`✗ ${nome}: não achei "${p}"`); process.exit(1); }
if (componentes && !statSync(componentes).isDirectory()) { console.error('✗ --componentes precisa ser uma pasta'); process.exit(1); }
if (!componentes && !tokens) { console.log('Projeto sem design system: nada a fazer. Para criar um, use a skill design.'); process.exit(0); }
const faltam = ['REVIEW.md', 'CLAUDE.md', 'quality/risk-paths.json'].filter((p) => !existsSync(p));
if (faltam.length) { console.error(`✗ instale o gate antes: falta ${faltam.join(', ')}`); process.exit(1); }

const onde = [componentes && `componentes em \`${componentes}/\``, tokens && `tokens em \`${tokens}\``, documento && `guia em \`${documento}\``].filter(Boolean).join(', ');
const duas = '- Mudança visível de tela vem com **duas propostas** (print de cada uma no PR) e a label `precisa-humano`: quem escolhe é a pessoa.';
const revisao = ['## Design system', `- O projeto tem design system: ${onde}.`,
  componentes && '- Tela usa os componentes que já existem. Componente novo só com a justificativa no PR: qual existente não serviu e por quê.',
  tokens && '- Cor, fonte, espaço e canto vêm dos tokens. Nada de valor solto (`#3b82f6`, `13px`) no código de tela.',
  a['duas-propostas'] && duas].filter(Boolean);
const claude = ['### Design system', `- Antes de criar ou mudar tela, leia o que já existe: ${onde}.`,
  componentes && `- Reutilize. Arquivo novo em \`${componentes}/\` tira o PR do merge automático: escreva no PR qual componente existente não serviu e por quê.`,
  tokens && '- Use os tokens, nunca o valor solto. Falta um token? Proponha no PR em vez de inventar o valor.',
  a['duas-propostas'] && duas].filter(Boolean);

const INI = '<!-- design-system:inicio -->', FIM = '<!-- design-system:fim -->';
function bloco(arquivo, linhas) {
  const antes = readFileSync(arquivo, 'utf8'), novo = [INI, ...linhas, FIM].join('\n');
  const i = antes.indexOf(INI), f = antes.indexOf(FIM);
  writeFileSync(arquivo, i >= 0 && f > i ? antes.slice(0, i) + novo + antes.slice(f + FIM.length) : `${antes.trimEnd()}\n\n${novo}\n`);
  console.log(`✓ ${arquivo}`);
}
bloco('REVIEW.md', revisao);
bloco('CLAUDE.md', claude);

const riscos = JSON.parse(readFileSync('quality/risk-paths.json', 'utf8'));
const humano = riscos.precisaHumano ??= {};
if (componentes) humano.arquivoNovo = [...new Set([...(humano.arquivoNovo ?? []), `${componentes}/`])];
const coberto = tokens && ['alto', 'medio'].some((n) => (riscos[n] ?? []).some((i) => (i.endsWith('/') ? tokens.startsWith(i) : tokens === i)));
if (tokens && !coberto) (riscos.medio ??= []).push(tokens);
writeFileSync('quality/risk-paths.json', `${JSON.stringify(riscos, null, 2)}\n`);
console.log('✓ quality/risk-paths.json');
