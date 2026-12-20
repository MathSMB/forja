// quality/check-privacy.mjs
// Exemplo real (projeto PDF Aberto): o produto promete que nenhum arquivo sai do navegador.
// Esta checagem reprova o PR
// se o código de produção ganhar qualquer chamada de rede.
//
// Uso: node quality/check-privacy.mjs   (sai com código 1 se encontrar algo)
//
// Para liberar uma chamada de propósito, um humano edita a lista PERMITIDOS abaixo.
// Arquivo protegido: o agente não consegue alterar.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const PASTAS = ['apps/web/src', 'packages/pdf-core/src'];
const EXTENSOES = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);
const IGNORAR = new Set(['node_modules', '.next', 'out', 'dist', 'coverage']);

// "arquivo:linha" liberados por um humano, com o motivo ao lado.
const PERMITIDOS = new Set([]);

const PADROES = [
  [/\bfetch\s*\(/, 'fetch()'],
  [/\bnew\s+XMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bsendBeacon\s*\(/, 'navigator.sendBeacon()'],
  [/\bnew\s+WebSocket\b/, 'WebSocket'],
  [/\bnew\s+EventSource\b/, 'EventSource'],
  [/\bnew\s+RTCPeerConnection\b/, 'RTCPeerConnection'],
  [/\bimport\s*\(\s*['"`]https?:/, 'import() de URL externa'],
];

const ehTeste = (f) => /\.(test|spec)\.[jt]sx?$/.test(f);

function listar(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((nome) => {
    if (IGNORAR.has(nome)) return [];
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? listar(caminho) : [caminho];
  });
}

const achados = [];
for (const arquivo of PASTAS.flatMap(listar)) {
  if (!EXTENSOES.has(extname(arquivo)) || ehTeste(arquivo)) continue;
  readFileSync(arquivo, 'utf8')
    .split('\n')
    .forEach((linha, i) => {
      const local = `${arquivo}:${i + 1}`;
      if (PERMITIDOS.has(local)) return;
      for (const [regra, nome] of PADROES) {
        if (regra.test(linha)) achados.push(`${local}  ${nome}  →  ${linha.trim()}`);
      }
    });
}

if (achados.length > 0) {
  console.error('Chamada de rede encontrada no código. O PDF Aberto não envia arquivos para fora do navegador:\n');
  for (const a of achados) console.error(`  ${a}`);
  console.error('\nSe a chamada for necessária de verdade, um humano precisa liberar em quality/check-privacy.mjs.');
  process.exit(1);
}
console.log('Privacidade ok: nenhuma chamada de rede no código de produção.');
