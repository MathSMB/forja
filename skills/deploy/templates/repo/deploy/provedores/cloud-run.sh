#!/usr/bin/env bash
# deploy · adaptador para o Google Cloud Run, pela CLI gcloud.
#
# É o único dos prontos com divisão de tráfego de verdade: a revisão nova sobe com --no-traffic e
# uma tag (v1-4-0), a saúde é conferida na URL só dela (https://v1-4-0---servico-xxx.run.app) e o
# tráfego sobe nas etapas do config (10%, 50%, 100%). Voltar é mandar 100% para a tag anterior:
# instantâneo, sem build. Preview: revisão com tag pr-<n> e sem tráfego no serviço de preview.
#
# Login sem chave: Workload Identity Federation (o job precisa de id-token: write).
# Variáveis do ambiente no GitHub: GCP_PROJETO, GCP_REGIAO, GCP_WIF_PROVEDOR
#   (projects/<número>/locations/global/workloadIdentityPools/<pool>/providers/<provedor>),
#   GCP_CONTA_SERVICO (conta de serviço com Cloud Run Admin, Artifact Registry Writer e
#   Service Account User). Imagens em cloud_run.repositorio, por exemplo
#   southamerica-east1-docker.pkg.dev/<projeto>/<repositorio>/app.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

acao="${1:?ação}"; shift

entrar() {
  precisa GCP_PROJETO GCP_REGIAO GCP_WIF_PROVEDOR GCP_CONTA_SERVICO \
    ACTIONS_ID_TOKEN_REQUEST_URL ACTIONS_ID_TOKEN_REQUEST_TOKEN
  command -v gcloud > /dev/null || erro "gcloud não está no runner. Use ubuntu-latest ou instale o Google Cloud CLI."
  local cred="$RUNNER_TEMP/gcp-wif.json" aud="//iam.googleapis.com/$GCP_WIF_PROVEDOR"
  # Mesmo arquivo que a action google-github-actions/auth gera: troca o token OIDC do GitHub
  # por um token do Google, sem chave guardada em secret.
  jq -n --arg aud "$aud" --arg sa "$GCP_CONTA_SERVICO" \
    --arg url "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=https://iam.googleapis.com/$GCP_WIF_PROVEDOR" \
    --arg tok "$ACTIONS_ID_TOKEN_REQUEST_TOKEN" '{
      type: "external_account", audience: $aud,
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
      token_url: "https://sts.googleapis.com/v1/token",
      service_account_impersonation_url: "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/\($sa):generateAccessToken",
      credential_source: {url: $url, headers: {Authorization: "Bearer \($tok)"},
                          format: {type: "json", subject_token_field_name: "value"}}}' > "$cred"
  gcloud auth login --cred-file="$cred" --quiet > /dev/null
  gcloud config set project "$GCP_PROJETO" --quiet > /dev/null
}

servico_de() { local s; s="$(cfg ".ambientes.$1.servico")"; [ -n "$s" ] || erro "Falta ambientes.$1.servico no config.json."; echo "$s"; }
imagem() {
  local r; r="$(cfg '.cloud_run.repositorio')"; [ -n "$r" ] || erro "Falta cloud_run.repositorio no config.json."
  echo "$r:$(slug "$1")"
}
run() { gcloud run "$@" --region "$GCP_REGIAO" --quiet; }
# URL da tag: o Cloud Run lista em status.traffic[].url
url_da_tag() { run services describe "$1" --format=json | jq -r --arg t "$2" '.status.traffic[] | select(.tag == $t) | .url' | head -n1; }

case "$acao" in
  divide-trafego) echo sim ;;

  construir)
    versao="${1:?versao}"; entrar
    img="$(imagem "$versao")"
    gcloud auth configure-docker "${img%%/*}" --quiet > /dev/null
    contexto="$(cfg '.construir.contexto')"; dockerfile="$(cfg '.construir.dockerfile')"
    docker build -t "$img" -f "${dockerfile:-Dockerfile}" "${contexto:-.}"
    docker push "$img"
    saida imagem "$img"
    ;;

  subir)
    amb="${1:?ambiente}"; versao="${2:?versao}"; entrar
    svc="$(servico_de "$amb")"; tag="$(slug "$versao")"
    run deploy "$svc" --image "$(imagem "$versao")" --no-traffic --tag "$tag"
    saida url "$(url_da_tag "$svc" "$tag")"
    ;;

  trafego)
    amb="${1:?ambiente}"; pct="${2:?pct}"; entrar
    svc="$(servico_de "$amb")"; tag="$(slug "${DEPLOY_VERSAO:?DEPLOY_VERSAO vazia}")"
    run services update-traffic "$svc" --to-tags "$tag=$pct"
    ;;

  voltar)
    amb="${1:?ambiente}"; versao="${2:?versao}"; entrar
    svc="$(servico_de "$amb")"
    # A revisão antiga continua lá, com a tag dela. Se a tag sumiu, sobe a imagem de novo.
    if [ -n "$(url_da_tag "$svc" "$(slug "$versao")")" ]; then
      run services update-traffic "$svc" --to-tags "$(slug "$versao")=100"
    else
      run deploy "$svc" --image "$(imagem "$versao")" --tag "$(slug "$versao")"
    fi
    saida url "$(cfg ".ambientes.$amb.url")"
    ;;

  preview)
    pr="${1:?pr}"; versao="${2:?versao}"; entrar
    svc="$(cfg '.preview.servico')"; [ -n "$svc" ] || erro "Falta preview.servico no config.json."
    run deploy "$svc" --image "$(imagem "$versao")" --no-traffic --tag "pr-$pr"
    saida url "$(url_da_tag "$svc" "pr-$pr")"
    ;;

  remover-preview)
    pr="${1:?pr}"; entrar
    run services update-traffic "$(cfg '.preview.servico')" --remove-tags "pr-$pr" || echo "pr-$pr já não tinha tag."
    ;;

  *) erro "ação desconhecida: $acao" ;;
esac
