#!/usr/bin/env bash
# observabilidade · copia os templates para o repositório atual, sem sobrescrever nada.
# Uso: bash instalar.sh [--sem-incidente] [--forcar]
#   --sem-incidente  não copia o agente de incidente nem o postmortem (workflows, skills e modelo)
#   --forcar         sobrescreve arquivos que já existem (cuidado)
# Saída: lista do que foi criado, pulado (já existia) e o que precisa de ajuste.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ORIGEM="$AQUI/templates/repo"
DESTINO="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "ERRO: rode dentro de um repositório git."; exit 1; }

INCIDENTE=1; FORCAR=0
for a in "$@"; do
  case "$a" in
    --sem-incidente) INCIDENTE=0 ;;
    --forcar) FORCAR=1 ;;
    *) echo "argumento desconhecido: $a"; exit 1 ;;
  esac
done

criados=(); pulados=()
cd "$ORIGEM"
while IFS= read -r -d '' f; do
  rel="${f#./}"
  if [ "$INCIDENTE" = 0 ] && [[ "$rel" == *incidente* || "$rel" == *postmortem* ]]; then continue; fi
  alvo="$DESTINO/$rel"
  if [ -e "$alvo" ] && [ "$FORCAR" = 0 ]; then pulados+=("$rel"); continue; fi
  mkdir -p "$(dirname "$alvo")"
  cp "$f" "$alvo"
  criados+=("$rel")
done < <(find . \( -name node_modules -o -name dist \) -prune -o -type f -print0 | sort -z)


echo "== observabilidade instalada em $DESTINO"
echo "-- criados (${#criados[@]}):";  printf '   %s\n' "${criados[@]:-}"
echo "-- já existiam, NÃO mexi (${#pulados[@]}):"; printf '   %s\n' "${pulados[@]:-}"
echo "-- ajustar agora (placeholders __...__):"
grep -rln "__[A-Z_]*__" "$DESTINO/observabilidade" "$DESTINO/.github/workflows/observabilidade-"*.yml 2>/dev/null | sed "s#^$DESTINO/#   #" || true
