---
name: setup-quality-gate
description: Instala o quality gate com merge automático por risco num repositório do GitHub. Analisa o projeto, entrevista o usuário, monta a lista de risco e instala o gate, que junta as verificações (estática, testes, segurança, intenção) e decide, a catraca, o robô de merge e os hooks do agente. Usa as skills testes e seguranca para as verificações. Use quando pedirem para instalar, configurar ou atualizar o quality gate, o auto-merge ou a catraca num projeto.
---

# Instalar o quality gate num projeto

Você vai instalar, neste repositório, um sistema que deixa o agente de IA escrever código e
abrir PRs, o quality gate julgar, e um robô de merge (script, sem IA) fazer o merge conforme o
risco. Só os PRs de alto risco esperam um humano.

## As três peças

O gate não verifica tudo sozinho. Quem verifica são peças próprias, que também funcionam sem o gate;
o gate junta os resultados e decide.

| Skill | Faz | Instala |
| --- | --- | --- |
| `testes` | Verifica os testes: cobertura, linhas novas, regressão, mutação, ponta a ponta | `.github/workflows/testes.yml` |
| `seguranca` | Verifica a segurança: Gitleaks, auditoria de pacotes, Semgrep, teste de autorização | `.github/workflows/seguranca.yml` |
| `setup-quality-gate` (esta) | Estática (tipagem, lint, duplicação), intenção (RFC/ADR), catraca e a **decisão**: barra, faz merge pelo risco ou pede revisão humana | `quality-gate.yml`, robô de merge, guard, lista de risco |

O workflow `quality-gate` chama `testes.yml` e `seguranca.yml` e tem um job `decisao` que junta
tudo. Por isso esta instalação sempre inclui as outras duas peças: as skills `testes` e `seguranca`
vêm no mesmo pacote e ficam ao lado desta (`../testes/SKILL.md`, `../seguranca/SKILL.md`). Se não
estiverem, peça ao usuário para rodar `npx github:MathSMB/forja init --blocos qualidade`, que instala as cinco
skills do bloco (gate, `testes`, `seguranca`, `babysit-pr` e `registrar-aprendizado`).

Se o projeto já tiver `testes.yml` ou `seguranca.yml` instalados sozinhos, reaproveite: confira com
o modelo (modo atualização daquela skill) e apague todo trecho de `QG_SOZINHA_INICIO` a `QG_SOZINHA_FIM`,
para não rodarem duas vezes.

Os modelos de arquivo estão em `templates/`, ao lado deste SKILL.md. As referências estão em
`references/`. Leia cada referência no passo que a cita, não antes.

Fale com o usuário em português, de forma simples. Ele pode ser júnior: explique o porquê das
decisões em uma frase quando ajudar.

## Regras desta instalação

- Não instale nada antes do passo 5. Os passos 1 a 4 só leem o projeto e conversam.
- Toda pergunta que você puder responder lendo o projeto, responda sozinho e mostre a resposta
  para o usuário confirmar. Pergunte só o que o código não diz.
- Mudança em dependências (devDependencies novas) precisa de aprovação explícita do usuário.
- Trabalhe numa branch `chore/quality-gate`. Nunca na branch principal.
- Nunca faça merge do PR de instalação. Ele é de alto risco por definição; o usuário revisa.
- Se `.claude/hooks/guard.mjs` já existir e estiver ativo, ele vai bloquear você. Nesse caso,
  explique ao usuário e peça para ele rodar a reinstalação com o Claude Code iniciado sem os
  hooks, ou aplicar os arquivos à mão. Não tente contornar o guard.

## Passo 1. Pré-condições

Rode e confira:

```bash
git rev-parse --is-inside-work-tree
git remote -v
gh auth status
gh repo view --json nameWithOwner,defaultBranchRef,visibility,isPrivate
git status --porcelain
node --version
```

- Sem repositório git, sem remoto no GitHub ou sem `gh` autenticado: pare e diga o que falta.
- Árvore com mudanças não commitadas: peça para o usuário commitar ou guardar antes.
- Sem Node: os scripts do gate (`quality/*.mjs`) precisam de Node 18 ou mais novo. Avise.
- Guarde: dono/nome do repositório, branch principal, se é privado.

Descubra o plano do GitHub do dono (`gh api user --jq .plan.name`; para organização,
`gh api orgs/<org> --jq .plan.name`). Se o repositório for privado e o plano for `free`, as
regras de proteção de branch não são aplicadas pelo GitHub. Isso não impede a instalação: a trava
fica nos hooks e no robô de merge. Explique isso ao usuário em duas frases.

Se `quality/gate.config.json` já existir, o gate já está instalado: siga o modo
**Atualização** no fim deste arquivo.

## Passo 2. Analisar o projeto

Sem perguntar nada ainda, descubra:

1. **Stack e gerenciador:** `package.json` (npm, pnpm, yarn), `pom.xml` ou `build.gradle`
   (Java/Kotlin), `pyproject.toml` ou `requirements.txt` (Python), outros.
2. **Comandos existentes:** scripts de teste, lint, tipagem e build no `package.json` (ou
   equivalentes). Rode-os uma vez para ver se funcionam e quanto tempo levam.
3. **Testes:** framework (Jest, Vitest, JUnit, pytest), onde ficam, quantos existem, se há
   cobertura configurada. Rode a suíte e anote o resultado.
4. **Estrutura:** liste as pastas até 3 níveis (`git ls-files | cut -d/ -f1-3 | sort -u`).
   Identifique as pastas de código-fonte.
5. **Áreas sensíveis prováveis:** procure por nomes e conteúdo ligados a autenticação, permissão,
   pagamento, dinheiro, dados pessoais (cpf, email, telefone, endereço, saúde), migrações de
   banco, infraestrutura, variáveis de ambiente. Use `git grep -il` com termos como
   `password|senha|token|jwt|auth|role|permiss|cpf|payment|pagamento|valor|preco|price|migration`.
6. **API:** framework web (Express, Fastify, NestJS, Spring, FastAPI...), onde as rotas são
   declaradas e como a autenticação é aplicada.
7. **CI existente:** arquivos em `.github/workflows/`. Não apague nada; o gate é adicionado ao lado.
8. **Tamanho:** número de arquivos de código e os maiores arquivos (`wc -l`).
9. **Testes e segurança:** faça também o passo 2 das skills `testes` e `seguranca`.

Mostre ao usuário um resumo curto do que encontrou (stack, comandos, testes, pastas, áreas
sensíveis prováveis), em no máximo 15 linhas.

## Passo 3. Entrevista

Leia `references/perguntas.md` e faça as perguntas que a análise não respondeu. Junte as de
`../testes/references/perguntas.md` (rodada de testes) e `../seguranca/references/perguntas.md`
(rotas públicas e revisão por IA).

- Use a ferramenta de perguntas com opções, se existir (por exemplo AskUserQuestion), em rodadas
  de até 4 perguntas. Sem ela, pergunte em texto, numerado.
- Sempre traga uma proposta pronta em cada pergunta ("Proponho X porque Y. Confirma?").
- Pergunte sempre se o produto tem uma **promessa que o código nunca pode quebrar** (por exemplo,
"nenhum arquivo sai do navegador", "nenhum valor é arredondado"). Se tiver, vire uma checagem
automática do gate: veja `references/checagens-do-produto.md`.
- Faça no máximo 3 rodadas. O que ficar em aberto, decida pelo lado mais seguro e registre no
  relatório final.

## Passo 4. Proposta e aprovação

Leia `references/riscos.md` e monte:

1. **A lista de risco** (`quality/risk-paths.json`): tabela com pasta, nível e motivo de uma
   linha. Inclua sempre os caminhos do próprio gate em alto risco (já estão no modelo).
2. **Os parâmetros do gate:** branch principal, pastas de código, extensões, limite de linhas por
   arquivo, mínimo de cobertura das linhas novas, mínimo de mutantes mortos, rotas públicas
   (estes três últimos vão para as skills `testes` e `seguranca`).
3. **O plano de instalação:** a lista de arquivos que serão criados ou alterados e as
   dependências de desenvolvimento que serão adicionadas (com o motivo de cada uma).

Mostre tudo e espere o usuário aprovar ou ajustar. Não siga sem aprovação.

Valores padrão, se o usuário não tiver preferência:

| Parâmetro | Padrão | Por quê |
| --- | --- | --- |
| Limite de linhas por arquivo | 400 | Acima disso o arquivo fica difícil de revisar e de testar |
| Cobertura das linhas novas | 80% | Código novo chega testado sem exigir 100% |
| Mínimo de mutantes mortos | 60% | Barra teste que não verifica nada sem travar o começo |
| Limite de linhas do PR para baixo risco | 300 | PR grande demais deixa de ser "baixo risco" |

## Passo 5. Instalar

Crie a branch: `git checkout -b chore/quality-gate`.

Copie os modelos de `templates/` para a raiz do projeto, respeitando as pastas, e adapte:

| Modelo | Destino | O que adaptar |
| --- | --- | --- |
| `.github/workflows/quality-gate.yml` | igual | Placeholders; comandos da stack (veja `references/stacks.md`) |
| `.github/workflows/auto-merge.yml` | igual | Nada, além de conferir o nome do workflow do gate |
| `.github/workflows/amostragem-semanal.yml` | igual | Nada |
| `.github/workflows/resumo-rfc-adr.yml` | igual | `paths:` com as pastas de RFC/ADR |
| `.github/pull_request_template.md` | igual | Se já existir, mescle: a primeira linha precisa ser `RFC/ADR:` e a segunda `Spec:` |
| `.claude/skills/conferir-adr/SKILL.md` | igual | Nada |
| `.claude/skills/avaliar-contrato/SKILL.md` | igual | Nada |
| `.claude/skills/resumo-adr/SKILL.md` | igual | Nada |
| `quality/intencao.mjs` | igual | Nada |
| `quality/spec.mjs` | igual | Nada: lê o campo `Spec:` e valida a spec citada |
| `quality/contrato.mjs` | igual | Nada: decide se o contrato da spec foi cumprido |
| `quality/saida-segura.mjs` | igual | Nada: confere e limpa o que a IA escreve antes de um script publicar |
| `quality/nao-confiavel.mjs` | igual | Nada: cerca o texto do PR antes de a IA ler |
| `quality/gate.config.json` | igual | `skillRepo` (de onde a skill veio), branch, pastas de código, extensões, limite de linhas e caminhos dos relatórios (`reports`; em monorepo, um relatório por pacote); `intencao.pastasDocs` e `intencao.exigirCampo`; `spec.exigirCampo`; `correcao.maxRodadas` (rodadas do `babysit-pr`, padrão 3); `desempenho` (desligado; `../testes/references/desempenho.md`); `mergeSempreHumano` (`true`: o robô só avisa) |
| `quality/guard.config.json` | igual | Caminhos protegidos extras (configs do projeto, pastas de e2e), pastas de "só adição" (regressão) e `dominiosPermitidos` (para onde o agente pode usar `curl`; localhost já pode) |
| `quality/collect-metrics.mjs` | igual | Em stack não Node, reescreva lendo os relatórios da stack |
| `quality/ratchet.mjs` | igual | Nada |
| `quality/risk.mjs` | igual | Nada. Precisa do `migracoes.mjs` ao lado: copie os dois juntos, também na atualização |
| `quality/arquitetura.mjs` | igual | Nada. As regras ficam em `docs/adr/regras.json` (na pasta de `intencao.pastasDocs`), uma por ADR; sem o arquivo, ele não faz nada. Há ADR sobre camadas? Ofereça escrever a regra (`../rfc/SKILL.md`, seção 3) |
| `quality/migracoes.mjs` | igual | Nada. Migração numa pasta de nome incomum: `migracoes.pastas` no `gate.config.json`. Sem banco, ele não faz nada |
| `quality/risk-paths.json` | igual | A lista aprovada no passo 4 |
| `.claude/settings.json` | igual | Se já existir, mescle: mantenha o que havia e acrescente `permissions.deny` e o hook |
| `.claude/hooks/guard.mjs` | igual | Nada: os ajustes do projeto vão no `quality/guard.config.json`. No `settings.json`, some este gancho aos da Forja (`trava.mjs`, `trilho.mjs`...), sem tirar nenhum: a trava básica passa a cuidar só do que apaga sem volta |
| `CLAUDE.quality.md` | anexar ao fim do `CLAUDE.md` | Se não houver `CLAUDE.md`, crie com este conteúdo |
| `REVIEW.md` | igual | Regras específicas que surgiram na entrevista |

**Design system:** se a entrevista achou um, rode na raiz do projeto, com os modelos já copiados
(`${CLAUDE_SKILL_DIR}` é a pasta deste arquivo):

```bash
node "${CLAUDE_SKILL_DIR}/scripts/design-system.mjs" --componentes <pasta> --tokens <arquivo>   # --duas-propostas se pediu
```

Ele escreve a regra no `REVIEW.md` e no `CLAUDE.md` e ajusta o `quality/risk-paths.json`. Sem argumento,
procura sozinho (inclusive o `design/tokens.json` da skill `design`). Projeto sem design system fica como está.

Depois, faça o passo 5 da skill `testes` e o da skill `seguranca`, nesta mesma branch, no modo
"dentro do gate": eles instalam `testes.yml`, `seguranca.yml`, o `stryker.config.mjs`, o teste de
autorização, o README de regressão e os blocos do `CLAUDE.md` de cada um, já sem o bloco
`pull_request`. O `quality-gate.yml` depende desses dois arquivos: sem eles, o gate não roda.

Copie também as skills `spec` (bloco 4), `babysit-pr` e `registrar-aprendizado` para `.claude/skills/` se ainda não
estiverem no projeto (vêm no mesmo bloco da Forja: `npx github:MathSMB/forja init --blocos qualidade`). Em
`quality/gate.config.json`, preencha `skillRepo` com o repositório de onde a skill foi instalada.

Placeholders a substituir (procure por `__` depois de copiar; nenhum pode sobrar):

| Placeholder | Exemplo |
| --- | --- |
| `__DEFAULT_BRANCH__` | `main` |
| `__NODE_VERSION__` | `22` |
| `__TYPECHECK_CMD__` | `npx tsc --noEmit` |
| `__LINT_REPORT_CMD__` | `npx eslint . -f json -o reports/eslint.json` |
| `__SRC_DIRS__` | `src` |
| `__ALTO_RISCO_DO_PROJETO__` etc. | Itens da lista aprovada (remova o placeholder da lista) |
| `__REGRAS_DO_PROJETO__` | Regras da entrevista, ou remova a seção |
| `__PASTA_ADR__`, `__PASTA_RFC__` | `docs/adr`, `docs/rfc` (onde o projeto guarda as decisões; se for uma pasta só, use a mesma nos dois e remova a linha repetida) |
| Placeholders de teste e segurança | Estão nos SKILL.md das skills `testes` e `seguranca` |
| `# QG_AUTH` | Com a assinatura do Claude, troque `anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}` por `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}` |

Projeto sem TypeScript: troque o passo de tipagem por `echo "sem tipagem"` e avise que vale a pena
adotar.

**Monorepo (pnpm, workspaces):** um relatório de lint e de cobertura por pacote, listados em
`reports` do `gate.config.json`; testes de regressão numa pasta `regression/` por pacote,
listadas em `apenasAdicao`. Veja `references/stacks.md` (e o de cada skill de verificação).

**Camada de intenção:** leia `references/intencao.md`. O job `intencao` do `quality-gate.yml` e o
workflow `resumo-rfc-adr` usam a IA só quando o PR cita um RFC/ADR; o job `avaliador`, só quando cita
uma spec. Para avaliar com outro modelo, crie a variável `QG_MODELO_AVALIADOR` no repositório. Se o projeto já usa a ONP
(`.spec/`), o passo de audit dela já está no job `estatica`.

Dependências de desenvolvimento: as do gate não existem (os scripts `quality/*.mjs` usam só o
Node). As de teste e segurança estão nas skills `testes` e `seguranca`, e também precisam da
aprovação do passo 4.

## Passo 6. Rodar tudo localmente

Antes de abrir o PR, prove que funciona:

1. Faça o passo 6 das skills `testes` e `seguranca` (testes com cobertura, mutação, teste de
   autorização, Semgrep). Depois rode o lint em modo relatório e o jscpd (ou os equivalentes da
   stack), como o job `estatica` faz.
2. `node quality/collect-metrics.mjs` e confira se `reports/metrics.json` tem todas as métricas.
3. `node quality/ratchet.mjs --init` para criar o baseline. Se não der para instalar as
   dependências localmente (sem acesso ao registro de pacotes, por exemplo), abra o PR sem
   baseline: a catraca reprova mostrando as métricas medidas no CI, no comentário do PR. Crie o
   `quality/baseline.json` com esses números num commit seguinte. Mostre os números ao usuário: eles são
   o ponto de partida, e o gate só deixa melhorar a partir daqui.
4. `node quality/ratchet.mjs` deve passar (nada piorou em relação a si mesmo).
5. Teste o `risk.mjs` com três exemplos da lista aprovada:
   `printf 'modified\tsrc/auth/login.ts\n' | node quality/risk.mjs 10` deve dar `alto`, e assim por
   diante para médio e baixo.
6. Teste o guard:
   `echo '{"tool_name":"Bash","tool_input":{"command":"gh pr merge 1"}}' | node .claude/hooks/guard.mjs; echo $?`
   deve imprimir a mensagem de bloqueio e `2`. Teste também um `Edit` em `.github/x.yml`, um `cat .env` e um `curl https://example.com` (bloqueiam)
   e um `Write` de arquivo novo em `tests/regression/` (libera).
7. Teste o leitor do campo RFC/ADR:
   `PR_BODY="RFC/ADR: docs/adr/0001-x.md" node quality/intencao.mjs` deve dar `status=link`;
   com `RFC/ADR: n/a`, `status=na`. E o da spec:
   `PR_BODY="Spec: n/a" node quality/spec.mjs campo` deve dar `status=na` e `falhar=false`.
8. Confira que os três workflows são YAML válido e que o `quality-gate.yml` aponta para
   `./.github/workflows/testes.yml` e `./.github/workflows/seguranca.yml`, que existem e só têm
   `workflow_call` como gatilho.

Não adicione `reports/` nem `coverage/` ao commit; inclua no `.gitignore` se faltar.

## Passo 7. Labels e PR

```bash
gh label create risco-alto --color B60205 --description "Mexe em área sensível; merge humano" --force
gh label create risco-medio --color FBCA04 --description "Mergeado pelo robô; entra na amostragem" --force
gh label create precisa-humano --color 5319E7 --description "O agente parou; precisa de decisão humana" --force
gh label create bug --color D73A4A --description "Correção de bug; exige teste de regressão" --force
```

Faça commits pequenos e em português, no padrão Conventional Commits (por exemplo
`ci(quality-gate): adiciona workflow do gate`), siga as regras de commit que o projeto já tiver,
faça push da branch e abra o PR com `gh pr create`. No corpo do PR: o que foi instalado, o
baseline inicial, a lista de risco e o checklist pós-instalação do passo 8.

Este PR mexe em `.github/` e `quality/`, então é de alto risco: o robô não faz merge dele (e, na
primeira instalação, o robô nem existe ainda na branch principal). O usuário revisa e faz o merge.

## Passo 8. Depois do merge (entregue como checklist ao usuário)

1. Em Settings › General, ligar "Automatically delete head branches".
2. Em Settings › Actions › General › Workflow permissions, pode deixar o padrão só leitura: cada
   workflow do gate pede no próprio arquivo as permissões que usa (o robô de merge pede
   `contents: write` e `pull-requests: write`).
3. Reiniciar o Claude Code no projeto e aprovar os hooks novos (comando `/hooks`), senão o guard
   não fica ativo.
4. Rodar os PRs de teste de `references/testes-do-gate.md` e confirmar que cada um é barrado.
5. Se o plano do GitHub for pago, ou quando passar a ser: criar uma conta bot para o agente,
   ligar o ruleset da branch principal com o check `decisao` (do workflow `quality-gate`)
   obrigatório e criar o
   `.github/CODEOWNERS` com os caminhos de alto risco.
6. Toda segunda, olhar a issue de amostragem e revisar os PRs sorteados.
7. Para a camada de intenção: criar o secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`
   (`claude setup-token`) e instalar a [Claude GitHub App](https://github.com/apps/claude) no repo
   (o `/install-github-app` faz os dois; recuse os workflows que ele oferece). Sem isso, a
   conferência só avisa que foi pulada.
8. Se o dono for uma organização, criar o secret `GITLEAKS_LICENSE` (licença gratuita do Gitleaks).
9. Nada a criar para o robô de merge: ele usa o `GITHUB_TOKEN`. Mas um merge feito com esse token
   não dispara outros workflows da principal. Se o projeto tiver ou vier a ter a skill `release`,
   o robô reaproveita o GitHub App dela (variável `RELEASE_APP_ID`, secret `RELEASE_APP_KEY`) ou o
   secret `RELEASE_TOKEN`, sem mudar nada no arquivo; o App precisa estar instalado no repositório.
10. Se o GitHub App abre PRs (`issue-para-pr`, incidente, revert), criar a variável `FORJA_ROBO` com o
   nome dele na URL (`github.com/apps/<nome>`): sem ela, a IA do gate recusa PR aberto por robô.

## Passo 9. Relatório final

Termine com um resumo curto: o que foi instalado, o baseline inicial, a lista de risco, as
decisões tomadas por padrão (o que o usuário não respondeu), achados de segurança do teste de
autorização, o link do PR e o checklist do passo 8.

Feche com a pergunta do hábito: **algo nesta instalação aconteceria em outro projeto?** Uma
ferramenta que precisou de ajuste, uma pergunta que faltou, um modelo que não serviu. Liste o que
for geral e proponha rodar `/registrar-aprendizado` para levar à skill.

## Modo atualização

Se o gate já estiver instalado:

1. Compare cada arquivo instalado com o modelo atual em `templates/` (`diff`), e rode o modo
   atualização das skills `testes` e `seguranca`.
   - **Instalação antiga, com testes e segurança dentro do `quality-gate.yml`** (jobs `qualidade`,
     `e2e` e `seguranca` sem `uses:`): migre. Instale `testes.yml` e `seguranca.yml` com os mesmos
     comandos e limites que estavam no gate, troque o `quality-gate.yml` pelo modelo novo e mova o
     ruleset (se houver) do check antigo para o check `decisao`.
2. Mostre ao usuário o que mudou nos modelos e pergunte o que aplicar.
3. Nunca sobrescreva `quality/baseline.json`, `quality/risk-paths.json`, `REVIEW.md` nem o bloco
   do `CLAUDE.md` sem confirmação: eles têm decisões do projeto.
4. Abra um PR `chore/quality-gate-atualizacao` com as mudanças aprovadas.
