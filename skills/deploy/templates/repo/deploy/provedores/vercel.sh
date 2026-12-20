#!/usr/bin/env bash
# deploy · adaptador para a Vercel, pela CLI oficial (npx vercel).
#
# Produção: o deploy sobe com --prod --skip-domain (no ar, mas sem o domínio), a saúde é conferida
# na URL única dele e só então ele é promovido. Com Rolling Releases ligado (vercel.rolling = true,
# planos Pro e Enterprise), o tráfego sobe nas etapas do config; sem ele, vai de 0 a 100% de uma vez.
# Voltar usa `vercel rollback` para a URL da versão anterior: é instantâneo, sem novo build.
# Homologação: um Custom Environment da Vercel (ambientes.homologacao.alvo, por exemplo "staging").
# Preview: o deploy de preview normal da Vercel, com URL comentada no PR.
#
# Secrets: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID (em cada ambiente do GitHub).
# Desligue o deploy automático da integração Git da Vercel (git.deploymentEnabled: false no
# vercel.json), senão cada push sobe duas vezes e a produção não espera as etapas.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

acao="${1:?ação}"; shift
VERSAO_CLI="$(cfg '.vercel.versao_cli')"
# O token vai pela variável VERCEL_TOKEN (não aparece na linha de comando nem nos logs).
vc() { precisa VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID; npx --yes "vercel@${VERSAO_CLI:-69}" "$@"; }
rolling() { [ "$(cfg '.vercel.rolling')" = "true" ]; }

# construir_e_subir <production|preview> -> build no runner e imprime a URL do deploy.
# Em production, o deploy fica no ar com --skip-domain: o domínio só vem no promote.
construir_e_subir() {
  local amb="$1" build=() deploy=()
  [ "$amb" = production ] && build=(--prod) && deploy=(--prod --skip-domain)
  vc pull --yes --environment="$amb" >&2
  vc build "${build[@]}" >&2
  vc deploy --prebuilt "${deploy[@]}" | tail -n1
}

case "$acao" in
  divide-trafego) rolling && echo sim || echo nao ;;

  construir) echo "Vercel: o build acontece no subir." ;;

  subir)
    amb="${1:?ambiente}"; alvo="$(cfg ".ambientes.$amb.alvo")"
    if [ "$amb" = producao ] || [ "$alvo" = production ]; then
      url="$(construir_e_subir production)"   # no ar, ainda sem o domínio
    else
      [ -n "$alvo" ] || erro "Falta ambientes.$amb.alvo (o Custom Environment da Vercel) no config.json."
      # Custom Environment: a Vercel faz o build e já liga o domínio do ambiente.
      vc pull --yes --environment="$alvo" >&2
      url="$(vc deploy --environment="$alvo" | tail -n1)"
    fi
    saida url "$url"
    ;;

  trafego)
    amb="${1:?ambiente}"; pct="${2:?pct}"; url="${DEPLOY_URL_CANDIDATA:?DEPLOY_URL_CANDIDATA vazia}"
    [ "$amb" = producao ] || { echo "$amb: o Custom Environment já aponta para a versão nova."; exit 0; }
    if ! rolling; then
      if [ "$pct" -lt 100 ]; then echo "Sem Rolling Releases: a etapa de $pct% fica para o próximo passo."; exit 0; fi
      vc promote "$url" --timeout=5m
    elif [ "$pct" -ge 100 ]; then
      vc rolling-release complete --deployment="$url"
    elif [ "${ETAPA_INDICE:-0}" -eq 0 ]; then
      vc rolling-release start --deployment="$url" --yes
    else
      vc rolling-release approve --deployment="$url" --currentStageIndex=$(( ETAPA_INDICE - 1 ))
    fi
    ;;

  voltar)
    amb="${1:?ambiente}"; versao="${2:?versao}"; url="${3:-}"
    [ -n "$url" ] || erro "Sem a URL da versão $versao: não sei para qual deploy da Vercel voltar."
    if rolling && vc rolling-release abort --deployment="$url"; then exit 0; fi
    vc rollback "$url"
    saida url "$url"
    ;;

  preview)
    saida url "$(construir_e_subir preview)"
    ;;

  remover-preview) echo "Vercel: os previews ficam guardados pela própria Vercel; nada a remover." ;;

  *) erro "ação desconhecida: $acao" ;;
esac
