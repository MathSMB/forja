#!/usr/bin/env bash
# deploy · funções comuns dos scripts de deploy. Não rode direto: os outros scripts fazem `source`.
# Instalado pela skill deploy do kit Forja.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
DEPLOY_CONFIG="${DEPLOY_CONFIG:-$DEPLOY_DIR/config.json}"

erro() { echo "::error::$*" >&2; exit 1; }
aviso() { echo "::warning::$*" >&2; }

# cfg '.ambientes.producao.url'  -> valor do config.json (vazio se não existir); false continua "false"
cfg() { jq -r "($1) | if . == null then empty else . end" "$DEPLOY_CONFIG"; }

# saida chave valor -> vira output do passo no GitHub Actions (ou só aparece, fora dele)
saida() { if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "$1=$2" >> "$GITHUB_OUTPUT"; else echo "$1=$2"; fi; }

# resumo texto -> vai para o resumo da execução no GitHub Actions (ou só aparece, fora dele)
resumo() { if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$*" >> "$GITHUB_STEP_SUMMARY"; else echo "$*"; fi; }

# precisa VAR1 VAR2 -> para com uma mensagem clara se alguma variável de ambiente estiver vazia
precisa() {
  local falta=()
  for v in "$@"; do [ -n "${!v:-}" ] || falta+=("$v"); done
  [ ${#falta[@]} -eq 0 ] || erro "Faltam secrets/variáveis: ${falta[*]}. Cadastre no ambiente do GitHub (Settings > Environments)."
}

# Nome de imagem no GitHub Container Registry: ghcr.io/dono/repo
imagem_ghcr() {
  local repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY vazio}"
  echo "ghcr.io/${repo,,}"
}

# Versão segura para usar em tag de imagem, de revisão ou de hostname: v1.2.3 -> v1-2-3
slug() { echo "$1" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-40; }
