---
name: testes
description: Instala num repositório do GitHub as verificações de teste que rodam em todo PR (testes com cobertura, cobertura das linhas novas, teste de regressão em PR de bug, testes de mutação e ponta a ponta). Funciona sozinha ou como parte do quality gate. Use quando pedirem para configurar, cobrar ou atualizar os testes no CI de um projeto.
---

# Instalar as verificações de teste num projeto

Você vai instalar um workflow `testes` que roda em todo PR e **cobra** que o código novo chegue
testado. Rodar os testes é o workflow; escrever os testes é o agente (e o usuário, nos de ponta a
ponta).

Os modelos estão em `templates/`, ao lado deste SKILL.md. As referências estão em `references/`.
Leia cada referência no passo que a cita, não antes.

Fale com o usuário em português, de forma simples. Ele pode ser júnior: explique o porquê das
decisões em uma frase quando ajudar.

## As três peças

Esta skill é uma das três peças do quality gate. Cada uma funciona sozinha:

| Skill | Faz | Sozinha |
| --- | --- | --- |
| `testes` (esta) | Verifica os testes | Workflow `testes` em todo PR |
| `seguranca` | Verifica a segurança | Workflow `seguranca` em todo PR |
| `setup-quality-gate` | Junta os resultados e decide: barra, faz merge pelo risco ou pede revisão | Chama as outras duas |

Descubra em qual modo está:

- **Sozinha:** o projeto não tem `quality/gate.config.json`. Siga todos os passos abaixo.
- **Dentro do gate:** o projeto já tem o gate, ou quem chamou esta skill foi a
  `setup-quality-gate`. Faça só os passos 2, 3 (as perguntas entram na entrevista do gate), 5 e 6,
  na branch do gate, e devolva o controle. O workflow fica sem o bloco `pull_request` (veja o
  passo 5).

## O que é verificado

| Regra | O que força | Ferramenta (Node) |
| --- | --- | --- |
| Testes com cobertura | A suíte passa e gera relatório de cobertura | Jest ou Vitest |
| Cobertura das linhas novas ≥ mínimo (padrão 80%) | Código novo sem teste reprova | diff-cover |
| PR com label `bug` traz teste novo numa pasta `regression/` | Todo bug corrigido vira teste | `git diff` |
| Mutação nos arquivos alterados ≥ mínimo (padrão 60%) | Teste que não confere nada reprova | Stryker |
| Fluxos principais de ponta a ponta | Quebra do que importa para o usuário reprova | Playwright (job `e2e`) |

Todas as checagens rodam mesmo quando uma falha: quem corrige vê todos os problemas de uma vez.

O teste de autorização (toda rota exige login) é da skill `seguranca`.

## Regras desta instalação

- Não instale nada antes do passo 5. Os passos 1 a 4 só leem o projeto e conversam.
- Toda pergunta que você puder responder lendo o projeto, responda sozinho e mostre para o
  usuário confirmar. Pergunte só o que o código não diz.
- Dependência nova (devDependencies) precisa de aprovação explícita do usuário.
- Sozinha, trabalhe numa branch `chore/testes`. Nunca na branch principal, e nunca faça merge do PR.

## Passo 1. Pré-condições (só no modo sozinha)

```bash
git rev-parse --is-inside-work-tree
git remote -v
gh auth status
gh repo view --json nameWithOwner,defaultBranchRef
git status --porcelain
```

Sem repositório git, sem remoto no GitHub ou sem `gh` autenticado: pare e diga o que falta. Árvore
com mudanças não commitadas: peça para commitar ou guardar antes.

## Passo 2. Analisar os testes do projeto

1. Stack e gerenciador (`package.json` com npm, pnpm ou yarn; `pom.xml`; `pyproject.toml`).
2. Framework de testes, onde os testes ficam, quantos existem, se há cobertura configurada.
3. Rode a suíte com cobertura uma vez e anote o resultado e o tempo.
4. Pastas de código-fonte com lógica (as que entram na mutação) e as que são só tela.
5. Se já existe Playwright (`playwright.config.*`) e uma pasta de regressão.
6. CI existente em `.github/workflows/`. Não apague nada.

Mostre um resumo curto (no máximo 8 linhas).

## Passo 3. Perguntas

Leia `references/perguntas.md` e faça só as que a análise não respondeu, sempre com uma proposta
pronta. Dentro do gate, essas perguntas entram na rodada de testes da entrevista dele.

## Passo 4. Proposta (só no modo sozinha)

Mostre os parâmetros (mínimo de cobertura das linhas novas, mínimo de mutação, padrão dos arquivos
mutados, se o e2e começa agora), os arquivos que serão criados e as dependências novas com o motivo
de cada uma. Espere a aprovação.

## Passo 5. Instalar

Sozinha: `git checkout -b chore/testes`. Dentro do gate: na branch do gate.

| Modelo | Destino | O que adaptar |
| --- | --- | --- |
| `.github/workflows/testes.yml` | igual | Placeholders; comandos da stack (`references/stacks.md`). Dentro do gate, apague do `QG_SOZINHA_INICIO` ao `QG_SOZINHA_FIM` |
| `stryker.config.mjs` | igual, em cada pacote com lógica (só Node) | Test runner e limite de mutação |
| `tests/regression/README.md` | igual, na pasta de testes do projeto | Nada |
| `CLAUDE.testes.md` | anexar ao fim do `CLAUDE.md` (e do `AGENTS.md`, se existir) | Se não houver, crie com este conteúdo |

Placeholders (procure por `__` depois de copiar; nenhum pode sobrar):

| Placeholder | Exemplo |
| --- | --- |
| `__DEFAULT_BRANCH__` | `main` |
| `__NODE_VERSION__` | `22` |
| `__TEST_COVERAGE_CMD__` | `npx jest --coverage --coverageReporters=json-summary --coverageReporters=cobertura --coverageReporters=text` |
| `__DIFF_COVERAGE_MIN__` | `80` |
| `__MUTATE_REGEX__` | `^src/.*\.(ts|tsx|js)$` |
| `__STRYKER_TEST_RUNNER__` | `jest` |
| `__MUTATION_BREAK__` | `60` |

O relatório de cobertura precisa sair em dois formatos: `json-summary` (a catraca do gate lê) e
`cobertura` (o diff-cover lê).

**Cobertura de unidade só onde há lógica:** telas e código que só roda no navegador (workers,
clientes de worker) costumam ser cobertos pelos testes de ponta a ponta. Deixe-os fora do
`coverage.include` dos testes de unidade, senão a cobertura das linhas novas trava todo PR de tela.

**Ferramentas só no CI (opção):** em vez de adicionar `@vitest/coverage-v8`, Stryker e afins ao
`package.json`, o workflow pode instalá-los no próprio CI (`pnpm add -D` depois do `install`), sem
mudar o projeto nem o lockfile. Use quando o usuário preferir não mexer nas dependências. Fixe a
versão do provedor de cobertura na mesma versão do test runner.

Dependências de desenvolvimento (Node), só depois da aprovação: `@stryker-mutator/core` e o runner
do framework (`@stryker-mutator/jest-runner` ou `@stryker-mutator/vitest-runner`);
`@playwright/test` só se o usuário quiser começar os testes de ponta a ponta agora. Outras stacks e
monorepo: `references/stacks.md`.

Projeto sem e2e ainda: o job `e2e` fica instalado e só avisa.

## Passo 6. Validar localmente

1. Rode o comando de testes com cobertura, como o workflow faz, e confira que gerou
   `coverage/coverage-summary.json` e `coverage/cobertura-coverage.xml`.
2. Rode o diff-cover contra a branch principal (`pipx run diff-cover ... --compare-branch=origin/main`).
3. Rode o Stryker em um arquivo de lógica (`npx stryker run --mutate <arquivo>`) e confira que ele
   acha o plugin do test runner.
4. Teste a regra de regressão: com um arquivo novo `tests/regression/x.test.ts` no diff, o `grep`
   do passo encontra; com um README novo, não.
5. Valide o YAML (`python3 -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" .github/workflows/testes.yml`).

Não commite `coverage/` nem `reports/`; inclua no `.gitignore` se faltar.

## Passo 7. Label e PR (só no modo sozinha)

```bash
gh label create bug --color D73A4A --description "Correção de bug; exige teste de regressão" --force
```

Commits pequenos em português (Conventional Commits, por exemplo `ci(testes): adiciona workflow de
testes`), seguindo as regras de commit do projeto. Push e PR com o que foi instalado, os parâmetros
e o resultado da validação local. O usuário revisa e faz o merge.

Depois do merge, diga ao usuário:

1. Se o plano do GitHub permitir, marque o check `testes` como obrigatório no ruleset da branch
   principal.
2. Sem o gate, nada impede o agente de editar os testes de regressão ou de baixar os limites do
   workflow. Para travar isso e ter merge automático por risco, instale o gate
   (`/setup-quality-gate`): ele reaproveita esta instalação.

## Modo atualização

Se `.github/workflows/testes.yml` já existir: compare com o modelo atual (`diff`), mostre o que
mudou, aplique só o que o usuário aprovar e mantenha os comandos e limites do projeto. Dentro do
gate, o bloco `pull_request` continua apagado.
