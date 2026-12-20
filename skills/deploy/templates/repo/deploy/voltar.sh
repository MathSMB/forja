#!/usr/bin/env bash
# deploy · volta um ambiente para a última versão boa, sem build.
# Uso: bash deploy/voltar.sh <ambiente> [versao-ruim] [motivo]
#   versao-ruim: a que está com problema (padrão: a que está no ar agora).
# A versão ruim fica marcada como failure e nunca mais é escolhida como "anterior".
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

AMB="${1:?uso: voltar.sh <ambiente> [versao-ruim] [motivo]}"; RUIM="${2:-}"; MOTIVO="${3:-rollback}"
V="$DEPLOY_DIR/versoes.sh"

if [ -z "$RUIM" ]; then
  RUIM="$(bash "$V" atual "$AMB" | cut -f1)" || erro "Não achei a versão no ar em $AMB."
fi
ALVO="$(bash "$V" anterior "$AMB" "$RUIM")" || erro "Não há versão boa anterior a $RUIM em $AMB."
VERSAO_BOA="$(cut -f1 <<< "$ALVO")"; URL_BOA="$(cut -f2 <<< "$ALVO")"

echo "Voltando $AMB: $RUIM -> $VERSAO_BOA ($MOTIVO)"
bash "$DEPLOY_DIR/provedor.sh" voltar "$AMB" "$VERSAO_BOA" "$URL_BOA"
ID="$(bash "$V" registrar "$AMB" "$VERSAO_BOA" "rollback: $MOTIVO")"
bash "$V" estado "$ID" success "$URL_BOA"
bash "$V" marcar-ruim "$AMB" "$RUIM"
saida voltou_para "$VERSAO_BOA"
saida versao_ruim "$RUIM"

PUBLICA="$(cfg ".ambientes.$AMB.url")"
if [ -n "${PUBLICA:-$URL_BOA}" ]; then
  bash "$DEPLOY_DIR/saude.sh" "${PUBLICA:-$URL_BOA}" || aviso "Voltei para $VERSAO_BOA, mas a saúde ainda falha: o problema pode não ser da versão."
fi
resumo "### ↩️ $AMB voltou de $RUIM para $VERSAO_BOA"
resumo "Motivo: $MOTIVO"
