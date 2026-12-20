#!/usr/bin/env bash
# deploy · histórico de versões por ambiente, guardado nos Deployments do GitHub.
# Cada deploy vira um registro (ref = tag da versão; a URL fica no status). É daqui que o rollback
# descobre para qual versão voltar, sem depender de arquivo no servidor.
#
#   versoes.sh registrar <ambiente> <versao> [motivo]     -> imprime o id do registro
#   versoes.sh estado <id> <in_progress|success|failure> [url]
#   versoes.sh atual <ambiente>                           -> "versao<TAB>url<TAB>quando" da versão no ar
#   versoes.sh anterior <ambiente> <versao-a-ignorar>     -> "versao<TAB>url" da última boa antes dela
#   versoes.sh marcar-ruim <ambiente> <versao>            -> nunca mais volta para ela
#
# Precisa de GH_TOKEN (permissão deployments) e GITHUB_REPOSITORY.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

R="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY vazio}"
acao="${1:-}"; shift || true

# Estado mais recente de um registro (success, failure, inactive, in_progress...)
ultimo_estado() { gh api "repos/$R/deployments/$1/statuses?per_page=1" --jq '.[0].state // "nenhum"'; }

# Lista "id<TAB>versao<TAB>quando" dos registros de um ambiente, do mais novo ao mais velho
registros() {
  gh api "repos/$R/deployments?environment=$1&per_page=30" \
    --jq '.[] | [.id, .ref, .created_at] | @tsv'
}

case "$acao" in
  registrar)
    amb="${1:?ambiente}"; versao="${2:?versao}"; motivo="${3:-deploy}"
    jq -n --arg ref "$versao" --arg env "$amb" --arg motivo "$motivo" \
      '{ref: $ref, environment: $env, auto_merge: false, required_contexts: [],
        production_environment: ($env == "producao"), transient_environment: false,
        description: $motivo, payload: {versao: $ref, motivo: $motivo}}' \
      | gh api -X POST "repos/$R/deployments" --input - --jq '.id'
    ;;
  estado)
    id="${1:?id}"; estado="${2:?estado}"; url="${3:-}"
    args=(-f state="$estado" -F auto_inactive=true)
    [ -n "$url" ] && args+=(-f environment_url="$url")
    gh api -X POST "repos/$R/deployments/$id/statuses" "${args[@]}" --silent
    ;;
  atual)
    amb="${1:?ambiente}"
    while IFS=$'\t' read -r id versao quando; do
      [ -n "$id" ] || continue
      if [ "$(ultimo_estado "$id")" = success ]; then
        url="$(gh api "repos/$R/deployments/$id/statuses?per_page=1" --jq '.[0].environment_url // ""')"
        printf '%s\t%s\t%s\n' "$versao" "$url" "$quando"; exit 0
      fi
    done < <(registros "$amb")
    exit 1
    ;;
  anterior)
    amb="${1:?ambiente}"; ignorar="${2:-}"
    # Boa = o último estado é success ou inactive (foi substituída por outra, sem falhar).
    # Uma versão que sofreu rollback ganha o estado failure e nunca é escolhida de novo.
    while IFS=$'\t' read -r id versao _; do
      [ -n "$id" ] && [ "$versao" != "$ignorar" ] || continue
      estado="$(ultimo_estado "$id")"
      if [ "$estado" = success ] || [ "$estado" = inactive ]; then
        url="$(gh api "repos/$R/deployments/$id/statuses?per_page=10" \
          --jq '[.[] | select(.environment_url != null and .environment_url != "")][0].environment_url // ""')"
        printf '%s\t%s\n' "$versao" "$url"; exit 0
      fi
    done < <(registros "$amb")
    exit 1
    ;;
  marcar-ruim)
    # Marca como failure todos os registros de uma versão, para o rollback nunca voltar para ela.
    amb="${1:?ambiente}"; versao="${2:?versao}"
    while IFS=$'\t' read -r id v _; do
      [ "$v" = "$versao" ] || continue
      gh api -X POST "repos/$R/deployments/$id/statuses" -f state=failure \
        -f description="voltou: problema em produção" --silent
    done < <(registros "$amb")
    ;;
  *) erro "uso: versoes.sh registrar|estado|atual|anterior|marcar-ruim ..." ;;
esac
