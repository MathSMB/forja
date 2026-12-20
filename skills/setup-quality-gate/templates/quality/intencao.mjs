// quality/intencao.mjs
// Lê o campo "RFC/ADR:" da descrição do PR e diz se a conferência de intenção deve rodar.
//
// Uso (no CI): PR_BODY="$(corpo do PR)" node quality/intencao.mjs >> "$GITHUB_OUTPUT"
//
// Saída (linhas chave=valor):
//   status=link | na | ausente
//   docs=<caminhos ou links, separados por vírgula>
//   falhar=true | false   (true só se o campo é obrigatório e está ausente)
//
// Config: quality/gate.config.json, chave "intencao":
//   { "campo": "RFC/ADR:", "pastasDocs": ["docs/adr", "docs/rfc"], "exigirCampo": false }
//
// Instalado pela skill setup-quality-gate. Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync('quality/gate.config.json', 'utf8')).intencao ?? {};
const campo = cfg.campo ?? 'RFC/ADR:';
const corpo = process.env.PR_BODY ?? '';

let valor = null;
for (const linha of corpo.split(/\r?\n/)) {
  const limpa = linha.trim().replace(/^[-*>\s]+/, '');
  if (limpa.toLowerCase().startsWith(campo.toLowerCase())) {
    valor = limpa.slice(campo.length).replace(/<!--.*?-->/g, '').trim();
    break;
  }
}

let status = 'link';
if (!valor) status = 'ausente';
else if (['n/a', 'na', 'nenhum', '-'].includes(valor.toLowerCase())) status = 'na';

const falhar = status === 'ausente' && cfg.exigirCampo === true;
console.log(`status=${status}`);
console.log(`docs=${status === 'link' ? valor.replace(/[\r\n]/g, ' ') : ''}`);
console.log(`falhar=${falhar}`);
if (falhar) console.error(`::error::A descrição do PR precisa do campo "${campo}" (caminho do RFC/ADR ou n/a).`);
