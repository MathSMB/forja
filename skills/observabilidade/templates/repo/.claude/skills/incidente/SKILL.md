---
name: incidente
description: Investiga um alerta do Grafana recebido via repository_dispatch, acha o PR provável e abre um PR de correção para revisão humana. Roda no CI pelo workflow observabilidade-incidente.
disable-model-invocation: true
argument-hint: <arquivo-json-do-alerta>
allowed-tools: Read, Glob, Grep, Edit, Write, Bash(curl:*), Bash(git:*), Bash(gh pr create:*), Bash(gh pr list:*), Bash(gh pr view:*), Bash(gh issue create:*), Bash(jq:*)
---

# Agente de incidente

Alerta: leia o JSON em `$ARGUMENTS`. A configuração está em `observabilidade/config.json` (chave `incidente`).

## Passos

1. **Entender o alerta:** nome, status, resumo, labels, horário de início.
   Se `status` for `resolved`, só registre e pare (não abra PR).
2. **Buscar os logs no Loki** (variáveis `LOKI_URL`, `LOKI_USER` e `LOKI_TOKEN`):
   ```bash
   # Grafana Cloud: autenticação básica (LOKI_USER = id numérico, LOKI_TOKEN = token)
   curl -sG "$LOKI_URL/loki/api/v1/query_range" -u "$LOKI_USER:$LOKI_TOKEN" \
     --data-urlencode 'query=<incidente.lokiQuery do config.json, refinada pelos labels do alerta>' \
     --data-urlencode "start=<inicio - janelaMinutos, em RFC3339>" --data-urlencode "limit=200"
   # Loki próprio com bearer: troque -u ... por -H "Authorization: Bearer $LOKI_TOKEN"
   ```
   Agrupe as mensagens de erro e ache a mais frequente e a primeira.
3. **Achar o PR provável:** `git log --since=<inicio - 24h> --merges --oneline` e
   `gh pr list --state merged --search "merged:>=<data>"`; cruze arquivos tocados com a stack trace.
   Dê preferência aos PRs que o robô mergeou (baixo e médio risco).
4. **Corrigir:** se a causa estiver clara e a correção for pequena, crie o ramo
   `incidente/<alerta>-<data>`, corrija, rode o teste relevante se der, faça commit e abra PR com
   `gh pr create` com os labels `incidente` e `precisa-humano` (o robô de merge não faz merge dele; você aprova).
   O corpo do PR deve ter: alerta, logs-chave, PR provável que causou, causa, correção, como testar,
   e a linha `RFC/ADR: n/a`.
5. **Sem causa clara:** não chute código. Abra uma issue com label `incidente` contendo o que achou
   e as hipóteses, em ordem de probabilidade.

Nunca faça merge, nunca faça push na main, nunca mexa em migrations.
