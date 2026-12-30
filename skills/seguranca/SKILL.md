---
name: seguranca
description: Instala num repositório do GitHub as verificações de segurança que rodam em todo PR (segredos e .env, pacotes maliciosos ou adulterados, dependências vulneráveis, Semgrep, workflows do GitHub inseguros e teste de que toda rota exige login). Funciona sozinha ou como parte do quality gate. Use quando pedirem para configurar, cobrar ou atualizar a segurança no CI de um projeto.
---

# Instalar as verificações de segurança num projeto

Você vai instalar um workflow `seguranca` que roda em todo PR e reprova quando aparece segredo no
código ou um `.env` no git, pacote malicioso ou adulterado, dependência com vulnerabilidade
crítica, padrão perigoso novo, workflow do GitHub inseguro ou rota da API sem proteção.

Os modelos estão em `templates/`, ao lado deste SKILL.md. As referências estão em `references/`.
Leia cada referência no passo que a cita, não antes.

Fale com o usuário em português, de forma simples. Ele pode ser júnior: explique o porquê das
decisões em uma frase quando ajudar.

## As três peças

Esta skill é uma das três peças do quality gate. Cada uma funciona sozinha:

| Skill | Faz | Sozinha |
| --- | --- | --- |
| `testes` | Verifica os testes | Workflow `testes` em todo PR |
| `seguranca` (esta) | Verifica a segurança | Workflow `seguranca` em todo PR |
| `setup-quality-gate` | Junta os resultados e decide: barra, faz merge pelo risco ou pede revisão | Chama as outras duas |

Descubra em qual modo está:

- **Sozinha:** o projeto não tem `quality/gate.config.json`. Siga todos os passos abaixo.
- **Dentro do gate:** o projeto já tem o gate, ou quem chamou esta skill foi a
  `setup-quality-gate`. Faça só os passos 2, 3 (as perguntas entram na entrevista do gate), 5 e 6,
  na branch do gate, e devolva o controle. O workflow fica sem o bloco `pull_request` (veja o
  passo 5).

## O que é verificado

**1. Segredos**

| Verificação | O que pega | Reprova quando |
| --- | --- | --- |
| `.env` fora do repositório | Arquivo `.env` commitado, `.gitignore` sem `.env` | Achar `.env`, `.env.local`, `.env.production`... no git (o `.env.exemplo` pode) |
| Gitleaks | Senha, chave de API ou token no código e no histórico | Encontrar um segredo |

**2. Cadeia de pacotes** (código malicioso que entra sem ninguém escrever)

| Verificação | O que pega | Reprova quando |
| --- | --- | --- |
| `npm ci --ignore-scripts` | Lockfile que não bate com o `package.json`; e o CI não roda script de instalação de ninguém | Lockfile divergente |
| lockfile-lint | Lockfile apontando para outro servidor, sem HTTPS ou sem hash | Qualquer pacote fora do registro oficial |
| `npm audit signatures` | Pacote adulterado entre o autor e o registro | Assinatura ou procedência inválida |
| OSV-Scanner | Pacote **malicioso** conhecido (base da OpenSSF, avisos `MAL-`) | Encontrar um |
| `pacotes-novos.mjs` | Pacote novo no PR com script de instalação, versão publicada há menos de 3 dias, nome a uma letra de um que o projeto já usa | Script de instalação fora da lista permitida ou versão recém-publicada (nome parecido só avisa) |
| `npm audit` | Pacote com vulnerabilidade conhecida | Crítica (alta só avisa) |
| Dependabot | Atualiza actions e pacotes, esperando alguns dias depois de cada versão sair | Não reprova: abre PR |

**3. Código**

| Verificação | O que pega | Reprova quando |
| --- | --- | --- |
| Semgrep | SQL injection, XSS, `eval`, criptografia fraca, entrada sem validação | Achado **novo** em relação à branch principal |

**4. Workflows do GitHub**

| Verificação | O que pega | Reprova quando |
| --- | --- | --- |
| zizmor | Action não fixada por SHA, permissão demais, `pull_request_target` e `workflow_run` perigosos, texto do PR virando comando, token salvo no runner | Achado alto num workflow que o PR criou ou mudou |

Os próprios workflows instalados já seguem essas regras: actions fixadas por SHA, permissões
mínimas por job e `persist-credentials: false`.

**IA nos workflows (prompt injection).** O zizmor não vê isto: ao analisar o projeto, procure
`claude-code-action` (ou outra IA) em `.github/workflows/` e confira, mostrando ao usuário o que falhar:

- o job da IA só tem `contents: read` (mais `pull-requests: write`, se comentar no PR); quem abre issue,
  PR ou faz push é outro job, sem IA, que confere o que ela escreveu;
- `github_token: ${{ github.token }}` na action (sem ele, ela pega um token com escrita) e nada de `id-token: write`;
- `--allowedTools` sem `Bash` aberto, `curl`, `git:*` nem `gh:*`; `WebFetch` e `WebSearch` proibidos;
- nenhum segredo além da chave da IA no passo dela;
- título, corpo, comentário e log não entram direto em `prompt:`; vão num arquivo, cercados como dado;
- o gatilho só vale para quem tem permissão de escrita (issue e comentário qualquer pessoa cria).

Os workflows de IA da Forja (gate e observabilidade) já seguem isso.

**5. Acesso**

| Verificação | O que pega | Reprova quando |
| --- | --- | --- |
| Teste de autorização | Rota da API sem proteção | Rota responde sem token |
| Revisão por IA (opcional, desligada) | Falha de lógica que regra fixa não vê | Configurável |

O Semgrep usa `--baseline-commit`: num projeto antigo cheio de achados, o PR só reprova pelo que ele
introduziu. Pelo mesmo motivo, o zizmor e o `pacotes-novos.mjs` só olham o que o PR mudou.

## Regras desta instalação

- Não instale nada antes do passo 5. Os passos 1 a 4 só leem o projeto e conversam.
- Toda pergunta que você puder responder lendo o projeto, responda sozinho e mostre para o
  usuário confirmar.
- Dependência nova (devDependencies) precisa de aprovação explícita do usuário.
- Sozinha, trabalhe numa branch `chore/seguranca`. Nunca na branch principal, e nunca faça merge do PR.
- Se achar um segredo de verdade no código durante a análise, pare e mostre ao usuário antes de
  qualquer outra coisa: tirar do código não basta, a credencial precisa ser trocada.

## Passo 1. Pré-condições (só no modo sozinha)

```bash
git rev-parse --is-inside-work-tree
git remote -v
gh auth status
gh repo view --json nameWithOwner,defaultBranchRef,owner
git status --porcelain
```

Sem repositório git, sem remoto no GitHub ou sem `gh` autenticado: pare e diga o que falta. Se o
dono for uma organização, avise que o Gitleaks pede uma licença gratuita (secret `GITLEAKS_LICENSE`).

## Passo 2. Analisar o projeto

1. Stack e gerenciador de pacotes (define a auditoria de dependências e as regras do Semgrep).
2. Framework web (Express, Fastify, NestJS, Spring, FastAPI...), onde as rotas são declaradas e
   como a autenticação é aplicada. Sem API, não há teste de autorização.
3. Rotas que parecem públicas de propósito (login, cadastro, health check).
4. Rode uma vez, localmente se der: `npm audit --audit-level=high`, `gitleaks detect`,
   `semgrep scan` com as regras da stack e `zizmor .github/workflows`. Anote os números: são o
   ponto de partida.
5. `.env`: `git ls-files | grep -E '(^|/)\.env'` (algum commitado?), `git check-ignore .env` (o
   `.gitignore` cobre?) e se existe um `.env.exemplo` só com nomes e valores falsos. Se achar `.env`
   no git, pare e mostre ao usuário: as credenciais dele vazaram e precisam ser trocadas.
6. Pacotes com script de instalação que o projeto já usa: `grep -B2 '"hasInstallScript": true'
   package-lock.json`. Eles vão para a lista permitida, com o usuário confirmando um por um.
7. Workflows com IA: a lista de "IA nos workflows (prompt injection)", acima.
8. CI existente em `.github/workflows/`. Não apague nada.

Mostre um resumo curto (no máximo 8 linhas), com os achados que já existem.

## Passo 3. Perguntas

Leia `references/perguntas.md` e faça só as que a análise não respondeu, sempre com uma proposta
pronta. Dentro do gate, essas perguntas entram na entrevista dele.

## Passo 4. Proposta (só no modo sozinha)

Mostre as rotas públicas propostas, as regras do Semgrep, se a revisão por IA fica desligada, os
arquivos que serão criados e as dependências novas. Espere a aprovação.

## Passo 5. Instalar

Sozinha: `git checkout -b chore/seguranca`. Dentro do gate: na branch do gate.

| Modelo | Destino | O que adaptar |
| --- | --- | --- |
| `.github/workflows/seguranca.yml` | igual | Placeholders; comandos da stack (`references/stacks.md`). Dentro do gate, apague do `QG_SOZINHA_INICIO` ao `QG_SOZINHA_FIM` |
| `.github/seguranca/pacotes.mjs` | igual | Nada. Acha sozinho as pastas de npm e os arquivos de Maven, Gradle, Python e Go |
| `.github/seguranca/pacotes-novos.mjs` | igual | Nada. Confere só npm, em todas as pastas; as outras stacks ainda não têm essa conferência |
| `.github/seguranca/pacotes-permitidos.json` | igual | Pacotes com script de instalação que o usuário aprovou no passo 4 |
| `.github/dependabot.yml` | igual | Se já existir, mescle. Um bloco por pasta e por ecossistema (`npm`, `maven`, `gradle`); apague o que não houver |
| `tests/authz/rotas-protegidas.test.ts` | igual, na pasta de testes do projeto | Framework, importação do app, rotas públicas. Projeto sem API: não instale |
| `CLAUDE.seguranca.md` | anexar ao fim do `CLAUDE.md` (e do `AGENTS.md`, se existir) | Se não houver, crie com este conteúdo |

Placeholders (procure por `__` depois de copiar; nenhum pode sobrar):

| Placeholder | Exemplo |
| --- | --- |
| `__DEFAULT_BRANCH__` | `main` |
| `__NODE_VERSION__` | `22` |
| `__SEMGREP_CONFIGS__` | `--config p/typescript --config p/javascript --config p/nodejs` |
| `__AUTHZ_TEST_CMD__` | `npx jest tests/authz`, `npx vitest run tests/authz` ou `./mvnw -B test -Dtest=RotasProtegidasTest` |
| `__AUTHZ_FILES__` | `tests/authz/**`, ou `**/RotasProtegidasTest.java` em Java |
| `__JAVA_VERSION__` | `21`. Projeto sem Java: apague o passo inteiro |
| `__APP_IMPORT_PATH__`, `__ROTAS_PUBLICAS__` | `../../src/app`, `'GET /health', 'POST /login'` |

**`.env`:** garanta que o `.gitignore` tem `.env` e `.env.*` com `!.env.exemplo`, e que existe um
`.env.exemplo` com todas as variáveis e valores falsos (`API_KEY=troque-aqui`). Crie o que faltar.

**Actions fixadas por SHA:** os modelos já vêm fixados. Se o projeto tiver outros workflows, rode
`zizmor --fix=all .github/workflows` (precisa de `GH_TOKEN`) ou fixe à mão com
`git ls-remote https://github.com/<dono>/<action> refs/tags/<versão>^{}`, mantendo a versão no
comentário. O Dependabot mantém as fixações atualizadas.

O CI instala com `--ignore-scripts`. Se o teste de autorização precisar de um pacote nativo
compilado, rode `npm rebuild <pacote>` antes dele, só para pacotes da lista permitida.

O teste de autorização também roda na suíte normal de testes; no workflow de segurança ele aparece
com nome próprio, para a falha ficar clara.

Dependências de desenvolvimento (Node), só depois da aprovação: `supertest` e `@types/supertest`
para o teste de autorização. Outras stacks: `references/stacks.md`.

## Passo 6. Validar localmente

0. Rode `node .github/seguranca/pacotes.mjs achar`: a lista tem que trazer **todas** as pastas de dependências. Faltou uma, ou
   apareceu aviso de Gradle sem lockfile? Resolva agora: o que não está na lista não é conferido.
1. Rode o teste de autorização. Se ele falhar porque uma rota está realmente aberta, isso é um
   achado de segurança: mostre ao usuário antes de seguir.
2. Rode o Semgrep com `--baseline-commit origin/<branch>` e confira que ele não reprova pelo que já
   existia.
3. `npm audit --audit-level=critical`: se reprovar hoje, mostre ao usuário. Ou ele atualiza o
   pacote antes, ou o workflow vai barrar todo PR até isso ser resolvido.
4. Em cada pasta de npm, rode `npx lockfile-lint --path package-lock.json --type npm --allowed-hosts npm --validate-https --validate-integrity`.
5. Rode `node .github/seguranca/pacotes-novos.mjs <branch>` depois de instalar um pacote qualquer
   numa branch de teste: ele deve listar o pacote.
6. Rode `zizmor --min-severity high .github/workflows`: os workflows instalados não podem ter achado.
7. Valide o YAML (`python3 -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" .github/workflows/seguranca.yml`)
   e, se tiver, o `actionlint`.

## Passo 7. PR (só no modo sozinha)

Commits pequenos em português (Conventional Commits, por exemplo `ci(seguranca): adiciona workflow
de segurança`), seguindo as regras de commit do projeto. Push e PR com o que foi instalado, as rotas
públicas e os achados que já existiam. O usuário revisa e faz o merge.

Depois do merge, diga ao usuário:

1. Se o dono for organização, criar o secret `GITLEAKS_LICENSE` (licença gratuita no site do Gitleaks).
2. Em Settings › Security: ligar Dependabot alerts e, se disponível no plano, secret scanning com
   push protection (barra o segredo antes mesmo do push).
3. Em Settings › Actions › General: deixar o token dos workflows só com leitura por padrão
   ("Read repository contents"). Os workflows instalados pedem sozinhos o que usam.
4. Se o plano do GitHub permitir, marcar o check `seguranca` como obrigatório no ruleset.
5. Sem o gate, nada impede o agente de mudar a lista de rotas públicas ou o workflow. Para travar
   isso e ter merge automático por risco, instale o gate (`/setup-quality-gate`): ele reaproveita
   esta instalação.

## Se o Gitleaks achar um segredo, ou um `.env` estiver no git

Tirar do código não basta, porque ele continua no histórico do git. Troque a credencial vazada (gere
uma chave nova) e só depois corrija o PR.

## Se aparecer um pacote malicioso

1. Não rode `npm install` de novo nessa branch.
2. Tire o pacote do `package.json` e do lockfile.
3. Considere comprometida qualquer máquina que instalou a versão (inclusive o CI, se rodou sem
   `--ignore-scripts`): troque tokens do npm, do GitHub e da nuvem que estavam nela.
4. Avise o usuário antes de qualquer outra coisa.

## Modo atualização

Se `.github/workflows/seguranca.yml` já existir: compare com o modelo atual (`diff`), mostre o que
mudou, aplique só o que o usuário aprovar e mantenha as regras e rotas do projeto. Dentro do gate, o
bloco `pull_request` continua apagado.
