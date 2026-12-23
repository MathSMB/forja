#!/usr/bin/env bash
# deploy · leva uma versão a um ambiente, em etapas, e volta sozinho se ela não aguentar.
# Uso: bash deploy/etapas.sh <ambiente> <versao>
#
#   1. registra o deploy no GitHub (aba Deployments) como em andamento;
#   2. provedor.sh subir: a versão sobe (sem tráfego, se a hospedagem dividir tráfego);
#   3. confere a saúde na URL só dela;
#   4. para cada etapa (produção: `etapas` do config, por exemplo 10, 50, 100; outros: 100):
#      manda o tráfego, espera `espera_minutos` e confere saúde e métricas;
#   5. tudo certo: marca success. Deu errado em produção: voltar.sh para a última versão boa.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
set -E # o trap de erro vale dentro das funções também

AMB="${1:?uso: etapas.sh <ambiente> <versao>}"; VERSAO="${2:?versao}"
P="$DEPLOY_DIR/provedor.sh"; V="$DEPLOY_DIR/versoes.sh"; S="$DEPLOY_DIR/saude.sh"

# chama o provedor e devolve a URL que ele publicou com `saida url`
provedor_url() {
  local tmp rc=0; tmp="$(mktemp)"
  GITHUB_OUTPUT="$tmp" bash "$P" "$@" >&2 || rc=$?
  sed -n 's/^url=//p' "$tmp" | tail -n1
  rm -f "$tmp"
  return "$rc"
}

if [ "$AMB" = producao ] && [ "$(bash "$P" divide-trafego)" = sim ]; then
  mapfile -t ETAPAS < <(jq -r '(.etapas // [100])[]' "$DEPLOY_CONFIG")
else
  ETAPAS=(100)
fi
[ "${ETAPAS[-1]}" = 100 ] || ETAPAS+=(100)
ESPERA=0
[ "$AMB" = producao ] && ESPERA="$(cfg '.espera_minutos')"
PUBLICA="$(cfg ".ambientes.$AMB.url")"

ANTERIOR="$(bash "$V" anterior "$AMB" "$VERSAO" || true)"
ID="$(bash "$V" registrar "$AMB" "$VERSAO" "deploy")"
bash "$V" estado "$ID" in_progress
URL=""
# O saude.sh usa isto para comparar a versão nova com a anterior.
DEPLOY_VERSAO_ANTERIOR="$(cut -f1 <<< "$ANTERIOR")"
DEPLOY_INICIO="$(date -u +%s)"
export DEPLOY_VERSAO_ANTERIOR DEPLOY_INICIO

falhou() {
  local codigo=$?
  trap - ERR
  set +e
  echo "::error::$VERSAO falhou em $AMB."
  bash "$V" estado "$ID" failure "$URL"
  resumo "### ❌ $VERSAO não passou em $AMB"
  if [ "$AMB" = producao ] && [ "$(cfg '.rollback.automatico')" != false ] && [ -n "$ANTERIOR" ]; then
    saida precisou_voltar sim # o workflow abre a issue e prepara o revert
    resumo "Voltando para $(cut -f1 <<< "$ANTERIOR")."
    bash "$DEPLOY_DIR/voltar.sh" "$AMB" "$VERSAO" "a versão não passou nas etapas do deploy"
  elif [ -z "$ANTERIOR" ]; then
    resumo "Não há versão anterior registrada para voltar. Confira o ambiente à mão."
  fi
  exit "$codigo"
}
trap falhou ERR

resumo "### 🚀 $VERSAO em $AMB"
URL="$(provedor_url subir "$AMB" "$VERSAO")"
resumo "- subiu: ${URL:-sem URL própria}"
if [ -n "$URL" ] && [ "$URL" != "$PUBLICA" ]; then
  bash "$S" "$URL"
  resumo "- saúde da versão nova: ok"
fi

for i in "${!ETAPAS[@]}"; do
  pct="${ETAPAS[$i]}"
  ETAPA_INDICE="$i" DEPLOY_URL_CANDIDATA="$URL" DEPLOY_VERSAO="$VERSAO" bash "$P" trafego "$AMB" "$pct"
  if [ "${ESPERA:-0}" -gt 0 ]; then
    echo "Etapa $pct%: observando por $ESPERA minuto(s)."
    sleep $(( ESPERA * 60 ))
  fi
  DEPLOY_VERSAO="$VERSAO" bash "$S" "${PUBLICA:-$URL}" --metricas
  resumo "- etapa $pct%: ok"
done

trap - ERR
bash "$V" estado "$ID" success "${URL:-$PUBLICA}"
resumo "### ✅ $VERSAO no ar em $AMB"
