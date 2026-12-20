#!/usr/bin/env bash
# deploy · mantém UM comentário do preview no PR (cria na primeira vez, depois só edita).
# Uso: bash deploy/comentar-preview.sh <pr> <url> <sha> <success|failure|cancelled|removido>
# Precisa de GH_TOKEN (pull-requests: write) e GH_REPO.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

PR="${1:?pr}"; URL="${2:-}"; SHA="${3:-}"; RESULTADO="${4:?resultado}"
MARCA="<!-- forja-deploy-preview -->"
case "$RESULTADO" in
  success)  CORPO="🔎 **Preview no ar:** $URL"$'\n\n'"Versão: \`${SHA::7}\`. Atualiza sozinho a cada push e some quando o PR fechar." ;;
  removido) CORPO="🧹 Preview apagado: o PR fechou." ;;
  *)        CORPO="⚠️ **O preview não subiu** (\`${SHA::7}\`). Veja os logs do workflow deploy-preview."
            [ -n "$URL" ] && CORPO+=$'\n\n'"URL que ele tentou: $URL" ;;
esac
CORPO="$MARCA"$'\n'"$CORPO"

ID="$(gh api "repos/$GH_REPO/issues/$PR/comments?per_page=100" \
  --jq "[.[] | select(.body | startswith(\"$MARCA\"))][0].id // empty")"
if [ -n "$ID" ]; then
  gh api -X PATCH "repos/$GH_REPO/issues/comments/$ID" -f body="$CORPO" --silent
elif [ "$RESULTADO" != removido ]; then
  gh api -X POST "repos/$GH_REPO/issues/$PR/comments" -f body="$CORPO" --silent
fi
