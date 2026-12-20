---
name: seguranca
description: Instala num repositório do GitHub as verificações de segurança que rodam em todo PR (segredos no código com Gitleaks, dependências vulneráveis, Semgrep só com achados novos e teste de que toda rota exige login). Funciona sozinha ou como parte do quality gate. Use quando pedirem para configurar, cobrar ou atualizar a segurança no CI de um projeto.
---

# Instalar as verificações de segurança num projeto

Você vai instalar um workflow `seguranca` que roda em todo PR e reprova quando aparece segredo no
código, dependência com vulnerabilidade crítica, padrão perigoso novo ou rota da API sem proteção.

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

| Ferramenta | O que pega | Reprova quando | Custo |
| --- | --- | --- | --- |
| Gitleaks | Senha, chave de API ou token no código | Encontrar um segredo | Grátis em conta pessoal; organização pede licença gratuita |
| `npm audit` | Pacote com vulnerabilidade conhecida | Vulnerabilidade crítica (alta só avisa) | Grátis |
| Semgrep | SQL injection, XSS, `eval`, criptografia fraca, entrada sem validação | Achado **novo** em relação à branch principal | Grátis (versão comunitária) |
| Teste de autorização | Rota da API sem proteção | Rota responde sem token | Grátis |
| Revisão por IA (opcional, desligada) | Falha de lógica que regra fixa não vê | Configurável | Usa a chave de API do usuário |

O Semgrep usa `--baseline-commit`: num projeto antigo cheio de achados, o PR só reprova pelo que ele
introduziu.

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
4. Rode uma vez, localmente se der: `npm audit --audit-level=high`, `gitleaks detect` e
   `semgrep scan` com as regras da stack. Anote os números: são o ponto de partida.
5. CI existente em `.github/workflows/`. Não apague nada.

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
| `tests/authz/rotas-protegidas.test.ts` | igual, na pasta de testes do projeto | Framework, importação do app, rotas públicas. Projeto sem API: não instale |
| `CLAUDE.seguranca.md` | anexar ao fim do `CLAUDE.md` (e do `AGENTS.md`, se existir) | Se não houver, crie com este conteúdo |

Placeholders (procure por `__` depois de copiar; nenhum pode sobrar):

| Placeholder | Exemplo |
| --- | --- |
| `__DEFAULT_BRANCH__` | `main` |
| `__NODE_VERSION__` | `22` |
| `__SEMGREP_CONFIGS__` | `--config p/typescript --config p/javascript --config p/nodejs` |
| `__AUTHZ_TEST_CMD__` | `npx jest tests/authz` (ou `npx vitest run tests/authz`) |
| `__APP_IMPORT_PATH__`, `__ROTAS_PUBLICAS__` | `../../src/app`, `'GET /health', 'POST /login'` |

O teste de autorização também roda na suíte normal de testes; no workflow de segurança ele aparece
com nome próprio, para a falha ficar clara.

Dependências de desenvolvimento (Node), só depois da aprovação: `supertest` e `@types/supertest`
para o teste de autorização. Outras stacks: `references/stacks.md`.

## Passo 6. Validar localmente

1. Rode o teste de autorização. Se ele falhar porque uma rota está realmente aberta, isso é um
   achado de segurança: mostre ao usuário antes de seguir.
2. Rode o Semgrep com `--baseline-commit origin/<branch>` e confira que ele não reprova pelo que já
   existia.
3. `npm audit --audit-level=critical`: se reprovar hoje, mostre ao usuário. Ou ele atualiza o
   pacote antes, ou o workflow vai barrar todo PR até isso ser resolvido.
4. Valide o YAML (`python3 -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" .github/workflows/seguranca.yml`).

## Passo 7. PR (só no modo sozinha)

Commits pequenos em português (Conventional Commits, por exemplo `ci(seguranca): adiciona workflow
de segurança`), seguindo as regras de commit do projeto. Push e PR com o que foi instalado, as rotas
públicas e os achados que já existiam. O usuário revisa e faz o merge.

Depois do merge, diga ao usuário:

1. Se o dono for organização, criar o secret `GITLEAKS_LICENSE` (licença gratuita no site do Gitleaks).
2. Se o plano do GitHub permitir, marcar o check `seguranca` como obrigatório no ruleset.
3. Sem o gate, nada impede o agente de mudar a lista de rotas públicas ou o workflow. Para travar
   isso e ter merge automático por risco, instale o gate (`/setup-quality-gate`): ele reaproveita
   esta instalação.

## Se o Gitleaks achar um segredo

Tirar do código não basta, porque ele continua no histórico do git. Troque a credencial vazada (gere
uma chave nova) e só depois corrija o PR.

## Modo atualização

Se `.github/workflows/seguranca.yml` já existir: compare com o modelo atual (`diff`), mostre o que
mudou, aplique só o que o usuário aprovar e mantenha as regras e rotas do projeto. Dentro do gate, o
bloco `pull_request` continua apagado.
