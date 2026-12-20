#!/usr/bin/env bash
# deploy · adaptador para VPS (ou servidor próprio) com Docker Compose, por SSH.
#
# Como funciona: o GitHub Actions constrói a imagem e publica no GitHub Container Registry
# (ghcr.io/dono/repo:versao). No servidor, troca a linha IMAGEM= do .env da pasta do ambiente e
# roda `docker compose up -d --wait`, que só termina quando o healthcheck do container passa.
# Voltar é a mesma coisa com a imagem anterior, que continua no registry: leva segundos.
#
# Não divide tráfego: as "etapas" viram uma só (100%), conferida pela saúde e pelas métricas.
#
# No servidor, uma vez por ambiente (a skill explica):
#   - pasta do ambiente (ambientes.<amb>.pasta) com docker-compose.yml usando `image: ${IMAGEM}`
#     e um healthcheck no serviço;
#   - `docker login ghcr.io` com um token só de leitura de pacotes.
# Secrets do ambiente no GitHub: VPS_HOST, VPS_USUARIO, VPS_SSH_CHAVE, VPS_KNOWN_HOSTS
#   (VPS_KNOWN_HOSTS = saída de `ssh-keyscan -t ed25519 <host>`, conferida por você).
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

acao="${1:?ação}"; shift

conectar() {
  precisa VPS_HOST VPS_USUARIO VPS_SSH_CHAVE VPS_KNOWN_HOSTS
  mkdir -p ~/.ssh && chmod 700 ~/.ssh
  printf '%s\n' "$VPS_SSH_CHAVE" > ~/.ssh/deploy && chmod 600 ~/.ssh/deploy
  printf '%s\n' "$VPS_KNOWN_HOSTS" > ~/.ssh/known_hosts
}

# remoto <script> [args...] -> roda o script no servidor com bash, sem interpretar nada aqui
remoto() {
  local script="$1"; shift
  ssh -i ~/.ssh/deploy -o BatchMode=yes -o StrictHostKeyChecking=yes -p "${VPS_PORTA:-22}" \
    "$VPS_USUARIO@$VPS_HOST" bash -s -- "$@" <<< "$script"
}

# shellcheck disable=SC2016 # roda no servidor: as variáveis expandem lá
# No servidor: troca IMAGEM= no .env e sobe. Argumentos: pasta imagem [projeto] [porta]
TROCAR='set -euo pipefail
pasta="$1"; imagem="$2"; projeto="${3:-}"; porta="${4:-}"
mkdir -p "$pasta" && cd "$pasta"
# Preview: cada PR tem a sua subpasta, com cópia do compose e do .env da pasta de previews.
if [ -n "$projeto" ] && [ ! -f docker-compose.yml ]; then
  cp ../docker-compose.yml . && { [ -f ../.env ] && cp ../.env . || true; }
fi
touch .env
grep -v -e "^IMAGEM=" -e "^PORTA=" .env > .env.novo || true
echo "IMAGEM=$imagem" >> .env.novo
[ -n "$porta" ] && echo "PORTA=$porta" >> .env.novo
mv .env.novo .env
args=()
[ -n "$projeto" ] && args=(-p "$projeto")
docker compose "${args[@]}" pull
docker compose "${args[@]}" up -d --remove-orphans --wait --wait-timeout 300
docker image prune -f > /dev/null || true'

# shellcheck disable=SC2016
DERRUBAR='set -euo pipefail
pasta="$1"; projeto="$2"
[ -d "$pasta/$projeto" ] || exit 0
cd "$pasta/$projeto" && docker compose -p "$projeto" down -v --remove-orphans || true
cd .. && rm -rf -- "$projeto"'

case "$acao" in
  divide-trafego) echo nao ;;

  construir)
    versao="${1:?versao}"
    img="$(imagem_ghcr):$(slug "$versao")"
    precisa GITHUB_TOKEN GITHUB_ACTOR
    echo "$GITHUB_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
    contexto="$(cfg '.construir.contexto')"; dockerfile="$(cfg '.construir.dockerfile')"
    docker build -t "$img" -f "${dockerfile:-Dockerfile}" \
      --label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY" \
      --label "org.opencontainers.image.version=$versao" "${contexto:-.}"
    docker push "$img"
    saida imagem "$img"
    ;;

  subir|voltar)
    amb="${1:?ambiente}"; versao="${2:?versao}"
    pasta="$(cfg ".ambientes.$amb.pasta")"; [ -n "$pasta" ] || erro "Falta ambientes.$amb.pasta no config.json."
    conectar
    remoto "$TROCAR" "$pasta" "$(imagem_ghcr):$(slug "$versao")"
    saida url "$(cfg ".ambientes.$amb.url")"
    ;;

  trafego) echo "VPS sem divisão de tráfego: a versão já recebeu 100% no subir." ;;

  preview)
    pr="${1:?pr}"; versao="${2:?versao}"
    pasta="$(cfg '.preview.pasta')"; [ -n "$pasta" ] || erro "Falta preview.pasta no config.json."
    base="$(cfg '.preview.porta_base')"; porta=$(( ${base:-20000} + pr ))
    conectar
    # A pasta de previews precisa de um docker-compose.yml que use ${IMAGEM} e ${PORTA};
    # cada PR ganha uma subpasta pr-N com cópia dele.
    remoto "$TROCAR" "$pasta/pr-$pr" "$(imagem_ghcr):$(slug "$versao")" "pr-$pr" "$porta"
    modelo="$(cfg '.preview.url')"; modelo="${modelo:-http://{host}:{porta}}"
    url="${modelo//\{pr\}/$pr}"; url="${url//\{porta\}/$porta}"; url="${url//\{host\}/$VPS_HOST}"
    saida url "$url"
    ;;

  remover-preview)
    pr="${1:?pr}"
    conectar
    remoto "$DERRUBAR" "$(cfg '.preview.pasta')" "pr-$pr"
    ;;

  *) erro "ação desconhecida: $acao" ;;
esac
