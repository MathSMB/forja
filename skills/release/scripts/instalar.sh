#!/usr/bin/env bash
# release · copia os templates para o repositório atual e preenche o que dá para descobrir sozinho.
# Uso: bash instalar.sh [--tipo node|python|go|rust|maven|php|dart|helm|simple] [--versao 1.2.3] [--forcar]
#   --tipo    tipo de projeto do release-please (padrão: detectado pelos arquivos da raiz)
#   --versao  versão atual (padrão: última tag semver, depois a versão do package.json, senão 0.0.0)
#   --forcar  sobrescreve arquivos que já existem (cuidado)
# Não mexe em configurações do GitHub; isso fica para a skill, com a aprovação do usuário.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ORIGEM="$AQUI/templates/repo"
DESTINO="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "ERRO: rode dentro de um repositório git."; exit 1; }

TIPO=""; VERSAO=""; FORCAR=0
while [ $# -gt 0 ]; do
  case "$1" in
    --tipo) TIPO="${2:?--tipo precisa de um valor}"; shift 2 ;;
    --versao) VERSAO="${2:?--versao precisa de um valor}"; shift 2 ;;
    --forcar) FORCAR=1; shift ;;
    *) echo "argumento desconhecido: $1"; exit 1 ;;
  esac
done
cd "$DESTINO"

# Branch principal: a que o origin aponta; sem origin, a atual.
BRANCH="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')" || true
[ -n "$BRANCH" ] || BRANCH="$(git branch --show-current)"
[ -n "$BRANCH" ] || BRANCH=main

# Tipo de projeto pelo arquivo de versão que existe na raiz.
if [ -z "$TIPO" ]; then
  if   [ -f package.json ];   then TIPO=node
  elif [ -f pyproject.toml ]; then TIPO=python
  elif [ -f go.mod ];         then TIPO=go
  elif [ -f Cargo.toml ];     then TIPO=rust
  elif [ -f pom.xml ];        then TIPO=maven
  elif [ -f composer.json ];  then TIPO=php
  elif [ -f pubspec.yaml ];   then TIPO=dart
  elif [ -f Chart.yaml ];     then TIPO=helm
  else TIPO=simple; fi
fi

# Versão atual e se as tags usam "v".
COM_V=true
ULTIMA_TAG="$(git tag --list --sort=-v:refname | grep -E '^v?[0-9]+\.[0-9]+\.[0-9]+$' | head -1 || true)"
if [ -z "$VERSAO" ]; then
  if [ -n "$ULTIMA_TAG" ]; then VERSAO="${ULTIMA_TAG#v}"
  elif [ -f package.json ]; then VERSAO="$(node -p 'require("./package.json").version || ""' 2>/dev/null || true)"; fi
  [ -n "$VERSAO" ] || VERSAO=0.0.0
fi
if [ -n "$ULTIMA_TAG" ] && [ "${ULTIMA_TAG#v}" = "$ULTIMA_TAG" ]; then COM_V=false; fi
echo "$VERSAO" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$' || { echo "ERRO: versão inválida: $VERSAO"; exit 1; }

# Sem release anterior, o changelog começa daqui, e não do primeiro commit do repositório.
SHA="$(git rev-parse HEAD 2>/dev/null || true)"

criados=(); pulados=()
cd "$ORIGEM"
while IFS= read -r -d '' f; do
  rel="${f#./}"
  alvo="$DESTINO/$rel"
  if [ -e "$alvo" ] && [ "$FORCAR" = 0 ]; then pulados+=("$rel"); continue; fi
  mkdir -p "$(dirname "$alvo")"
  sed -e "s#__DEFAULT_BRANCH__#$BRANCH#g" -e "s#__RELEASE_TYPE__#$TIPO#g" \
      -e "s#__VERSAO_ATUAL__#$VERSAO#g" -e "s#__BOOTSTRAP_SHA__#$SHA#g" \
      -e "s#\"include-v-in-tag\": true#\"include-v-in-tag\": $COM_V#" "$f" > "$alvo"
  criados+=("$rel")
done < <(find . -type f -print0 | sort -z)

# Sem commit ainda, não há bootstrap-sha.
if [ -z "$SHA" ] && [ -f "$DESTINO/release-please-config.json" ]; then
  sed -i.bak '/"bootstrap-sha"/d' "$DESTINO/release-please-config.json" && rm -f "$DESTINO/release-please-config.json.bak"
fi

echo "== release instalada em $DESTINO"
echo "   branch principal: $BRANCH | tipo: $TIPO | versão atual: $VERSAO | tag com v: $COM_V"
echo "-- criados (${#criados[@]}):";  printf '   %s\n' "${criados[@]:-}"
echo "-- já existiam, NÃO mexi (${#pulados[@]}):"; printf '   %s\n' "${pulados[@]:-}"
echo "-- placeholders que sobraram:"
grep -ln "__[A-Z_]*__" "$DESTINO/release-please-config.json" "$DESTINO/.release-please-manifest.json" \
  "$DESTINO/.github/workflows/release.yml" "$DESTINO/.github/workflows/titulo-do-pr.yml" 2>/dev/null \
  | sed "s#^$DESTINO/#   #" || echo "   nenhum"
