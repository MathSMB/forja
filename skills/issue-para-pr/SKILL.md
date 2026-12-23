---
name: issue-para-pr
description: Instala no repositório o fluxo em que uma label na issue (forja:fazer) faz a IA triar, escrever a RFC ou a spec quando precisa, codar, abrir o PR e corrigir até o quality gate ficar verde, com limite de rodadas e de custo. Use quando pedirem para transformar issue em PR sozinho, desenvolver pela issue, ou para configurar ou atualizar esse fluxo.
---

# Instalar o fluxo issue → PR

Você vai instalar um workflow. Depois disso, quem usa é a pessoa, pelo GitHub: abre a issue, põe a label
`forja:fazer` e acompanha pelos comentários. Fale em português, de forma simples.

## Como funciona

```text
issue + label forja:fazer (só de quem tem escrita)
  → triagem ─ pequena ───────────────→ código → PR com Closes #N → gate ─ verde → robô de merge por risco
            ├ funcionalidade nova → PR só da spec ─ você faz o merge ─┘        └ vermelho → corrige (até o limite)
            ├ grande ou alto risco → PR só da RFC ─ você faz o merge ─┘
            └ dúvida ou limite estourado → label forja:bloqueada + comentário dizendo o que falta
```

Issue é texto de fora, e em repositório público qualquer um abre. Por isso a IA roda sem rede, sem segredo
e só com leitura; os scripts de `.github/scripts/issue-para-pr.mjs` decidem, conferem e publicam. A mudança
inteira é recusada se tocar no gate, em dependências ou em alto risco sem RFC aprovada. Se o texto da issue
mudar depois da label, o fluxo para e pede a label de novo.

A IA não executa o código no CI (seria rodar código novo perto de credencial). Quem roda os testes é o gate,
e o resultado volta para ela.

## Passo 1. Conferir

- O quality gate está instalado e atualizado: existem `quality/gate.config.json`, `quality/saida-segura.mjs`,
  `quality/risk-paths.json` e `.github/workflows/quality-gate.yml`. Senão, `/setup-quality-gate` antes.
- Existe um token que dispara o gate: variável `RELEASE_APP_ID` com o secret `RELEASE_APP_KEY` (o GitHub App
  da skill `release`), ou o secret `RELEASE_TOKEN`. Com o token padrão, o PR abre e o gate não roda. O App
  precisa de: Actions (leitura), Contents, Issues e Pull requests (escrita). Um App criado só para a release
  não tem Actions: peça para acrescentar e aceitar a permissão nova na instalação.
- Existe o secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`.
- As skills `rfc`, `spec` e `babysit-pr` estão em `.claude/skills/` do repositório: a IA do CI lê os roteiros delas.

Mostre o que falta. Dá para instalar sem os tokens: o fluxo avisa na própria issue.

## Passo 2. Perguntar (uma rodada, com recomendação)

1. **O robô pode fazer o merge de risco baixo e médio?** Recomende sim depois de algumas issues; para
   começar, `mergeSempreHumano: true`, em que a IA só escreve e todo merge é da pessoa.
2. **Limite de custo por issue?** Recomende US$ 5 (`issueParaPr.custoMaximoUsd`). Com a assinatura, o valor
   é uma estimativa do que custaria na API, e serve igual como freio.
3. **Limite de correções?** Recomende 3 (`correcao.maxRodadas`, o mesmo do `babysit-pr`).

## Passo 3. Instalar

Na branch `chore/issue-para-pr`, copie de `templates/` (ao lado deste arquivo), respeitando as pastas:

| Modelo | O que adaptar |
| --- | --- |
| `.github/workflows/issue-para-pr.yml` | Com a assinatura do Claude, as duas linhas `# QG_AUTH` |
| `.github/scripts/issue-para-pr.mjs` | Nada |
| `.claude/skills/implementar-issue/SKILL.md` | Nada |

Em `quality/gate.config.json`, grave as respostas do passo 2. Se o guard bloquear a escrita nesses caminhos,
ele está certo: peça para a pessoa rodar a instalação sem os hooks ou aplicar os arquivos.

```bash
gh label create "forja:fazer" --color 1D76DB --description "A IA pode começar esta issue" --force
gh label create "forja:fazendo" --color FBCA04 --description "A IA está trabalhando nesta issue" --force
gh label create "forja:bloqueada" --color B60205 --description "A IA parou e precisa de você" --force
```

Com o GitHub App, crie a variável que deixa a IA do gate avaliar PR aberto por ele (o nome é o da URL
`github.com/apps/<nome>`): `gh variable set FORJA_ROBO --body "<nome>"`.

Confira o YAML e `node --check .github/scripts/issue-para-pr.mjs`, e abra o PR. É alto risco: quem faz o merge é
a pessoa, e o fluxo só vale depois disso.

## Passo 4. Provar

Depois do merge, peça para a pessoa abrir uma issue pequena de verdade (um texto errado na tela) e pôr a
label. Acompanhe os comentários até o merge. Depois, uma issue vaga de propósito: ela deve parar com perguntas.

## Atualizar

Se os arquivos já existem, compare com os modelos (`diff`), mostre o que mudou e aplique o que for aprovado.
Mantenha os limites do projeto.

## Ao terminar

Diga: o PR, os limites escolhidos, o que falta configurar e como usar (abrir issue, pôr a label, olhar os
comentários, repor a label quando parar).
