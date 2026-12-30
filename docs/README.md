# Skills da Forja: índice

Esta pasta explica cada skill do kit: o que faz, quando usar, como funciona e um exemplo. Serve
para pessoas e para IAs que precisam descobrir qual skill usar.

**Como ler, do mais rápido ao mais fundo:**

1. **Este índice:** uma linha por skill e o mapa de como elas se ligam.
2. **A página da skill** (`docs/skills/<nome>.md`): fluxo, exemplo, o que instala e o que precisa
   de você. Todas têm as mesmas seções, na mesma ordem.
3. **O `SKILL.md`** (`skills/<nome>/SKILL.md`): o roteiro completo que a IA segue, passo a passo.

## O caminho de uma ideia até a produção

![Forja: da ideia até a produção](forja-fluxo.png)

A mesma coisa em texto, para quem lê sem imagem:

```text
 a skill forja conduz: escolhe o caminho pelo risco, chama cada etapa e não deixa pular calado

 ideia ──► brainstorm ──► rfc ──► design ──► spec ─► código ──► commit ──► PR ──► preview (deploy) ──► gravar-demo
            (pesquisa)    (decisões)  (telas)   (contrato) │             │     (prints de antes/depois e vídeo no PR)
              └── grill ──┘                 │ orquestrar-ias     ▼
                (decisões)                  │ (divide entre IAs) quality gate: testes + seguranca + decisão
                                            │                    │  vermelho → babysit-pr
                                            │                    ▼  verde → robô de merge por risco
                                            │                  main ──► release ──► deploy
                                            │                    │
                                            │                    ▼
           registrar-aprendizado ◄── postmortem ◄── incidente ◄── produção ◄── observabilidade
           (as skills ficam melhores)                                          (painel e Grafana)

 Em qualquer momento: regras-de-negocio (o que vale no negócio), registrar-aprendizado (diário do que fugiu), features (onde estamos?), gravar-demo à mão (demo caprichado), alerta-de-uso (limite acabando),
 tempo (a IA sozinha por horas), analise (o que deu errado num projeto e o que a Forja pegaria)
```

## Todas as skills

Comando entre parênteses = a skill só roda quando você chama.

### 1 · Quality gate

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [setup-quality-gate](skills/setup-quality-gate.md) | Instala o gate: junta as verificações, decide e faz o merge pelo risco | `/setup-quality-gate` |
| [testes](skills/testes.md) | Cobra teste no PR: cobertura nova, regressão, mutação, ponta a ponta, testes instáveis | "configura os testes no CI" |
| [seguranca](skills/seguranca.md) | Barra segredo, `.env`, pacote malicioso, vulnerabilidade, workflow inseguro, rota sem login | "configura a segurança no CI" |
| [babysit-pr](skills/babysit-pr.md) | Corrige um PR até o gate ficar verde, sem fazer merge | `/babysit-pr 12` |
| [issue-para-pr](skills/issue-para-pr.md) | Uma label na issue dispara triagem, documento, código, PR e correções até o gate ficar verde | `/issue-para-pr` instala; depois, a label `forja:fazer` |
| [registrar-aprendizado](skills/registrar-aprendizado.md) | Diário do que as skills não cobriram: anota, confere cada PR e vira relatório, issue ou PR (também no bloco 5) | sozinha no trabalho; `/registrar-aprendizado` para o relatório |

### 2 e 3 · Observabilidade e painel

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [observabilidade](skills/observabilidade.md) | Painel de PR, IA e decisões; Grafana, Prometheus e Loki; incidente e postmortem | (`/observabilidade`) |

### 4 · Documentação e decisão

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [forja](skills/forja.md) | Conduz do pedido ao PR pelo risco, barra código fora de hora, mapeia projeto que já existe e liga o que está desligado | sozinha, em todo pedido que muda o produto; `/forja` |
| [brainstorm](skills/brainstorm.md) | Estudo de produto com pesquisa real e stack por camada | `/brainstorm <ideia>` |
| [grill](skills/grill.md) | Entrevista em rodadas, com recomendação, até fechar as decisões | `/grill` |
| [rfc](skills/rfc.md) | PRD, RFC, ADR, registro de decisões, issues e revisão pós-implementação | quando a `forja` chega nela, ou `/rfc` |
| [design](skills/design.md) | 5 direções visuais, a escolhida em ADR, tokens e o design system | `/design` |
| [spec](skills/spec.md) | Proposta, contrato em cenários e tarefas de uma funcionalidade, aprovados antes do código | `/spec <funcionalidade>` |
| [features](skills/features.md) | Quadro do que foi feito e do que falta, por fase | `/features` |
| [regras-de-negocio](skills/regras-de-negocio.md) | Registro único das regras do negócio, com código, origem e situação | sozinha, quando você diz uma regra; `/regras-de-negocio` |

### 5 · Rotina de desenvolvimento

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [commit](skills/commit.md) | Commits atômicos e um PR por feature, sem atribuição de IA | `/commit` |
| [gravar-demo](skills/gravar-demo.md) | Prints de antes/depois e vídeo em cada PR que mexe em tela; demo caprichado quando você pede | sozinha em cada PR; "grava um demo" |
| [alerta-de-uso](skills/alerta-de-uso.md) | Salva a memória da tarefa antes do limite acabar | sozinha, no aviso de limite |
| [analise](skills/analise.md) | Acha os problemas de um projeto e cruza cada um com o que a Forja barra, orienta ou deixa passar e abre o PR que instala a Forja | `/analise` |
| [tempo](skills/tempo.md) | A IA desenvolve sozinha por horas, em blocos de 2, com plano aprovado, trilho e travas | `/tempo 4h` |

### 6 · Orquestração entre IAs

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [orquestrar-ias](skills/orquestrar-ias.md) | Divide a tarefa entre Claude, Codex e Gemini, troca quando o limite acaba, mede o custo | `/orquestrar-ias` |

### 7 · Entrega

| Skill | Em uma linha | Como chamar |
| --- | --- | --- |
| [release](skills/release.md) | Versão, CHANGELOG, tag e release a cada merge, com release-please | (`/release`) |
| [deploy](skills/deploy.md) | Pergunta onde o projeto roda e monta preview por PR, produção em etapas e rollback automático | (`/deploy`) |

## Qual skill usar?

| Se o pedido é... | Use |
| --- | --- |
| Construir ou mudar qualquer coisa no produto; entender um projeto que já existe | [forja](skills/forja.md) |
| "Quero fazer um app tipo X", "pesquisa essa ideia" | [brainstorm](skills/brainstorm.md) |
| "Me questiona", "testa essa ideia", fechar decisões | [grill](skills/grill.md) |
| Mudança grande, de arquitetura ou de stack | [rfc](skills/rfc.md) |
| Escolher a cara do produto antes das telas | [design](skills/design.md) |
| Uma funcionalidade: critérios de aceite, contrato, plano | [spec](skills/spec.md) |
| "Que regras o sistema segue?", "registra essa regra" | [regras-de-negocio](skills/regras-de-negocio.md) |
| "O que foi feito e o que falta?" | [features](skills/features.md) |
| "Commita", "abre o PR" | [commit](skills/commit.md) |
| "Cuida desse PR até ficar verde" | [babysit-pr](skills/babysit-pr.md) |
| "Abro a issue e a IA faz o resto" | [issue-para-pr](skills/issue-para-pr.md) |
| Instalar ou atualizar merge automático por risco | [setup-quality-gate](skills/setup-quality-gate.md) |
| Só cobrar testes, ou só segurança, no CI | [testes](skills/testes.md) / [seguranca](skills/seguranca.md) |
| "O gate errou", "a skill não cobriu isso", "relatório do diário", "leva isso para a skill" | [registrar-aprendizado](skills/registrar-aprendizado.md) |
| "O que deu errado aqui?", "por que não usou a Forja?", "a Forja teria pego isso?" | [analise](skills/analise.md) |
| "Desenvolve por 4 horas", "fica trabalhando sozinho" | [tempo](skills/tempo.md) |
| Métricas, painel, Grafana, logs, incidente | [observabilidade](skills/observabilidade.md) |
| Versão, CHANGELOG, tag | [release](skills/release.md) |
| Colocar no ar, preview por PR, voltar versão em produção | [deploy](skills/deploy.md) |
| "Divide entre as IAs", "segunda opinião", "meu limite acabou" (com outra IA disponível) | [orquestrar-ias](skills/orquestrar-ias.md) |
| "Meu limite está acabando" (para salvar e parar) | [alerta-de-uso](skills/alerta-de-uso.md) |
| "Grava um vídeo da feature", "quero ver a tela em cada PR" | [gravar-demo](skills/gravar-demo.md) |

## Skills que vão para o projeto

Algumas skills instalam, dentro do repositório, outras skills menores que rodam no GitHub Actions.
Você não chama nenhuma delas: os workflows chamam.

| Skill no projeto | Instalada por | Quem chama | O que faz |
| --- | --- | --- | --- |
| `conferir-adr` | setup-quality-gate | Job `intencao` do `quality-gate` | Confere se o PR seguiu o RFC/ADR citado no campo `RFC/ADR:` |
| `avaliar-contrato` | setup-quality-gate | Job `avaliador` do `quality-gate` | Confere cada cenário da spec citada em `Spec:` contra o código e os testes, só lendo |
| `resumo-adr` | setup-quality-gate | Workflow `resumo-rfc-adr` (ou `/resumo-adr <arquivo>`) | Resume em uma tela um RFC/ADR novo ou alterado |
| `implementar-issue` | issue-para-pr | Workflow `issue-para-pr` | Triagem da issue e escrita da RFC, da spec, do código ou da correção |
| `incidente` | observabilidade | Workflow `observabilidade-incidente` | Alerta do Grafana → issue, leitura do Loki, PR de correção |
| `postmortem` | observabilidade | Workflow `observabilidade-postmortem` | Incidente fechado → postmortem sem culpados e issues de ação |

## Estado em 20/12/2026

Algumas skills ou partes delas ainda estão em PR. Atualize esta lista quando cada PR entrar.

| PR | Traz |
| --- | --- |
| [#1](https://github.com/MathSMB/forja/pull/1) | Postmortem na `observabilidade` |
| [#2](https://github.com/MathSMB/forja/pull/2) | Skill `release` (bloco 7) |
| [#3](https://github.com/MathSMB/forja/pull/3) | Bloco 1 inteiro: `setup-quality-gate`, `testes`, `seguranca`, `babysit-pr`, `registrar-aprendizado` |
| [#4](https://github.com/MathSMB/forja/pull/4) | Testes instáveis na `testes` |
| [#5](https://github.com/MathSMB/forja/pull/5) | Custo de IA (`orquestrar-ias` e aba IA do painel) |
| [#6](https://github.com/MathSMB/forja/pull/6) | Reforço da `seguranca` (`.env`, pacotes maliciosos, workflows) |
| [#7](https://github.com/MathSMB/forja/pull/7) | Placar de qualidade por IA e nota de cada RFC/ADR |
| [#9](https://github.com/MathSMB/forja/pull/9) | Skill `deploy` e a página dela; o bloco 7 vira "Entrega" (`release` + `deploy`) |
| [#10](https://github.com/MathSMB/forja/pull/10) | `gravar-demo` automática em cada PR; imagem do fluxo no repositório |

## Como documentar uma skill nova

1. Copie [`skills/_modelo.md`](skills/_modelo.md) para `docs/skills/<nome>.md` e preencha todas as
   seções, na mesma ordem.
2. Adicione uma linha na tabela do bloco dela, neste índice, e uma linha em "Qual skill usar?".
3. Se ela se liga a outras, cite nas duas páginas, em "Conversa com outras skills".
4. **Imagens do fluxo, no mesmo PR:**
   - a da skill: `skills/<nome>/fluxo.html` (estilo em `docs/fluxo/estilo.css`), mostrada na página dela;
   - a geral: ponha a skill em `docs/fluxo/forja.html`.
   Depois rode `node docs/fluxo/gerar.mjs` para refazer os PNGs e confira as imagens.
5. Rode `npm test`: ele falha se alguma pasta em `skills/` não tiver página aqui, não estiver no
   índice, faltar na imagem geral do fluxo, ou tiver `fluxo.png` que a página não mostra.
