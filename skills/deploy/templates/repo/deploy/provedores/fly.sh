#!/usr/bin/env bash
# deploy · adaptador para o Fly.io, pela CLI flyctl.
#
# Cada ambiente é um app do Fly (ambientes.<amb>.app). A imagem ganha o rótulo da versão
# (registry.fly.io/<app>:<versao>), então voltar é subir de novo essa imagem, sem build.
# O Fly não divide tráfego por porcentagem; a estratégia `canary` (padrão aqui) sobe uma máquina
# com a versão nova, confere a saúde dela e só então troca as outras. As etapas viram uma só.
# Preview: um app descartável <preview.app>-pr-<n>, apagado quando o PR fecha.
#
# Secrets: FLY_API_TOKEN (em cada ambiente do GitHub). Variável opcional: FLY_ORG.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

acao="${1:?ação}"; shift

fly() {
  precisa FLY_API_TOKEN
  if ! command -v flyctl > /dev/null; then
    curl -fsSL https://fly.io/install.sh | sh > /dev/null
    export PATH="$HOME/.fly/bin:$PATH"
  fi
  flyctl "$@"
}
app_de() { local a; a="$(cfg ".ambientes.$1.app")"; [ -n "$a" ] || erro "Falta ambientes.$1.app no config.json."; echo "$a"; }
url_de() { local u; u="$(cfg ".ambientes.$1.url")"; echo "${u:-https://$2.fly.dev}"; }

case "$acao" in
  divide-trafego) echo nao ;;

  construir) echo "Fly: o build acontece no subir (builder remoto do Fly)." ;;

  subir)
    amb="${1:?ambiente}"; versao="${2:?versao}"; app="$(app_de "$amb")"
    estrategia="$(cfg '.fly.estrategia')"
    fly deploy --app "$app" --remote-only --image-label "$(slug "$versao")" \
      --strategy "${estrategia:-canary}" --wait-timeout 10m
    saida url "$(url_de "$amb" "$app")"
    ;;

  trafego) echo "Fly sem divisão de tráfego: a estratégia canary já conferiu a primeira máquina." ;;

  voltar)
    amb="${1:?ambiente}"; versao="${2:?versao}"; app="$(app_de "$amb")"
    fly deploy --app "$app" --image "registry.fly.io/$app:$(slug "$versao")" --strategy immediate
    saida url "$(url_de "$amb" "$app")"
    ;;

  preview)
    pr="${1:?pr}"; base="$(cfg '.preview.app')"; [ -n "$base" ] || erro "Falta preview.app no config.json."
    app="$base-pr-$pr"
    fly apps list --json | jq -e --arg a "$app" '.[] | select(.Name == $a)' > /dev/null \
      || fly apps create "$app" --org "${FLY_ORG:-personal}"
    fly deploy --app "$app" --remote-only --ha=false --image-label "pr-$pr"
    saida url "https://$app.fly.dev"
    ;;

  remover-preview)
    pr="${1:?pr}"; app="$(cfg '.preview.app')-pr-$pr"
    fly apps destroy "$app" --yes || echo "$app já não existia."
    ;;

  *) erro "ação desconhecida: $acao" ;;
esac
