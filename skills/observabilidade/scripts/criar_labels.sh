#!/usr/bin/env bash
# observabilidade · cria os labels das issues que os workflows abrem. Precisa do gh autenticado.
# Uso: bash criar_labels.sh [owner/repo]
set -euo pipefail
REPO_ARG=()
[ $# -ge 1 ] && REPO_ARG=(--repo "$1")
criar() { gh label create "$1" --color "$2" --description "$3" --force "${REPO_ARG[@]}" >/dev/null && echo "ok  $1"; }
criar "metricas"  "bfdadc" "observabilidade: métricas fora da régua na semana"
criar "incidente" "000000" "observabilidade: aberto pelo agente de incidente"
criar "postmortem" "1D76DB" "observabilidade: postmortem de um incidente (revisar e aprovar)"
criar "acao-postmortem" "FBCA04" "observabilidade: ação que saiu de um postmortem"
criar "teste-regressao" "0E8A16" "ação de postmortem: teste que impede o problema de voltar"
criar "aprendizado-gate" "C5DEF5" "ação de postmortem: levar para o gate com /registrar-aprendizado"
criar "deteccao" "D4C5F9" "ação de postmortem: alerta, métrica ou log que faltou"
criar "sem-postmortem" "EEEEEE" "incidente fechado que não precisa de postmortem"
# Usado pelo agente de incidente; o quality gate já cria, aqui é só garantia.
criar "precisa-humano" "5319E7" "O agente parou; precisa de decisão humana"
