# Ferramentas por stack (parte do gate)

Este arquivo cobre só o que é do gate: tipagem, lint, duplicação e o coletor de métricas da
catraca. Os comandos de teste estão em `../testes/references/stacks.md` e os de segurança em
`../seguranca/references/stacks.md`.

Os modelos são para Node/TypeScript. Em outra stack, mantenha os mesmos jobs (`estatica`, `testes`,
`seguranca`, `intencao`, `decisao`), os mesmos nomes de passo e a mesma saída do coletor
(`reports/metrics.json` com `{ "métrica": número }`). Troque só os comandos.

Antes de usar qualquer ferramenta abaixo, confira na documentação dela o comando atual: versões
mudam. Rode localmente antes de colocar no workflow.

## Node / TypeScript (modelo padrão)

| Camada | Ferramenta | Comando típico |
| --- | --- | --- |
| Tipagem | tsc | `npx tsc --noEmit` |
| Lint | ESLint | `npx eslint . -f json -o reports/eslint.json` |
| Duplicação | jscpd | `npx jscpd src --reporters json --output reports/jscpd` |

No ESLint, ligue regras que impedem enfraquecer testes, por exemplo `jest/no-disabled-tests`,
`jest/no-focused-tests` e `jest/expect-expect` (plugin `eslint-plugin-jest`), ou as equivalentes do
Vitest. Elas entram na contagem da catraca.

Com pnpm ou yarn, troque `npm ci` e `cache: npm` pelos equivalentes.

## Monorepo pnpm (testado no projeto PDF Aberto: Next.js + pacote de lógica, Vitest)

| Ponto | Como fazer |
| --- | --- |
| Instalar | `pnpm/action-setup@v4` antes do `actions/setup-node` com `cache: pnpm`; `pnpm install --frozen-lockfile` num passo com `id: deps` |
| Tipagem | `pnpm -r typecheck`. Em Next.js, rode `pnpm --filter <app> exec next typegen \|\| true` antes, para gerar os tipos de rota |
| Lint | Rode dentro do pacote e grave o relatório na raiz: `pnpm --filter web exec eslint . -f json -o ../../reports/eslint-web.json` |
| Catraca | Liste todos os relatórios em `reports` do `gate.config.json` (lint de cada pacote e a cobertura que o workflow `testes` gera em cada pacote); o coletor soma lint e junta a cobertura (linhas cobertas / linhas totais) |
| Regressão | Uma pasta `regression/` por pacote, todas em `apenasAdicao` no `guard.config.json` e no `risk-paths.json` |

## Java (Maven ou Gradle)

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Compilação | `mvn -B -DskipTests compile` ou `./gradlew compileJava` | Faz o papel da tipagem |
| Lint | Checkstyle ou PMD | Conte as violações do relatório XML no coletor |
| Duplicação | jscpd (funciona com Java) ou CPD do PMD | |

Troque `actions/setup-node` por `actions/setup-java`, mas mantenha um `setup-node` (ou o Node já
presente no runner) para os scripts `quality/*.mjs`. Reescreva o `collect-metrics.mjs` para ler os
relatórios do Checkstyle/PMD, do JaCoCo e do jscpd, mantendo os nomes `lintViolations`,
`coveragePct`, `duplicationPct` e `bigFiles`. Ajuste `extensions` em `gate.config.json` para
`[".java"]` (ou `.kt`).

## Python

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Tipagem | mypy ou pyright | |
| Lint | Ruff | `ruff check --output-format json` |
| Duplicação | jscpd | |

Mesma regra do Java: mantenha Node para os scripts `quality/*.mjs` e reescreva o coletor.

## Outras stacks

Siga o mesmo raciocínio: para cada camada, uma ferramenta que gere relatório legível por máquina,
e um coletor que transforme os relatórios em `reports/metrics.json`. Se uma camada não tiver
ferramenta boa na stack, deixe o passo avisando e registre no relatório final.
