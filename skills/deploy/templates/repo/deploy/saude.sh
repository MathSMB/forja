#!/usr/bin/env bash
# deploy · confere se uma versão está saudável.
# Uso: bash deploy/saude.sh <url-base> [--metricas]
#   1. Chama <url-base><saude.caminho> até dar 2xx `saude.tentativas` vezes seguidas
#      (falha se não conseguir dentro de `saude.limite_tentativas`).
#   2. Com --metricas e `metricas.consulta` preenchida no config.json, pergunta ao Prometheus
#      (secret PROMETHEUS_URL e, se precisar, PROMETHEUS_TOKEN) e falha se o valor passar de `metricas.limite`.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

URL="${1:?uso: saude.sh <url-base> [--metricas]}"
METRICAS="${2:-}"
CAMINHO="$(cfg '.saude.caminho')"; CAMINHO="${CAMINHO:-/}"
SEGUIDAS="$(cfg '.saude.tentativas')"; SEGUIDAS="${SEGUIDAS:-3}"
MAXIMO="$(cfg '.saude.limite_tentativas')"; MAXIMO="${MAXIMO:-30}"
INTERVALO="$(cfg '.saude.intervalo_segundos')"; INTERVALO="${INTERVALO:-5}"

ok=0
for i in $(seq 1 "$MAXIMO"); do
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "${SAUDE_CABECALHO:-X-Deploy: forja}" "${URL%/}${CAMINHO}" || echo 000)"
  if [[ "$codigo" =~ ^2 ]]; then ok=$((ok + 1)); else ok=0; fi
  echo "saúde $i/$MAXIMO: ${URL%/}${CAMINHO} -> $codigo (seguidas ok: $ok/$SEGUIDAS)"
  [ "$ok" -ge "$SEGUIDAS" ] && break
  sleep "$INTERVALO"
done
[ "$ok" -ge "$SEGUIDAS" ] || erro "A versão não respondeu 2xx em ${URL%/}${CAMINHO}."

[ "$METRICAS" = "--metricas" ] || exit 0
CONSULTA="$(cfg '.metricas.consulta')"
[ -n "$CONSULTA" ] || { echo "Sem metricas.consulta no config: só a checagem de saúde."; exit 0; }
if [ -z "${PROMETHEUS_URL:-}" ]; then
  aviso "metricas.consulta preenchida, mas sem o secret PROMETHEUS_URL: pulei as métricas."
  exit 0
fi
LIMITE="$(cfg '.metricas.limite')"
auth=()
[ -n "${PROMETHEUS_TOKEN:-}" ] && auth=(-H "Authorization: Bearer $PROMETHEUS_TOKEN")
resp="$(curl -sf --max-time 20 "${auth[@]}" --get --data-urlencode "query=$CONSULTA" "${PROMETHEUS_URL%/}/api/v1/query")" \
  || erro "Não consegui consultar o Prometheus em $PROMETHEUS_URL."
valor="$(jq -r '.data.result[0].value[1] // "0"' <<< "$resp")"
echo "métrica: $valor (limite: $LIMITE)"
if awk -v v="$valor" -v l="$LIMITE" 'BEGIN { exit !(v + 0 > l + 0) }'; then
  erro "A métrica passou do limite: $valor > $LIMITE."
fi
