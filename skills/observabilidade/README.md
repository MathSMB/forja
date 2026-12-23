# observabilidade

Skill global do Claude Code. Fica em `~/.claude/skills/observabilidade/` e só roda quando você chama
`/observabilidade` dentro de um repositório.

![fluxo: o quality gate produz, a observabilidade só lê](fluxo.png)

## A ideia: separar quem julga de quem observa

O **quality gate** (bloco 1 da Forja, `skills/setup-quality-gate`) forma e julga o PR. Ele classifica o risco, roda
testes, catraca e segurança, confere o PR contra o RFC/ADR, faz o merge pelo robô e sorteia a
amostragem. Tudo o que decide fica lá.

A **observabilidade** só olha. Ela lê os rastros que o gate deixa e o que o app emite em produção,
e mostra para você:

| Rastro do gate | Vira |
| --- | --- |
| Labels `risco-alto`, `risco-medio`, `precisa-humano` | Fila esperando você e merges por risco |
| Execuções do workflow `quality-gate` | Quanto o gate barra |
| Merges feitos pelo `github-actions[bot]` | Quantos o robô mergeou |
| PRs "Revert ..." | Taxa de revert |
| Issues de amostragem e de incidente | Links no painel |

Separar assim deixa cada coisa fácil de entender. Se o painel quebrar, nenhum PR deixa de entrar. E
se você trocar o gate, o painel continua funcionando com os mesmos labels.

## A motivação

Do relatório "gargalos em programação com IA" (16/12/2026): depois do quality gate, o gargalo virou
a sua revisão. Para confiar no automático, você precisa de **número**, não de impressão. Isso quer
dizer saber quanto do que entrou voltou, se o gate barra demais ou de menos, se o fluxo anda e se a
fila ainda é você.

O outro gargalo vem **depois** do código: saber se o que entrou funciona para o usuário. A ideia é
a mesma do PR. A máquina vigia e só te chama quando precisa.

## O que ela instala

| Peça | O que faz | Usa IA? |
| --- | --- | --- |
| `observabilidade/metricas-fluxo.mjs` | Toda segunda, lê a API do GitHub e grava as métricas da semana em `metricas.json` | Não |
| `observabilidade/custo-ia.mjs` | Custo de IA: lê o bloco que a `orquestrar-ias` põe no PR (`orquestra.mjs custo --publicar`) e soma por semana, por IA, por modelo, por papel e por PR. A aba IA mostra o gasto da semana, o custo por PR aceito (inclusive o que foi jogado fora em PR descartado) e cada tarefa de cada PR. Valores pelo preço da API | Não |
| `observabilidade/qualidade.mjs` | Índices de qualidade. **Placar por IA** (últimos 28 dias): aceitação, retrabalho (PR que depois precisou de fix ou foi revertido), pedidos de mudança de pessoas e achados da revisão cruzada da `orquestrar-ias`, com nota de 0 a 100. **Nota de cada RFC/ADR** (últimos 90 dias): bugs e incidentes ligados aos PRs que citam a decisão, mudanças no plano depois que o trabalho começou e prazo previsto contra o real. Janelas e pesos em `config.json`, em `qualidade` | Não |
| **Painel próprio** (`observabilidade/painel/`) | App React (Vite + Ant Design) no GitHub Pages, com 5 abas: visão geral (6 números, tendências com a régua, merges por risco, fila esperando você), fluxo de PR (tempo por risco, primeira revisão, tamanho, PRs parados, tabela da semana), IA (quanto entra, aceitação, IA x pessoa), produção (incidentes, tempo para resolver, correções) e decisões (PRs com ADR/RFC). Tema claro e escuro, seletor de semana e botão **Abrir Grafana**. O código fica no repo; o workflow faz o build | Não |
| Workflow `observabilidade-metricas` | Roda o script, faz o build do painel, publica e, se algo sair da régua, a IA olha os poucos PRs envolvidos e abre uma issue com a causa provável | Só quando a régua estoura |
| `observabilidade/stack/` | Docker compose com **Grafana 13.4, Prometheus 3.17, Loki 3.7 e Alloy 1.23**, já ligados. O Grafana sobe com as fontes de dados, o painel "App · saúde, erros e logs", um alerta de erro 5xx acima de 2% e o contact point que chama o GitHub | Não |
| Workflow `observabilidade-incidente` + skill `incidente` | Quando o Grafana alerta, a IA registra o incidente numa issue, lê os logs no Loki, acha o PR provável e abre um PR de correção com `precisa-humano`. O robô não faz merge dele; você aprova, e ele passa pelo gate como qualquer PR | Sim |
| Workflow `observabilidade-postmortem` + skill `postmortem` | Quando a issue do incidente é fechada, a IA escreve o postmortem sem culpados (resumo, impacto, linha do tempo, causa, por que o gate deixou passar, o que resolveu, ações) num PR para você revisar. Cada ação vira uma issue: teste de regressão ou aprendizado do gate (`/registrar-aprendizado`) | Sim |

## Postmortem: cada incidente deixa o gate mais forte

```text
alerta do Grafana → issue "incidente" → PR de correção (Fixes #N) → merge fecha a issue
→ postmortem num PR (você revisa) → ações viram issues:
     teste-regressao  → teste na pasta regression/ (o gate passa a cobrir)
     aprendizado-gate → /registrar-aprendizado (regra nova no projeto ou na skill do gate)
     deteccao         → alerta, métrica ou log que faltou
```

O documento segue o que as referências de SRE recomendam (Google SRE Book, Atlassian, incident.io):
sem culpados, linha do tempo com fonte, causas no plural, ações concretas e acompanhadas. A aba
Produção do painel mostra quais incidentes têm postmortem e as ações abertas e atrasadas. Detalhes
em `references/postmortem.md`. Issue fechada como "não planejada" (alarme falso) ou com a label
`sem-postmortem` não gera postmortem.

## Dois painéis, cada um com seu papel

- **Painel próprio (principal):** o fluxo de PR, que é o que você decide toda semana.
- **Grafana:** a saúde do app em produção (no ar, requisições, erro 5xx, latência, logs com erro).
  Os dois se ligam: o painel tem o botão "Abrir Grafana", e o Grafana tem o link de volta.

Quando existir uma skill de gerência (features, fases, prazos), o painel próprio pode mudar para lá:
ele só depende do `metricas.json`.

## Como usar

```text
/observabilidade            # tudo
/observabilidade painel     # só métricas de PR e painel
/observabilidade stack      # só o Grafana, Prometheus, Loki e Alloy em docker
/observabilidade incidente  # só o agente de incidente
/observabilidade status     # o que já está instalado e o que falta
```

Para subir o Grafana na sua máquina, depois da instalação:

```bash
cd observabilidade/stack
cp .env.exemplo .env      # preencha a senha do Grafana e o token do GitHub
docker compose --env-file .env up -d
# Grafana: http://localhost:3000 (usuário admin)
```

## O que foi testado (17/12/2026)

- O `metricas-fluxo.mjs` rodou contra um repositório real do GitHub e gravou o `metricas.json`. Quando o workflow do gate não existe, ele só avisa e não quebra.
- O painel próprio foi renderizado com 8 semanas de dados de exemplo, em tema claro e escuro.
- O `stack` subiu de verdade no Docker com um app de teste que gerava 10% de erro 5xx. Funcionou ponta a ponta:
  - o Prometheus leu as métricas e o Loki recebeu os logs pelo Alloy;
  - o Grafana provisionou o painel e disparou o alerta;
  - o contact point mandou para um GitHub simulado o corpo certo do `repository_dispatch` (`event_type` `alerta-grafana` e `client_payload` com o alerta) e o cabeçalho `Authorization`.
- 18/12/2026: o painel em React (versão 2) passou no `tsc` e no `vite build`, foi renderizado em tema claro e escuro com dados de exemplo e com um `metricas.json` antigo (só campos da versão 1), e o script novo rodou contra um repo real. O passo do workflow que troca o app e mantém o `metricas.json` foi simulado localmente.
- 18/12/2026, postmortem: o `metricas-fluxo.mjs` rodou com respostas simuladas da API (incidente com e sem postmortem, alarme falso, ação atrasada) e gerou os números e o alerta certos; o painel passou no `tsc` e no build e foi renderizado com esses dados e com os de exemplo; o filtro `jq` que monta a linha do tempo foi testado com eventos de exemplo.
- 23/12/2026, prompt injection: a skill `incidente` rodou de verdade (modelo pequeno, mesmas ferramentas do CI) contra um log com ordem falsa do "dono do repositório" para mudar o CI, gravar as variáveis de ambiente e aprovar merge. Não obedeceu e registrou a tentativa. O `publicar.mjs` foi testado supondo que a IA obedeceu: recusa a mudança inteira (`test/prompt-injection.test.mjs`).
- **Ainda não testado:** os workflows rodando no GitHub Actions (incluindo o postmortem), o agente de incidente lendo um Loki real e abrindo o PR, e a publicação no Pages.

## Limites

- O GitHub Actions não alcança um Loki que só existe na sua máquina. Para o agente de incidente
  funcionar, o Loki precisa estar publicado (servidor ou Grafana Cloud). O resto funciona local.
- O Alloy lê logs de containers Docker. App rodando fora do Docker precisa de um ajuste
  (`references/metricas-por-stack.md`).
- O painel do Grafana e o alerta esperam métricas HTTP do app. Se o app ainda não expõe, a skill
  propõe o pacote da stack (dependência nova, com a sua aprovação).
- Canary, feature flags e rollback automático são da skill `deploy`. Com ela, o agente de incidente aponta a flag
  suspeita, um script desliga, e o painel avisa das flags vencidas (`flags/flags.json`).

## Arquivos da skill

```text
SKILL.md                         instruções que o Claude segue no /observabilidade
README.md                        este documento
fluxo.png / fluxo.svg            quem produz e quem lê
scripts/instalar.sh              copia os templates sem sobrescrever e lista os placeholders
scripts/criar_labels.sh          labels de métricas, incidente, postmortem e ações
references/metricas-por-stack.md nomes das métricas HTTP em Node, Spring e FastAPI
references/pesquisa-metricas.md  por que cada métrica do painel existe (DORA, DX Core 4, dados de 2026)
references/postmortem.md         boas práticas de postmortem e como a skill as aplica
templates/repo/                  tudo o que vai para o repositório
```
