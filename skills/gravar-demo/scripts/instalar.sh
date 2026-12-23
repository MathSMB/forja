#!/usr/bin/env bash
# gravar-demo · instala a gravação automática por PR no repositório atual.
# Uso: bash instalar.sh [--forcar]
#   --forcar  sobrescreve arquivos que já existem (cuidado)
# Copia .github/workflows/demo-pr.yml e demo/, adivinha como subir o app (package.json) e, se a
# skill deploy já estiver instalada, liga a gravação ao preview do PR.
# Não mexe em configurações do GitHub; secrets (DEMO_SESSAO, DEMO_ENV, chave de IA) ficam com você.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ORIGEM="$AQUI/templates/repo"
DESTINO="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "ERRO: rode dentro de um repositório git."; exit 1; }
command -v jq > /dev/null || { echo "ERRO: precisa do jq instalado."; exit 1; }
FORCAR=0
for a in "$@"; do case "$a" in --forcar) FORCAR=1 ;; *) echo "argumento desconhecido: $a"; exit 1 ;; esac; done
cd "$DESTINO"

criados=(); pulados=()
grava() {
  local rel="$1" alvo="$DESTINO/$1"
  if [ -e "$alvo" ] && [ "$FORCAR" = 0 ]; then pulados+=("$rel"); cat > /dev/null; return; fi
  mkdir -p "$(dirname "$alvo")"
  cat > "$alvo"
  case "$rel" in *.sh|*.mjs) chmod +x "$alvo" ;; esac
  criados+=("$rel")
}

grava .github/workflows/demo-pr.yml < "$ORIGEM/.github/workflows/demo-pr.yml"
for f in roteiro.mjs gravar.mjs comentario.mjs comparar.mjs aceitar-tela.sh subir.sh editar.sh publicar.sh; do
  grava "demo/$f" < "$ORIGEM/demo/$f"
done

# Como subir o app no CI, a partir do package.json (a skill confere e ajusta com você).
INSTALAR="npm ci"; INICIAR=""; URL="http://localhost:3000"; STACK="desconhecida"
if [ -f package.json ]; then
  [ -f pnpm-lock.yaml ] && INSTALAR="corepack enable && pnpm install --frozen-lockfile"
  [ -f yarn.lock ] && INSTALAR="corepack enable && yarn install --immutable"
  [ -f package-lock.json ] || [ -f pnpm-lock.yaml ] || [ -f yarn.lock ] || INSTALAR="npm install"
  tem() { jq -e --arg d "$1" '(.dependencies // {})[$d] or (.devDependencies // {})[$d]' package.json > /dev/null; }
  script() { jq -e --arg s "$1" '(.scripts // {})[$s]' package.json > /dev/null; }
  if tem next; then STACK=next; INICIAR="npm run build && npx next start -p 3000"
  elif tem vite; then STACK=vite; INICIAR="npm run build && npx vite preview --port 4173 --strictPort"; URL="http://localhost:4173"
  elif tem @angular/core; then STACK=angular; INICIAR="npx ng serve --port 4200"; URL="http://localhost:4200"
  elif script start; then STACK=node; INICIAR="npm start"
  fi
fi
CFG="$(jq --arg i "$INSTALAR" --arg s "$INICIAR" --arg u "$URL" \
  '.local.instalar = $i | .local.iniciar = $s | .local.url = $u' "$ORIGEM/demo/config.json")"
grava demo/config.json <<< "$CFG"

LIGOU="$(bash "$AQUI/scripts/ligar-preview.sh" "$DESTINO")"

echo "== gravar-demo instalado em $DESTINO"
echo "   app: $STACK | sobe com: ${INICIAR:-(preencha local.iniciar no demo/config.json)} | url: $URL"
echo "-- criados (${#criados[@]}):"; printf '   %s\n' "${criados[@]:-}"
echo "-- já existiam, NÃO mexi (${#pulados[@]}):"; printf '   %s\n' "${pulados[@]:-}"
if [ "$LIGOU" = ligado ]; then echo "-- deploy-preview.yml: job demo grava cada preview que sobe"
elif [ -f .github/workflows/deploy-preview.yml ]; then echo "-- deploy-preview.yml já chamava a gravação"
else echo "-- sem preview (skill deploy): o app sobe no próprio CI para gravar"; fi
echo "-- falta: listar as telas (nome, rota, arquivos) em demo/config.json"
