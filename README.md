# Forja

Kit de skills de desenvolvimento. Um comando instala tudo, ou só os blocos que você quiser, em
qualquer projeto. Não é plugin e não depende de uma IA só: funciona nas ferramentas que leem `SKILL.md`.

**O que cada skill faz, com fluxo e exemplo: [docs/README.md](docs/README.md).** Comece por lá
(pessoa ou IA) para escolher a skill certa.

![Forja: da ideia até a produção](docs/forja-fluxo.png)

## Blocos

| # | Bloco | Skills | O que faz |
|---|---|---|---|
| 1 | Quality gate | as do [quality-gate-skill](https://github.com/MathSMB/quality-gate-skill) | Julga o PR e faz o merge por risco |
| 2 | Observabilidade | `observabilidade` | Métricas de PR, incidentes e postmortem, Grafana, Prometheus e Loki |
| 3 | Painel | `observabilidade painel` | Painel em React, publicado no GitHub Pages do projeto |
| 4 | Documentação e decisão | `brainstorm`, `grill`, `rfc`, `features` | Do mercado à decisão registrada |
| 5 | Rotina | `commit`, `gravar-demo`, `alerta-de-uso` | Commit e PR, prints e vídeo de cada PR que mexe em tela, memória antes do limite acabar |
| 6 | Orquestração | `orquestrar-ias` | Divide a tarefa entre Claude, Codex e Gemini |
| 7 | Entrega | `release`, `deploy` | Versão e CHANGELOG a cada merge; preview por PR, deploy em etapas e rollback automático |

O bloco 1 é baixado do repositório dele na hora da instalação, então vem sempre a versão atual da
`main`. Precisa de Node 18+, `git` e internet. Os outros vêm dentro do kit. O painel mora dentro da skill
`observabilidade`, por isso os blocos 2 e 3 instalam a mesma pasta.

## Como o bloco 4 se encaixa

```text
brainstorm: grill curto (o que você quer) → pesquisa → relatório → grill curto (o que escolhe)
rfc:        grill completo (todas as decisões) → PRD → RFC → ADR → issues
```

Pesquisa descobre fatos; o grill tira as decisões. Ele é uma skill só, usada pelas outras duas, e
também funciona sozinho com `/grill`.

## Como commit, gate e release se encaixam

```text
commit:   título do PR em Conventional Commits (feat, fix, feat!)
gate:     julga o PR e faz o merge por squash, então o título vira o commit na principal
release:  lê esses commits, sobe a versão, escreve o CHANGELOG e cria a tag e a release
```

A `release` usa o [release-please](https://github.com/googleapis/release-please). O porquê está em
`skills/release/references/ferramentas.md`.

## Como release e deploy se encaixam

```text
PR aberto:  deploy-preview sobe o PR num ambiente próprio e comenta a URL
tag nova:   release dispara o deploy → homologação → aprovação (opcional) → produção 10% → 50% → 100%
problema:   etapa que falha, ou alerta do Grafana logo depois do deploy → volta para a última versão boa
```

O `/deploy` começa com uma entrevista no estilo da `grill`: onde o projeto roda, como sobe hoje,
quais ambientes e o que fazer com dados sensíveis. Só depois gera o CD. Tudo o que é da hospedagem
fica em `deploy/provedor.sh` (prontos: VPS com Docker, Vercel, Fly.io e Cloud Run; as outras pelo
modelo), então os workflows são os mesmos em qualquer projeto.

## Usar

```bash
npx github:MathSMB/forja init                          # pergunta o que instalar e onde
npx github:MathSMB/forja init --tudo                   # todos os blocos, neste projeto
npx github:MathSMB/forja init --blocos 4,5 --global    # só esses, no computador inteiro
npx github:MathSMB/forja init --tudo --simular         # mostra o que faria
npx github:MathSMB/forja listar
```

Skill que já existe com conteúdo diferente não é tocada; `--forcar` troca. No fim, o `init` mostra o
que fica com você (secrets, Pages, Docker).

## Onde instala

| Pasta | Quem lê |
|---|---|
| `.claude/skills` | Claude Code |
| `.agents/skills` | [Codex](https://developers.openai.com/codex/skills), [Gemini CLI](https://geminicli.com/docs/cli/skills/), [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills) e outras |

Com `--global`, as mesmas pastas dentro da sua pasta de usuário. Use `--ia claude` ou `--ia agents`
para instalar em uma só.

## Mexer no kit

Cada skill fica em `skills/<nome>/` e os blocos em `catalogo.json`. Arquivos `.gitignore` dentro das
skills ficam como `_gitignore`, porque o npm os descarta do pacote; o instalador devolve o nome.
Testes: `npm test`.

Skill nova, no mesmo PR: página em `docs/skills/` (copie o `_modelo.md`), linha no índice, imagem
do fluxo dela (`skills/<nome>/fluxo.html`) e a skill na imagem geral (`docs/fluxo/forja.html`).
`node docs/fluxo/gerar.mjs` refaz os PNGs. O passo a passo está no fim de [docs/README.md](docs/README.md).

## Licença e créditos

[MIT](LICENSE). A `grill` é adaptada de [mattpocock/skills](https://github.com/mattpocock/skills) (MIT).
