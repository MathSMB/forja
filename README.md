# Forja

Kit de skills de desenvolvimento. Um comando instala tudo, ou só os blocos que você quiser, em
qualquer projeto. Não é plugin e não depende de uma IA só: funciona nas ferramentas que leem `SKILL.md`.

**O que cada skill faz, com fluxo e exemplo: [docs/README.md](docs/README.md).** Comece por lá
(pessoa ou IA) para escolher a skill certa.

![Forja: da ideia até a produção](docs/forja-fluxo.png)

## Blocos

| # | Bloco | Skills | O que faz |
|---|---|---|---|
| 1 | Quality gate | `setup-quality-gate`, `testes`, `seguranca`, `babysit-pr`, `issue-para-pr`, `registrar-aprendizado` | Leva a issue até o PR, verifica, decide e faz o merge por risco |
| 2 | Observabilidade | `observabilidade` | Métricas de PR, incidentes e postmortem, Grafana, Prometheus e Loki |
| 3 | Painel | `observabilidade painel` | Painel em React, publicado no GitHub Pages do projeto |
| 4 | Documentação e decisão | `forja`, `brainstorm`, `grill`, `rfc`, `design`, `spec`, `features`, `regras-de-negocio`, `registrar-aprendizado` | A `forja` conduz do pedido ao PR, sem pular etapa. Do mercado à decisão registrada, com as regras do negócio num lugar só |
| 5 | Rotina | `commit`, `gravar-demo`, `alerta-de-uso`, `registrar-aprendizado`, `analise`, `tempo` | Commit e PR, prints e vídeo de cada PR que mexe em tela, memória antes do limite acabar, diário do que a Forja não cobriu, análise de projeto pronto ou em andamento, IA trabalhando sozinha por horas |
| 6 | Orquestração | `orquestrar-ias` | Divide a tarefa entre Claude, Codex e Gemini |
| 7 | Entrega | `release`, `deploy` | Versão e CHANGELOG a cada merge; preview por PR, deploy em etapas e rollback automático |

Todos os blocos vêm dentro do kit, na mesma versão; precisa só de Node 18+. O painel mora dentro da
skill `observabilidade`, por isso os blocos 2 e 3 instalam a mesma pasta.

## Como o bloco 1 se divide

| Skill | Papel | Funciona sem o gate? |
| --- | --- | --- |
| `testes` | Verifica os testes (cobertura, linhas novas, regressão, mutação, ponta a ponta) e abre issue para teste instável | Sim, como workflow `testes` |
| `seguranca` | Verifica a segurança (segredos e `.env`, pacotes maliciosos, dependências, Semgrep, workflows do GitHub, rotas sem login) | Sim, como workflow `seguranca` |
| `setup-quality-gate` | Junta as verificações com a estática, a catraca e a conferência do RFC/ADR, e decide | Não: usa as outras duas |
| `babysit-pr` | Cuida de um PR até o gate ficar verde, sem fazer merge | Precisa do gate |
| `issue-para-pr` | Uma label na issue dispara triagem, documento, código, PR e correções | Precisa do gate |
| `registrar-aprendizado` | Diário do que as skills não cobriram; leva o que vale para o projeto ou para a Forja | Sim, e também vem no bloco 5 |

O relatório de cada funcionalidade está em [docs/quality-gate/RELATORIO.md](docs/quality-gate/RELATORIO.md)
e o histórico do que os projetos ensinaram em [docs/quality-gate/APRENDIZADOS.md](docs/quality-gate/APRENDIZADOS.md).
O gate morava antes no repositório `quality-gate-skill`; agora tudo fica aqui.

## Como o bloco 4 se encaixa

```text
brainstorm: grill curto (o que você quer) → pesquisa → relatório → grill curto (o que escolhe)
rfc:        grill completo (todas as decisões) → PRD → RFC → ADR → issues
design:     5 direções visuais → você escolhe → ADR + tokens + design system (se houver tela)
spec:       uma funcionalidade → proposta + cenários (contrato) + tarefas → você aprova → código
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

Com o bloco 1, 4 ou 5, o `init` também liga o **diário da Forja** no projeto: cria `docs/forja/diario.md`, põe uma
regra no `CLAUDE.md` e no `AGENTS.md` e um gancho em `.claude/settings.json`, sem apagar o que já existe neles.
`--sem-diario` deixa de fora; com `--global` ele não é ligado. O bloco 5 liga também as travas da [tempo](docs/skills/tempo.md),
que ficam quietas até um turno começar (`--sem-tempo` deixa de fora). Veja [registrar-aprendizado](docs/skills/registrar-aprendizado.md).

Cada projeto fica com uma **cópia** das skills. Depois de 30 dias, ao abrir uma sessão do Claude Code, a Forja consulta
se saiu versão nova e pergunta se você quer atualizar; aceitou, troca tudo (`--sem-aviso` desliga). Projeto instalado
antes de existir esse aviso precisa rodar o `init --forcar` mais uma vez.

Os mesmos blocos ligam a **trava contra comando que apaga sem volta** (`rm -rf` do que não está no git, `DROP TABLE`,
`git reset --hard` com trabalho solto...). Enquanto não há quality gate, ela também impede ler o `.env`, push forçado e push
direto na principal. Se for mesmo para apagar, responda "libera apagar". `--sem-trava` deixa de fora.

O bloco 4 liga a **condução por etapas**: ganchos e uma instrução que fazem todo pedido passar pela skill
[forja](docs/skills/forja.md), com o caminho escolhido pelo risco (`--sem-trilho` deixa de fora). Vale a partir da sessão seguinte.

O bloco 4 também liga o **registro de regras de negócio**: uma instrução no `CLAUDE.md` e no `AGENTS.md` para a IA consultar e
registrar sempre, e um aviso ao abrir PR (`--sem-regras` deixa de fora). Veja [regras-de-negocio](docs/skills/regras-de-negocio.md).

No fim, o `init` diz o que **já funciona sozinho** e o que **ainda está desligado**, com o que pedir para ligar cada parte.
Instalar a skill de segurança, por exemplo, não liga a segurança no GitHub.

Skill que já existe com conteúdo diferente não é tocada; `--forcar` troca. No fim, o `init` mostra o
que fica com você (secrets, Pages, Docker).

## Onde instala

| Pasta | Quem lê |
|---|---|
| `.claude/skills` | Claude Code |
| `.agents/skills` | [Codex](https://developers.openai.com/codex/skills), [Gemini CLI](https://geminicli.com/docs/cli/skills/), [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills) e outras |

No **Antigravity** (o Gemini de conta pessoal), a trava contra comando que apaga e a condução por etapas também ligam, em
`.agents/hooks.json`. Abra a pasta do projeto e confie nela quando ele perguntar. Diário, `tempo` e aviso de versão usam ganchos
só do Claude Code.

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
