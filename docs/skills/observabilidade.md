# observabilidade

> Instala a parte que só observa: métricas de PR e de IA num painel próprio em React, Grafana com Prometheus e Loki para a produção, e agentes de incidente e de postmortem.

| | |
| --- | --- |
| Bloco | 2 · Observabilidade e 3 · Painel (a mesma skill) |
| Como chamar | `/observabilidade [tudo \| painel \| stack \| incidente \| status]` (só quando você chama) |
| Onde roda | Na conversa, para instalar; depois, no GitHub Actions, no GitHub Pages e no Docker |
| Usa IA no CI? | Só quando a régua estoura (análise semanal), num alerta (incidente) e num incidente fechado (postmortem) |
| Arquivos | [`skills/observabilidade/`](../../skills/observabilidade/) |

## Para que serve

Depois do quality gate, o gargalo vira a sua revisão. Para confiar no automático, você precisa de
número: quanto do que entrou voltou, se o gate barra demais ou de menos, se a fila ainda é você,
quanto a IA custa e acerta. O outro gargalo vem depois do merge: saber se o que entrou funciona em
produção.

A regra que separa as duas skills: **o gate produz** (risco, julgamento, merge); **a observabilidade
só lê** o que o gate deixou e o que o app emite. Ela nunca muda o fluxo do PR, nunca faz merge e
nunca mexe em `quality/`. Se o painel quebrar, nenhum PR deixa de entrar.

## Quando usar

- Depois de instalar o gate (sem ele o painel funciona, mas os números do gate ficam zerados).
- Para subir Grafana, Prometheus e Loki na sua máquina.

| Argumento | Instala |
| --- | --- |
| `tudo` (padrão) | Tudo abaixo |
| `painel` | Métricas de PR e o painel |
| `stack` | Só o Docker com Grafana, Prometheus, Loki e Alloy |
| `incidente` | Agente de incidente e postmortem |
| `status` | Não instala: diz o que já existe e o que falta |

## Como funciona

![Fluxo da observabilidade](../../skills/observabilidade/fluxo.png)

```text
PR e gate (labels, execuções, merges, issues) ──┐
custo e achados de IA no corpo do PR ───────────┼─► metricas-fluxo.mjs (toda segunda) ─► metricas.json ─► painel no Pages
RFC/ADR citados nos PRs ────────────────────────┘                     └─ régua estourou? IA abre issue com a causa provável

app em produção ─► Prometheus + Loki (via Alloy) ─► Grafana ─► alerta 5xx > 2%
   ─► issue "incidente" + IA lê os logs e abre PR de correção (precisa-humano)
   ─► PR mergeado fecha a issue ─► IA escreve o postmortem sem culpados (PR) ─► cada ação vira issue
        teste-regressao → teste novo em regression/   aprendizado-gate → /registrar-aprendizado
```

**Painel próprio** (Vite + Ant Design, tema claro e escuro, seletor de semana, botão "Abrir
Grafana"), com 5 abas:

| Aba | Mostra |
| --- | --- |
| Visão geral | 6 números da semana, tendências com a régua, merges por risco, fila esperando você |
| Fluxo de PR | Tempo por risco, primeira revisão, tamanho, PRs parados, tabela da semana |
| IA | Quanto entra, aceitação, IA x pessoa, **custo** por semana/IA/modelo/PR e **placar de qualidade por IA** (nota 0-100 em 28 dias) |
| Produção | Incidentes, tempo para resolver, correções, postmortems e ações atrasadas |
| Decisões | PRs com RFC/ADR e a **nota de cada decisão** (bugs, incidentes, mudança de plano, prazo previsto x real, em 90 dias) |

**A IA não escreve no GitHub.** Log, issue e comentário são texto de fora e podem trazer uma instrução
escrita para enganar a IA (prompt injection). Por isso cada workflow tem três jobs: `coletar` (sem IA,
com as chaves), a IA (só lê e escreve arquivos, sem rede e sem segredo do Loki) e `publicar` (sem IA:
confere, recusa mudança em arquivo protegido, abre a issue e o PR com `precisa-humano`).

**Grafana** cuida da saúde do app (no ar, requisições, erro 5xx, latência, logs) e tem o link de
volta para o painel.

## Exemplo

```text
Você: /observabilidade
IA:   Gate instalado ✓. App em Node na porta 3000, ainda sem métricas Prometheus.
      P1 · Endereço do Grafana? ➡️ http://localhost:3000 ...
      P2 · O app não expõe métricas: proponho prom-client (dependência nova). Aprova?
      (...)
      Métricas desta semana: 14 PRs, 1 barrado pelo gate, mediana até o merge 9 h, 2 esperando você.
      PR #22 aberto (mexe em .github/, então é seu).
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `observabilidade/config.json` | Grafana, régua, pastas de decisão, como reconhecer PR de IA, pesos da qualidade |
| `observabilidade/metricas-fluxo.mjs`, `custo-ia.mjs`, `qualidade.mjs` | Leem o GitHub e gravam `metricas.json` |
| `observabilidade/coletar.mjs`, `publicar.mjs`, `nao-confiavel.mjs` | Juntam os dados para a IA e publicam o que ela escreveu, depois de conferir |
| `observabilidade/painel/` | Código do painel; o workflow faz o build e publica |
| `observabilidade/stack/` | Docker compose: Grafana 13.4, Prometheus 3.17, Loki 3.7, Alloy 1.23, já provisionados |
| `observabilidade/postmortem-modelo.md` | Modelo do postmortem |
| `.github/workflows/observabilidade-metricas.yml` | Segunda 8h: métricas, painel e issue se a régua estourar |
| `.github/workflows/observabilidade-incidente.yml` + `.claude/skills/incidente/` | Alerta → issue → PR de correção |
| `.github/workflows/observabilidade-postmortem.yml` + `.claude/skills/postmortem/` | Incidente fechado → postmortem → issues de ação |

## O que precisa de você

1. Secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`.
2. Depois do merge: rodar "observabilidade-metricas" à mão uma vez e ligar o GitHub Pages na branch `observabilidade-painel`.
3. Para o Grafana local: abrir o Docker Desktop, preencher o `.env` e `docker compose up -d` em `observabilidade/stack/`.
4. Para o alerta chegar ao GitHub: um token do GitHub só do repo no `.env`. Para o agente ler logs: um Loki publicado (servidor ou Grafana Cloud) e os secrets `LOKI_*`.
5. Para esses PRs dispararem o gate: o GitHub App ou token da [`release`](release.md). Sem ele, feche e reabra o PR.

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): a fonte dos números (labels, execuções, merges).
- [`orquestrar-ias`](orquestrar-ias.md): põe o custo e os achados da revisão no corpo do PR; a aba IA soma.
- [`rfc`](rfc.md): o prazo previsto e o número da decisão nos PRs alimentam a aba Decisões.
- [`registrar-aprendizado`](registrar-aprendizado.md): recebe as ações `aprendizado-gate` do postmortem.

## Para saber mais

- [`SKILL.md`](../../skills/observabilidade/SKILL.md): o roteiro de instalação e os placeholders.
- [`README.md` da skill](../../skills/observabilidade/README.md): motivação, o que foi testado e os limites.
- `references/pesquisa-metricas.md`: por que cada métrica existe. `references/postmortem.md`: boas práticas de postmortem.
