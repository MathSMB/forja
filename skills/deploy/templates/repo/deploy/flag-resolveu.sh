#!/usr/bin/env bash
# deploy · depois de desligar uma flag: espera e mede a produção de novo. Saída `resolveu=sim|nao`.
# Só diz "sim" com prova: a saúde responde E todas as métricas têm número e estão dentro do limite.
# Sem Prometheus ou sem consulta no config, não há prova, e a versão volta como antes.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

ESPERA="$(cfg '.flags.observar_minutos')"
URL="$(cfg '.ambientes.producao.url')"
nao() { saida resolveu nao; resumo "### 🚩 Flag desligada: ${DESLIGADAS:-}. $1"; exit 0; }

[ -n "$URL" ] || nao "Sem a URL da produção no config, não dá para medir."
[ -n "${PROMETHEUS_URL:-}" ] && [ "$(cfg '[.metricas.consultas // [] | .[] | select((.consulta // "") != "" and .limite != null)] | length')" -gt 0 ] \
  || nao "Sem métricas para provar que resolveu."
sleep $(( ${ESPERA:-6} * 60 ))
# As consultas com {{versao}} medem a versão que está no ar; aqui "sem dados" conta como não resolvido.
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
jq '.metricas.sem_dados = "falhar" | .metricas.consultas |= map(select(.limite != null) | del(.piora_max))' "$DEPLOY_CONFIG" > "$TMP"
VERSAO="${DEPLOY_VERSAO:-$(bash "$DEPLOY_DIR/versoes.sh" atual producao 2> /dev/null | cut -f1 || true)}"
if DEPLOY_CONFIG="$TMP" DEPLOY_VERSAO="$VERSAO" bash "$DEPLOY_DIR/saude.sh" "$URL" --metricas; then
  saida resolveu sim
  resumo "### 🚩 Flag desligada: ${DESLIGADAS:-}. As métricas voltaram ao normal: sem rollback."
else
  nao "Não resolveu."
fi
