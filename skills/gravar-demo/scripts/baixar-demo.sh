#!/usr/bin/env bash
# gravar-demo · baixa os prints, o GIF e o vídeo que o workflow demo-pr gravou para um PR.
# Uso: bash baixar-demo.sh <pr> [pasta-destino]   (padrão: .orquestra/demo/pr-<n>)
# Serve para a revisão (sua ou de outra IA) olhar a tela junto com o diff. Precisa do gh logado.
# Imprime o caminho de cada arquivo baixado; código 3 = esse PR não tem demo.
set -euo pipefail
PR="${1:?pr}"; DEST="${2:-.orquestra/demo/pr-$PR}"; RAMO="${DEMO_RAMO:-forja-demos}"
REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
LISTA="$(gh api "repos/$REPO/contents/pr-$PR?ref=$RAMO" --jq '.[] | select(.type=="file") | .path' 2>/dev/null)" \
  || { echo "O PR #$PR não tem demo gravado (ramo $RAMO)."; exit 3; }
mkdir -p "$DEST"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  gh api -H "Accept: application/vnd.github.raw" "repos/$REPO/contents/$f?ref=$RAMO" > "$DEST/$(basename "$f")"
  echo "$DEST/$(basename "$f")"
done <<< "$LISTA"
