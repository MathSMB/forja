#!/usr/bin/env bash
# observabilidade · cria os labels das issues que os workflows abrem. Precisa do gh autenticado.
# Uso: bash criar_labels.sh [owner/repo]
set -euo pipefail
REPO_ARG=()
[ $# -ge 1 ] && REPO_ARG=(--repo "$1")
criar() { gh label create "$1" --color "$2" --description "$3" --force "${REPO_ARG[@]}" >/dev/null && echo "ok  $1"; }
criar "metricas"  "bfdadc" "observabilidade: métricas fora da régua na semana"
criar "incidente" "000000" "observabilidade: aberto pelo agente de incidente"
# Usado pelo agente de incidente; o quality gate já cria, aqui é só garantia.
criar "precisa-humano" "5319E7" "O agente parou; precisa de decisão humana"
