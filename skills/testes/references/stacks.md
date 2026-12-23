# Ferramentas de teste por stack

Os modelos são para Node/TypeScript. Em outra stack, mantenha os mesmos jobs (`testes`, `e2e`), os
mesmos nomes de passo e os mesmos relatórios: cobertura em JSON-resumo (a catraca do gate lê) e no
formato Cobertura XML (o diff-cover lê). Troque só os comandos.

Antes de usar qualquer ferramenta abaixo, confira na documentação dela o comando atual: versões
mudam. Rode localmente antes de colocar no workflow.

## Resultado de cada teste em JUnit (para os testes instáveis)

O detector de testes instáveis lê qualquer arquivo JUnit XML em `reports/junit/`. Acrescente ao
comando de testes do projeto:

| Framework | Como gravar o JUnit |
| --- | --- |
| Vitest | `--reporter=default --reporter=junit --outputFile.junit=reports/junit/unidade.xml` |
| Jest | Pacote `jest-junit` (devDependency, ou instalado só no CI): `--reporters=default --reporters=jest-junit` com a variável `JEST_JUNIT_OUTPUT_DIR=reports/junit` |
| Playwright | Já vem no job `e2e`: `--reporter=line,junit` com `PLAYWRIGHT_JUNIT_OUTPUT_FILE=reports/junit/e2e.xml` |
| pytest | `--junitxml=reports/junit/unidade.xml` |
| Maven | O Surefire já grava em `target/surefire-reports/`; passe esses arquivos ao `resumir` |
| Gradle | Já grava em `build/test-results/test/`; passe esses arquivos ao `resumir` |

Monorepo: um arquivo por pacote (`reports/junit/<pacote>.xml`, com caminho a partir da raiz). Se o
runner repetir teste que falhou (retry), o JUnit traz as duas tentativas e o detector conta a
oscilação também.

## Desempenho (opcional)

| Stack | Micro benchmark | Carga em API |
| --- | --- | --- |
| Node | `vitest bench` | k6 |
| Java | JMH, modo `sample` | k6 |
| Outras | Qualquer uma que grave P50, P90 e P99 em JSON | k6 |

Comandos, config e cuidados com ruído: `desempenho.md`.

## Node / TypeScript (modelo padrão)

| Camada | Ferramenta | Comando típico |
| --- | --- | --- |
| Testes e cobertura | Jest ou Vitest | Reporters `json-summary` (para a catraca) e `cobertura` (para o diff-cover) |
| Cobertura das linhas novas | diff-cover | `pipx run diff-cover coverage/cobertura-coverage.xml --compare-branch=origin/main --fail-under=80` |
| Mutação | Stryker | `npx stryker run --mutate "<arquivos>"` |
| E2E | Playwright | `npx playwright test` |

Com pnpm ou yarn, troque `npm ci` e `cache: npm` pelos equivalentes.

## Monorepo pnpm (testado no projeto PDF Aberto: Next.js + pacote de lógica, Vitest)

| Ponto | Como fazer |
| --- | --- |
| Instalar | `pnpm/action-setup@v4` antes do `actions/setup-node` com `cache: pnpm`; `pnpm install --frozen-lockfile` num passo com `id: deps` |
| Cobertura | Um passo por pacote com `working-directory`: `pnpm exec vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=json-summary --coverage.reporter=cobertura --coverage.include='src/**'` |
| Provedor de cobertura | `@vitest/coverage-v8` na mesma versão do Vitest; pode ser instalado só no CI (`pnpm --filter <pacotes> add -D @vitest/coverage-v8@$VERSAO`) |
| Cobertura das linhas novas | `pipx run diff-cover pacoteA/coverage/cobertura-coverage.xml pacoteB/coverage/cobertura-coverage.xml --compare-branch=origin/main` |
| Relatórios para o gate | Inclua no upload do passo "Guardar relatórios" a pasta `coverage/` de cada pacote (`pacoteA/coverage/`), para o gate juntar na catraca |
| Mutação | Instale o Stryker **no pacote** a ser mutado (`pnpm --filter <pacote> add -D @stryker-mutator/core @stryker-mutator/vitest-runner`) e rode com `pnpm --filter <pacote> exec stryker run --mutate "<arquivos relativos ao pacote>"`. Use o `stryker.config.mjs` do modelo, que aponta o caminho do plugin; sem isso, o Stryker não acha o plugin ("Cannot find TestRunner plugin") |
| E2E com Playwright | Se a config usa outro navegador (`channel: "msedge"`), instale o Chromium no CI e passe a variável que a config lê (ex.: `PW_CHANNEL=chromium`) |
| Regressão | Uma pasta `regression/` por pacote; a regra do workflow aceita qualquer pasta `regression/` |

## Java (Maven ou Gradle)

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Testes e cobertura | JUnit + JaCoCo | JaCoCo gera XML e CSV; o coletor do gate lê a cobertura de linhas |
| Cobertura das linhas novas | diff-cover | Aceita o XML do JaCoCo |
| Mutação | PIT (pitest) | Limite os alvos às classes alteradas no PR |

Troque `actions/setup-node` por `actions/setup-java`. O `stryker.config.mjs` não se aplica.

## Python

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Testes e cobertura | pytest + pytest-cov | `--cov-report=xml --cov-report=json` |
| Cobertura das linhas novas | diff-cover | Usa o XML do coverage.py |
| Mutação | mutmut | Limite aos arquivos alterados |

## Outras stacks

Para cada camada, uma ferramenta que gere relatório legível por máquina. Se uma camada não tiver
ferramenta boa na stack, deixe o passo avisando e registre no relatório final.
