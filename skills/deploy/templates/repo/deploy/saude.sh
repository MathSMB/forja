#!/usr/bin/env bash
# deploy · confere se uma versão está saudável.
# Uso: bash deploy/saude.sh <url-base> [--metricas]
#   1. Chama <url-base><saude.caminho> até dar 2xx `saude.tentativas` vezes seguidas
#      (falha se não conseguir dentro de `saude.limite_tentativas`).
#   2. Com --metricas, faz ao Prometheus cada consulta de `metricas.consultas` do config.json e falha
#      se alguma passar do limite. Cada item:
#        nome        aparece no log e no resumo
#        consulta    PromQL que devolve um número só. {{versao}} vira a versão nova
#        limite      valor máximo aceito (opcional se houver piora_max)
#        piora_max   quantas vezes pior que a versão anterior é aceito (1.5 = até 50% pior; opcional).
#                    Se a consulta usa {{versao}}, compara com a mesma conta da versão anterior; senão,
#                    com o valor de antes do deploy começar (DEPLOY_INICIO)
#      `metricas.sem_dados`: "avisar" (padrão) ou "falhar", quando o Prometheus não devolve número.
#      O formato antigo (`metricas.consulta` + `metricas.limite`) continua valendo.
#      Secrets: PROMETHEUS_URL e, se precisar, PROMETHEUS_TOKEN.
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
CONSULTAS="$(jq -c '(.metricas // {}) as $m
  | (($m.consultas // []) + (if ($m.consulta // "") != "" then [{nome: "métrica", consulta: $m.consulta, limite: ($m.limite // 0.02)}] else [] end))
  | .[] | select((.consulta // "") != "")' "$DEPLOY_CONFIG")"
[ -n "$CONSULTAS" ] || { echo "Sem consultas em metricas no config: só a checagem de saúde."; exit 0; }
if [ -z "${PROMETHEUS_URL:-}" ]; then
  aviso "Há consultas em metricas, mas falta o secret PROMETHEUS_URL no ambiente do GitHub: esta etapa só conferiu a saúde, NÃO as métricas."
  resumo "- ⚠️ métricas não conferidas: falta o secret PROMETHEUS_URL"
  exit 0
fi
SEM_DADOS="$(cfg '.metricas.sem_dados')"
auth=()
[ -n "${PROMETHEUS_TOKEN:-}" ] && auth=(-H "Authorization: Bearer $PROMETHEUS_TOKEN")

# perguntar <consulta> [instante] -> o número, ou vazio se não houver dado
perguntar() {
  local extra=() resp
  [ -n "${2:-}" ] && extra=(--data-urlencode "time=$2")
  resp="$(curl -sf --max-time 20 "${auth[@]}" --get --data-urlencode "query=$1" "${extra[@]}" "${PROMETHEUS_URL%/}/api/v1/query")" \
    || erro "Não consegui consultar o Prometheus."
  # Sem requisição na janela o Prometheus responde vazio ou NaN: não é zero, é "não sei".
  jq -r '.data.result[0].value[1] // "" | if test("^[-+]?[0-9.]+([eE][-+]?[0-9]+)?$") then . else "" end' <<< "$resp"
}
maior() { awk -v a="$1" -v b="$2" 'BEGIN { exit !(a + 0 > b + 0) }'; }

ruins=()
while IFS= read -r item; do
  nome="$(jq -r '.nome // .consulta' <<< "$item")"
  modelo="$(jq -r '.consulta' <<< "$item")"
  limite="$(jq -r '.limite // empty' <<< "$item")"
  piora="$(jq -r '.piora_max // empty' <<< "$item")"
  [ -n "$limite$piora" ] || erro "A consulta '$nome' precisa de limite ou piora_max no config.json."
  valor="$(perguntar "${modelo//'{{versao}}'/${DEPLOY_VERSAO:-}}")"
  if [ -z "$valor" ]; then
    if [ "$SEM_DADOS" = falhar ]; then ruins+=("$nome: sem dados"); else
      aviso "$nome: o Prometheus não devolveu número (sem tráfego, ou consulta errada). Não dá para saber se piorou."
      resumo "- ⚠️ $nome: sem dados"
    fi
    continue
  fi
  echo "$nome: $valor (limite: ${limite:-nenhum})"
  if [ -n "$limite" ] && maior "$valor" "$limite"; then ruins+=("$nome: $valor > $limite"); continue; fi
  [ -n "$piora" ] || continue
  antes=""
  if [[ "$modelo" == *'{{versao}}'* ]]; then
    [ -n "${DEPLOY_VERSAO_ANTERIOR:-}" ] && antes="$(perguntar "${modelo//'{{versao}}'/$DEPLOY_VERSAO_ANTERIOR}")"
  elif [ -n "${DEPLOY_INICIO:-}" ]; then
    antes="$(perguntar "$modelo" "$DEPLOY_INICIO")"
  fi
  # Sem referência, ou referência zero, não dá para falar em "vezes pior": vale só o limite.
  if [ -z "$antes" ] || ! maior "$antes" 0; then echo "$nome: sem valor anterior para comparar."; continue; fi
  teto="$(awk -v a="$antes" -v p="$piora" 'BEGIN { print a * p }')"
  echo "$nome: antes $antes, aceito até $teto"
  if maior "$valor" "$teto"; then ruins+=("$nome: $valor, mais que ${piora}x o anterior ($antes)"); fi
done <<< "$CONSULTAS"

if [ ${#ruins[@]} -gt 0 ]; then
  for r in "${ruins[@]}"; do resumo "- ❌ $r"; done
  erro "Métrica fora do limite: $(IFS=';'; echo "${ruins[*]}")"
fi
