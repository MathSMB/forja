#!/usr/bin/env bash
# gravar-demo · guarda os prints e o vídeo do PR no ramo forja-demos e mantém UM comentário no PR.
# Uso: bash demo/publicar.sh <pr> <pasta-com-a-gravacao>    (publica ou atualiza)
#      bash demo/publicar.sh <pr> --remover                 (PR fechou: apaga a pasta do PR)
# Precisa de GH_TOKEN (contents: write e pull-requests: write), GH_REPO e, ao publicar, SHA.
# O ramo forja-demos tem sempre UM commit só (é refeito a cada publicação), então não incha o repo.
# Não roda código do PR: só copia imagens, vídeo e JSON.
# Instalado pela skill gravar-demo do kit Forja.
set -euo pipefail

PR="${1:?pr}"; ORIGEM="${2:?pasta ou --remover}"
RAMO="${DEMO_RAMO:-forja-demos}"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MARCA="<!-- forja-demo -->"
: "${GH_TOKEN:?}" "${GH_REPO:?}"

AUTH="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
# Vários PRs podem publicar ao mesmo tempo: refaz o commit sobre o que está no ramo e só empurra
# se ninguém mexeu nele nesse meio tempo (--force-with-lease). Se mexeu, tenta de novo.
publicar_ramo() {
  local TMP; TMP="$(mktemp -d)"
  g() { git -C "$TMP" -c "http.https://github.com/.extraheader=$AUTH" "$@"; }
  git init -q "$TMP"
  g remote add origin "${DEMO_REMOTO:-https://github.com/$GH_REPO.git}"
  local ANTIGO=""
  if g fetch -q --depth 1 origin "$RAMO" 2>/dev/null; then g checkout -q FETCH_HEAD; ANTIGO="$(g rev-parse HEAD)"; fi
  rm -rf "${TMP:?}/pr-$PR"
  if [ "$ORIGEM" != --remover ]; then
    mkdir -p "$TMP/pr-$PR"
    find "$ORIGEM" -maxdepth 1 -type f \( -name '*.png' -o -name '*.json' -o -name 'demo.mp4' -o -name 'demo.gif' \) \
      ! -name '.*' -exec cp {} "$TMP/pr-$PR/" \;
  fi
  [ -f "$TMP/README.md" ] || printf '# forja-demos\n\nPrints e vídeos dos PRs, gravados pela skill gravar-demo (kit Forja).\nUma pasta por PR aberto; some quando o PR fecha. Este ramo tem sempre um commit só.\n' > "$TMP/README.md"
  g checkout -q --orphan novo
  g add -A
  g -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
    commit -q -m "demos: PR #$PR" --allow-empty
  local ok=0
  g push -q --force-with-lease="refs/heads/$RAMO:$ANTIGO" origin "HEAD:refs/heads/$RAMO" && ok=1
  rm -rf "$TMP"
  [ "$ok" = 1 ]
}
for t in 1 2 3 4 5; do
  publicar_ramo && break
  [ "$t" = 5 ] && { echo "ERRO: não consegui atualizar o ramo $RAMO."; exit 1; }
  echo "O ramo $RAMO mudou enquanto eu publicava; tentando de novo."; sleep $((t * 3))
done

ID="$(gh api "repos/$GH_REPO/issues/$PR/comments?per_page=100" \
  --jq "[.[] | select(.body | startswith(\"$MARCA\"))][0].id // empty")"
if [ "$ORIGEM" = --remover ]; then
  [ -n "$ID" ] && gh api -X PATCH "repos/$GH_REPO/issues/comments/$ID" \
    -f body="$MARCA"$'\n'"🧹 Demo apagado: o PR fechou. Os arquivos ficam nos artefatos do workflow por 30 dias." --silent
  exit 0
fi
CORPO="$(node "$AQUI/comentario.mjs" --pasta "$ORIGEM" --repo "$GH_REPO" --pr "$PR" --sha "${SHA:?}" --ramo "$RAMO" --run "${RUN_URL:-}")"
if [ -n "$ID" ]; then
  gh api -X PATCH "repos/$GH_REPO/issues/comments/$ID" -f body="$CORPO" --silent
else
  gh api -X POST "repos/$GH_REPO/issues/$PR/comments" -f body="$CORPO" --silent
fi
echo "Demo publicado no PR #$PR (ramo $RAMO, pasta pr-$PR)."
