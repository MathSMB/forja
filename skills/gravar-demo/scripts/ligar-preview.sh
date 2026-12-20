#!/usr/bin/env bash
# gravar-demo · liga o preview do PR (skill deploy) à gravação: acrescenta o job `demo` no
# .github/workflows/deploy-preview.yml, que chama o demo-pr.yml com a URL do preview.
# Uso: bash ligar-preview.sh [raiz-do-repo]   (não faz nada se já estiver ligado ou faltar algum lado)
# A skill deploy chama este mesmo trecho quando é instalada depois da gravar-demo.
set -euo pipefail
R="${1:-.}"
P="$R/.github/workflows/deploy-preview.yml"
[ -f "$P" ] && [ -f "$R/.github/workflows/demo-pr.yml" ] || exit 0
grep -q '^  demo:' "$P" && exit 0
# Previews antigos não expõem a URL: põe o outputs no job preview.
if ! grep -q 'url: \${{ steps.p.outputs.url }}' "$P"; then
  awk '{print} /^  preview:$/ {f=1} f && /^    timeout-minutes:/ {print "    outputs:\n      url: ${{ steps.p.outputs.url }}"; f=0}' "$P" > "$P.novo" && mv "$P.novo" "$P"
fi
cat >> "$P" <<'YAML'

  # Grava prints de antes/depois e um vídeo das telas que o PR mudou, neste preview (skill gravar-demo).
  demo:
    needs: preview
    if: ${{ needs.preview.outputs.url != '' }}
    permissions:
      contents: write
      pull-requests: write
    uses: ./.github/workflows/demo-pr.yml
    with:
      url: ${{ needs.preview.outputs.url }}
    secrets: inherit
YAML
echo "ligado"
