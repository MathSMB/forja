// Configuração do Stryker (testes de mutação). Roda no CI, nos arquivos de lógica alterados no PR.
// O caminho do plugin do test runner é resolvido a partir desta pasta: com pnpm (e em monorepos),
// o Stryker não encontra sozinho os plugins instalados no pacote.
// A exportação tem nome para não gerar aviso de lint (import/no-anonymous-default-export).
// Arquivo protegido: mudanças passam por revisão humana.
import { fileURLToPath } from 'node:url';

const config = {
  testRunner: '__STRYKER_TEST_RUNNER__',
  plugins: [fileURLToPath(import.meta.resolve('@stryker-mutator/__STRYKER_TEST_RUNNER__-runner'))],
  coverageAnalysis: 'perTest',
  reporters: ['clear-text', 'progress'],
  thresholds: { high: 80, low: __MUTATION_BREAK__, break: __MUTATION_BREAK__ },
};

export default config;
