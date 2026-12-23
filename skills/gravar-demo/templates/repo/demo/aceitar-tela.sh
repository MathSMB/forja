#!/usr/bin/env bash
# gravar-demo · aceita a tela nova: copia o print do PR para design/referencia/, que vira a referência.
# Uso: bash demo/aceitar-tela.sh <pr> [nome da tela]     (sem nome = todas as que passaram do limite)
# Só baixa os arquivos; o commit no PR é seu. Mudar a referência tira o PR do merge automático: o seu
# merge é a aprovação. Instalado pela skill gravar-demo do kit Forja.
set -euo pipefail
PR="${1:?uso: aceitar-tela.sh <pr> [tela]}"; TELA="${2:-}"; RAMO="${DEMO_RAMO:-forja-demos}"
[[ "$PR" =~ ^[0-9]+$ ]] || { echo "ERRO: o PR é um número."; exit 1; }
cd "$(git rev-parse --show-toplevel)"
git fetch -q --depth 1 origin "$RAMO"
DADOS="$(git show "FETCH_HEAD:pr-$PR/comparacao.json")"
mkdir -p design/referencia
N=0
while IFS=$'\t' read -r n arquivo; do
  [[ "$arquivo" =~ ^[a-z0-9-]+\.png$ && "$n" =~ ^[0-9]+$ ]] || continue
  git show "FETCH_HEAD:pr-$PR/depois-$n.png" > "design/referencia/$arquivo"
  echo "design/referencia/$arquivo"; N=$((N + 1))
done < <(jq -r --arg t "$TELA" '.telas[] | select(if $t == "" then .ok == false else .nome == $t end) | [.n, .arquivo] | @tsv' <<< "$DADOS")
[ "$N" -gt 0 ] || { echo "Nenhuma tela para aceitar."; exit 1; }
