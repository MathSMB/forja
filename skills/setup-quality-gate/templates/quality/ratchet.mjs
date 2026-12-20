// quality/ratchet.mjs
// A catraca: compara reports/metrics.json com o baseline. Nenhuma métrica pode piorar.
//
// Uso:
//   node quality/ratchet.mjs            compara e falha (código 1) se alguma métrica piorou
//   node quality/ratchet.mjs --init     cria quality/baseline.json com as métricas atuais
//   node quality/ratchet.mjs --update   aperta o baseline: só registra melhorias, nunca afrouxa
//
// Na comparação, o baseline vem da branch principal (origin/<defaultBranch>), não do PR.
// Assim, um PR que edita o baseline não consegue afrouxar a regra para ele mesmo.
//
// Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const BASELINE = 'quality/baseline.json';
const TOLERANCIA = 0.01; // evita falha por arredondamento em porcentagens

const cfg = JSON.parse(readFileSync('quality/gate.config.json', 'utf8'));
const atual = JSON.parse(readFileSync('reports/metrics.json', 'utf8'));
const maiorEhMelhor = (k) => (cfg.higherIsBetter ?? ['coveragePct']).includes(k);
const modo = process.argv.includes('--init') ? 'init' : process.argv.includes('--update') ? 'update' : 'check';

if (modo === 'init') {
  writeFileSync(BASELINE, JSON.stringify(atual, null, 2) + '\n');
  console.log('Baseline criado em', BASELINE, atual);
  process.exit(0);
}

function lerBaseline() {
  if (modo === 'update') {
    return { dados: JSON.parse(readFileSync(BASELINE, 'utf8')), origem: BASELINE };
  }
  const ramo = process.env.QG_DEFAULT_BRANCH ?? cfg.defaultBranch ?? 'main';
  try {
    const texto = execSync(`git show origin/${ramo}:${BASELINE}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return { dados: JSON.parse(texto), origem: `origin/${ramo}` };
  } catch {
    // Primeira instalação: o baseline ainda não existe na branch principal.
    if (!existsSync(BASELINE)) {
      // Sem baseline em lugar nenhum: mostra as métricas medidas para virarem o baseline.
      const tabela = [
        '## Quality Gate: catraca sem baseline',
        '',
        'Ainda não existe `quality/baseline.json`. Estas são as métricas medidas agora;',
        'para criar o baseline, rode `node quality/ratchet.mjs --init` com os mesmos relatórios',
        'ou copie estes números para o arquivo.',
        '',
        '```json',
        JSON.stringify(atual, null, 2),
        '```',
      ].join('\n');
      mkdirSync('reports', { recursive: true });
      writeFileSync('reports/quality-summary.md', tabela + '\n');
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, tabela + '\n');
      console.error(tabela);
      process.exit(1);
    }
    return {
      dados: JSON.parse(readFileSync(BASELINE, 'utf8')),
      origem: `${BASELINE} do próprio PR (o baseline ainda não está em origin/${ramo})`,
    };
  }
}

const { dados: base, origem } = lerBaseline();

const linhas = Object.keys(base).map((k) => {
  const agora = atual[k];
  const semDado = agora === undefined;
  const piorou = semDado || (maiorEhMelhor(k) ? agora < base[k] - TOLERANCIA : agora > base[k] + TOLERANCIA);
  const melhorou = !semDado && (maiorEhMelhor(k) ? agora > base[k] + TOLERANCIA : agora < base[k] - TOLERANCIA);
  return { k, base: base[k], agora: semDado ? 'não coletada' : agora, piorou, melhorou };
});

const status = (l) => (l.piorou ? 'PIOROU' : l.melhorou ? 'melhorou' : 'ok');
const resumo = [
  '## Quality Gate: catraca',
  '',
  `Baseline lido de: ${origem}`,
  '',
  '| Métrica | Baseline | Este PR | Status |',
  '| --- | --- | --- | --- |',
  ...linhas.map((l) => `| ${l.k} | ${l.base} | ${l.agora} | ${status(l)} |`),
  '',
  linhas.some((l) => l.piorou)
    ? 'Alguma métrica piorou. Corrija antes do merge; a regra é nunca piorar, nem por uma linha.'
    : 'Nenhuma métrica piorou.',
].join('\n');

mkdirSync('reports', { recursive: true });
writeFileSync('reports/quality-summary.md', resumo + '\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo + '\n');
console.log(resumo);

if (modo === 'update') {
  const novo = Object.fromEntries(linhas.map((l) => [l.k, l.melhorou ? l.agora : l.base]));
  writeFileSync(BASELINE, JSON.stringify(novo, null, 2) + '\n');
  console.log('\nBaseline atualizado (só melhorias):', novo);
  process.exit(0);
}

if (linhas.some((l) => l.piorou)) process.exit(1);
