# Forja

Kit de skills de desenvolvimento. Um comando instala tudo, ou só os blocos que você quiser, em
qualquer projeto. Não é plugin e não depende de uma IA só: funciona nas ferramentas que leem `SKILL.md`.

## Blocos

| # | Bloco | Skills | O que faz |
|---|---|---|---|
| 1 | Quality gate | `setup-quality-gate`, `testes`, `seguranca`, `babysit-pr`, `registrar-aprendizado` | Verifica o PR, decide e faz o merge por risco |
| 2 | Observabilidade | `observabilidade` | Métricas de PR, incidentes, Grafana, Prometheus e Loki |
| 3 | Painel | `observabilidade painel` | Painel em React, publicado no GitHub Pages do projeto |
| 4 | Documentação e decisão | `brainstorm`, `grill`, `rfc`, `features` | Do mercado à decisão registrada |
| 5 | Rotina | `commit`, `gravar-demo`, `alerta-de-uso` | Commit e PR, vídeo da feature, memória antes do limite acabar |
| 6 | Orquestração | `orquestrar-ias` | Divide a tarefa entre Claude, Codex e Gemini |

Todos os blocos vêm dentro do kit, na mesma versão; precisa só de Node 18+. O painel mora dentro da
skill `observabilidade`, por isso os blocos 2 e 3 instalam a mesma pasta.

## Como o bloco 1 se divide

| Skill | Papel | Funciona sem o gate? |
| --- | --- | --- |
| `testes` | Verifica os testes (cobertura, linhas novas, regressão, mutação, ponta a ponta) | Sim, como workflow `testes` |
| `seguranca` | Verifica a segurança (segredos e `.env`, pacotes maliciosos, dependências, Semgrep, workflows do GitHub, rotas sem login) | Sim, como workflow `seguranca` |
| `setup-quality-gate` | Junta as verificações com a estática, a catraca e a conferência do RFC/ADR, e decide | Não: usa as outras duas |
| `babysit-pr` | Cuida de um PR até o gate ficar verde, sem fazer merge | Precisa do gate |
| `registrar-aprendizado` | Leva o que um projeto ensinou ao gate para o projeto ou para a Forja | Precisa do gate |

O relatório de cada funcionalidade está em [docs/quality-gate/RELATORIO.md](docs/quality-gate/RELATORIO.md)
e o histórico do que os projetos ensinaram em [docs/quality-gate/APRENDIZADOS.md](docs/quality-gate/APRENDIZADOS.md).
O gate morava antes no repositório `quality-gate-skill`; agora tudo fica aqui.

## Como o bloco 4 se encaixa

```text
brainstorm: grill curto (o que você quer) → pesquisa → relatório → grill curto (o que escolhe)
rfc:        grill completo (todas as decisões) → PRD → RFC → ADR → issues
```

Pesquisa descobre fatos; o grill tira as decisões. Ele é uma skill só, usada pelas outras duas, e
também funciona sozinho com `/grill`.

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

## Licença e créditos

[MIT](LICENSE). A `grill` é adaptada de [mattpocock/skills](https://github.com/mattpocock/skills) (MIT).
