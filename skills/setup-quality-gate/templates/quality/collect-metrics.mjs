// quality/collect-metrics.mjs
// Junta as métricas do projeto num arquivo só: reports/metrics.json.
// A catraca (ratchet.mjs) compara esse arquivo com o baseline.
//
// Os caminhos dos relatórios vêm de quality/gate.config.json ("reports"), então o mesmo
// script serve para projeto simples e para monorepo (vários relatórios de lint e cobertura).
//
// Instalado pela skill setup-quality-gate. Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const cfg = JSON.parse(readFileSync('quality/gate.config.json', 'utf8'));
const relatorios = {
  eslint: ['reports/eslint.json'],
  coverage: ['coverage/coverage-summary.json'],
  jscpd: 'reports/jscpd/jscpd-report.json',
  ...cfg.reports,
};
const IGNORAR = new Set(['node_modules', 'dist', 'build', 'coverage', '.next', 'out', '.git']);

const lerJson = (caminho) => (existsSync(caminho) ? JSON.parse(readFileSync(caminho, 'utf8')) : null);

function listarArquivos(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((nome) => {
    if (IGNORAR.has(nome)) return [];
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? listarArquivos(caminho) : [caminho];
  });
}

const metricas = {};

// Violações de lint: soma de todos os relatórios JSON do ESLint (erros + avisos)
const lints = relatorios.eslint.map(lerJson);
if (lints.every(Boolean)) {
  metricas.lintViolations = lints.flat().reduce((n, f) => n + f.errorCount + f.warningCount, 0);
}

// Cobertura de linhas: junta todos os coverage-summary.json (linhas cobertas / linhas totais)
const coberturas = relatorios.coverage.map(lerJson);
if (coberturas.every(Boolean)) {
  const total = coberturas.reduce((n, c) => n + c.total.lines.total, 0);
  const cobertas = coberturas.reduce((n, c) => n + c.total.lines.covered, 0);
  metricas.coveragePct = total === 0 ? 0 : Number(((cobertas / total) * 100).toFixed(2));
}

// Duplicação: relatório JSON do jscpd
const jscpd = lerJson(relatorios.jscpd);
if (jscpd) metricas.duplicationPct = Number(jscpd.statistics.total.percentage.toFixed(2));

// Arquivos grandes: quantos arquivos de código passam do limite de linhas
metricas.bigFiles = cfg.srcDirs
  .flatMap(listarArquivos)
  .filter((f) => cfg.extensions.includes(extname(f)))
  .filter((f) => readFileSync(f, 'utf8').split('\n').length > cfg.maxLines).length;

mkdirSync('reports', { recursive: true });
writeFileSync('reports/metrics.json', JSON.stringify(metricas, null, 2) + '\n');
console.log('Métricas coletadas:', metricas);
