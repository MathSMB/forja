---
name: observabilidade
description: Instala no repositório atual a observabilidade que só lê o que o quality gate produz (painel de métricas de PR, análise semanal, agente de incidente e postmortem) e o Grafana, Prometheus, Loki e Alloy prontos em docker. Use só quando o usuário chamar /observabilidade.
disable-model-invocation: true
argument-hint: "[tudo | painel | stack | incidente | status]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" *), Bash(bash "${CLAUDE_SKILL_DIR}/scripts/criar_labels.sh" *), Read, Glob, Grep, Edit, Write
---

# /observabilidade

Instala, no repositório em que a sessão está, a parte que **observa**. A parte que **julga** é o
quality gate (bloco 1 da Forja, `/setup-quality-gate`). A regra que separa as duas:

- O **gate produz**: classifica o risco, julga o código, confere o RFC/ADR, faz o merge e a amostragem.
- A **observabilidade só lê** o que o gate deixou (labels `risco-*` e `precisa-humano`, execuções
  do workflow `quality-gate`, merges do robô, issues) e o que o app em produção emite (métricas e logs).
  Ela nunca muda o fluxo do PR, nunca faz merge e nunca mexe em `quality/`.

Motivação, fluxo e o que cada peça faz: `${CLAUDE_SKILL_DIR}/README.md`.

`${CLAUDE_SKILL_DIR}` é a pasta deste arquivo. O Claude Code preenche sozinho; em outra IA (Codex,
Gemini, Copilot), troque pelo caminho real, por exemplo `.agents/skills/observabilidade`.

Argumento recebido: `$ARGUMENTS`. Vazio = `tudo`. `painel` = só métricas de PR e painel.
`stack` = só o docker com Grafana, Prometheus, Loki e Alloy. `incidente` = só o agente de incidente
e o postmortem (o agente precisa do `stack` ou de um Grafana já existente; o postmortem funciona
sozinho com qualquer issue `incidente`). `status` = só diga o que já está instalado e o que falta.

Fale em português, de forma simples. Trabalhe numa branch `chore/observabilidade`; nunca na principal.

## 0. Reconhecer (sem perguntar nada ainda)

- `git rev-parse --show-toplevel`, `git remote get-url origin`, `gh repo view --json nameWithOwner,defaultBranchRef`.
  Sem repo no github.com: pare e explique.
- Quality gate instalado? (`quality/gate.config.json`, `.github/workflows/quality-gate.yml`, `auto-merge.yml`).
  Sem gate, o painel funciona, mas "gate barrou", "mergeados pelo robô", "esperando você" e
  "por risco" ficam zerados. Avise e sugira instalar o gate antes.
- Guard do gate ativo (`.claude/hooks/guard.mjs` + hook no `.claude/settings.json`)? Ele bloqueia
  escrita em `.github/` e `.claude/`. Nesse caso, explique e peça para o usuário rodar a instalação
  com o Claude Code iniciado sem os hooks, ou aplicar os arquivos à mão. Não contorne o guard.
- Stack do app, porta, caminho de métricas e se já expõe métricas Prometheus
  (`references/metricas-por-stack.md`). Já roda em produção? Onde?
- Docker instalado (`docker version`)? Só é necessário para o `stack`.
- O que da observabilidade já existe (`observabilidade/`, `.github/workflows/observabilidade-*.yml`).
- Se o argumento for `status`, responda com isso e pare.

## 1. Perguntas (só o que o código não diz; uma rodada, com proposta pronta)

1. Endereço do Grafana para o botão do painel. Padrão: `http://localhost:3000` (stack local).
2. Porta e caminho de métricas do app; se o app ainda não expõe métricas, proponha o pacote da
   stack (dependência nova precisa de aprovação explícita).
3. A régua das métricas de PR. Padrão: revert até 5%, gate barrando entre 2% e 50%, mediana até o
   merge até 48 h, até 5 PRs esperando.
4. Chave da API (`ANTHROPIC_API_KEY`) ou assinatura (`CLAUDE_CODE_OAUTH_TOKEN`, de `claude setup-token`)
   para a análise semanal e o agente de incidente.

## 2. Copiar os templates

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh"                  # tudo
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" --sem-incidente  # sem o agente de incidente e o postmortem
```

O script não sobrescreve nada e lista os placeholders que sobraram. Para `painel` ou `stack`
sozinhos, apague da cópia o que não foi pedido antes do commit.

O que vai para o projeto:

| Caminho | O que é |
| --- | --- |
| `observabilidade/config.json` | Endereço do Grafana, ramo do painel, régua, consulta do Loki |
| `observabilidade/metricas-fluxo.mjs` | Lê PRs, execuções do gate e issues; grava `metricas.json` |
| `observabilidade/custo-ia.mjs` | Soma o custo de IA que a skill `orquestrar-ias` põe no corpo de cada PR (aba IA do painel) |
| `observabilidade/qualidade.mjs` | Índices de qualidade: placar por IA (aba IA) e nota de cada RFC/ADR (aba Decisões) |
| `observabilidade/coletar.mjs` | Junta, sem IA, os logs do Loki, a issue e os PRs, cercados como dado não confiável |
| `observabilidade/publicar.mjs` | Confere, sem IA, o que a IA escreveu e abre a issue e o PR; recusa mudança em arquivo protegido |
| `observabilidade/saida-segura.mjs` | O que o `publicar.mjs` usa para recusar arquivo protegido e limpar o texto |
| `observabilidade/nao-confiavel.mjs` | A cerca usada pelos dois |
| `observabilidade/painel/` | Painel próprio em React (Vite + Ant Design): código-fonte. O workflow faz `npm ci`, o build e publica no GitHub Pages |
| `.github/workflows/observabilidade-metricas.yml` | Segunda 8h: métricas, painel, IA se a régua estourar, issue |
| `.github/workflows/observabilidade-incidente.yml` | Alerta do Grafana → IA lê o Loki e abre PR de correção com `precisa-humano` |
| `.claude/skills/incidente/SKILL.md` | Roteiro do agente de incidente (roda no CI) |
| `.github/workflows/observabilidade-postmortem.yml` | Issue `incidente` fechada → IA escreve o postmortem sem culpados, abre PR com `precisa-humano` e uma issue por ação |
| `.claude/skills/postmortem/SKILL.md` | Roteiro do postmortem (roda no CI) |
| `observabilidade/postmortem-modelo.md` | Modelo do documento de postmortem |
| `observabilidade/stack/` | docker compose: Grafana 13.4, Prometheus 3.17, Loki 3.7, Alloy 1.23, já provisionados |

## 3. Ajustar o que é do projeto

| Placeholder | Onde | Valor |
| --- | --- | --- |
| `__GRAFANA_URL__` | `config.json` | Endereço do Grafana (pergunta 1) |
| `__APP_NOME__` | `config.json`, `stack/prometheus/prometheus.yml` | Nome do serviço do app (o mesmo do docker compose do app, para logs e métricas casarem) |
| `__APP_PORT__`, `__METRICS_PATH__` | `stack/prometheus/prometheus.yml` | Porta e caminho das métricas |
| `__REQ_TOTAL__`, `__STATUS_LABEL__`, `__DURACAO_BUCKET__` | `stack/grafana/dashboards/app.json`, `stack/grafana/provisioning/alerting/alertas.yml` | Veja `references/metricas-por-stack.md` |
| `__PAINEL_URL__` | `stack/grafana/dashboards/app.json` | `https://<dono>.github.io/<repo>/` (link de volta para o painel próprio) |
| `__DONO_REPO__` | `stack/.env.exemplo` | `dono/repo` |
| `# OBS_AUTH` | workflows | Com a assinatura, troque `anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}` por `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}` |

Se o workflow do gate tiver outro nome, ajuste `workflowGate` no `config.json`. Se o projeto não
tem o gate, só as skills `testes` e `seguranca`, use a lista `["testes.yml", "seguranca.yml"]`:
o PR conta como barrado se qualquer uma ficar vermelha. Se o projeto usa outro
jeito de marcar PR feito por IA (ramo, autor, label) ou guarda ADR/RFC em outra pasta, ajuste `ia` e
`pastasDecisao` no `config.json`. O que cada métrica do painel quer dizer: `references/pesquisa-metricas.md`.
Os postmortems vão para `docs/postmortems/`; se o projeto já tem outra pasta de documentação, ajuste
`postmortem.pasta`. Por que o postmortem é assim: `references/postmortem.md`.
Nenhum `__XXX__` pode sobrar: `grep -rn "__[A-Z_]*__" observabilidade .github/workflows/observabilidade-*.yml`.

## 4. Labels

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/criar_labels.sh"
```

## 5. Validar localmente

1. `node --check observabilidade/metricas-fluxo.mjs`
2. `GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=<dono/repo> node observabilidade/metricas-fluxo.mjs --saida /tmp/metricas.json`
   e mostre os números da semana ao usuário.
3. Painel: em `observabilidade/painel/`, `npm ci`, copie `/tmp/metricas.json` para `public/metricas.json`
   e rode `npm run dev` (sem o arquivo, o modo dev mostra dados de exemplo). Confira também `npm run build`.
   Não commite `node_modules/`, `dist/` nem `public/metricas.json` (o `.gitignore` do painel já cuida).
4. Postmortem: confira que `observabilidade/postmortem-modelo.md` existe e que o `if` do workflow
   `observabilidade-postmortem` pede a label `incidente`. Ele só roda de verdade no GitHub.
5. Stack (se pedido e se houver Docker): em `observabilidade/stack/`, `cp .env.exemplo .env`, peça
   para o usuário preencher a senha e o token (nunca escreva segredo você mesmo), e
   `docker compose --env-file .env up -d`. Confira: Grafana em `http://localhost:3000`, painel
   "App · saúde, erros e logs" na pasta Observabilidade, `up{job="app"}` = 1 no Prometheus.
   Se o app não estiver rodando, "App no ar?" mostra "Não": isso é esperado.
6. YAML dos workflows válido.

## 6. Commit e PR

Commits pequenos, em português, no padrão do projeto (siga a skill de commit do usuário, se houver),
na branch `chore/observabilidade`. Abra o PR com `RFC/ADR: n/a`. Ele mexe em `.github/` e `.claude/`,
então o robô do gate não faz merge: o usuário revisa.

## 7. Fechar com a lista do que precisa do usuário

Só o que ainda falta neste repo:

1. Secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN` (o `/install-github-app` instala a Claude
   GitHub App e salva o secret; recuse os workflows que ele oferece).
2. Depois do merge, rodar "observabilidade-metricas" à mão na aba Actions (cria o ramo
   `observabilidade-painel`) e ligar Settings › Pages › Deploy from a branch › `observabilidade-painel` / root.
3. Para o Grafana local: Docker Desktop, `.env` preenchido e `docker compose up -d` em `observabilidade/stack/`.
4. Para o alerta chegar ao GitHub: PAT fine-grained só do repo, permissão Contents: Read and write,
   no `GITHUB_DISPATCH_TOKEN` do `.env`. Para o agente ler os logs: secrets `LOKI_URL`, `LOKI_USER`
   e `LOKI_TOKEN` no GitHub. Um Loki só na sua máquina não é alcançável pelo GitHub Actions: o agente
   de incidente precisa de um Loki publicado (servidor ou Grafana Cloud).
5. Se o app ainda não expõe métricas: aprovar a dependência da stack.
6. Para o PR de correção e o do postmortem dispararem o quality gate: o GitHub App ou o token da skill
   `release` (`RELEASE_APP_ID` + `RELEASE_APP_KEY`, ou `RELEASE_TOKEN`). Sem ele, o PR é aberto com o
   token padrão, que não dispara workflows: ligue Settings › Actions › General › "Allow GitHub Actions
   to create and approve pull requests" e, em cada PR desses, feche e reabra.
7. Postmortem: nada a configurar além do secret do item 1. Quando um incidente for fechado, revise
   o PR do postmortem e, para cada issue `aprendizado-gate`, rode `/registrar-aprendizado`.
