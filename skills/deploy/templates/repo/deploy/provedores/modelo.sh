#!/usr/bin/env bash
# deploy · MODELO de adaptador. Copie para deploy/provedor.sh e preencha as funções para a sua
# hospedagem. Os workflows só falam com este arquivo; trocar de hospedagem é trocar este arquivo.
#
# Contrato (todas recebem argumentos posicionais e leem o resto do deploy/config.json):
#   construir <versao>             gera o artefato (imagem, pacote). Pode não fazer nada.
#   subir <ambiente> <versao>      põe a versão no ambiente. Se a hospedagem divide tráfego, sobe
#                                  SEM tráfego e devolve a URL só dela (saida url ...).
#                                  Se não divide, troca de vez e devolve a URL do ambiente.
#   trafego <ambiente> <pct>       manda pct% dos usuários para a versão nova (1 a 100).
#                                  Sem divisão de tráfego: não faz nada (o 100 já aconteceu no subir).
#   voltar <ambiente> <versao> [url] volta para uma versão que já esteve no ar, o mais rápido possível.
#   preview <pr> <versao>          sobe o preview do PR e devolve a URL (saida url ...).
#   remover-preview <pr>           apaga o preview quando o PR fecha.
#   divide-trafego                 imprime "sim" ou "nao".
#
# Use `saida url <valor>` para devolver a URL e `erro "mensagem"` para parar.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

acao="${1:?ação}"; shift
case "$acao" in
  divide-trafego) echo nao ;;
  construir) echo "construir $1: nada a fazer" ;;
  subir) erro "subir: preencha para a sua hospedagem" ;;
  trafego) echo "sem divisão de tráfego: nada a fazer" ;;
  voltar) erro "voltar: preencha para a sua hospedagem" ;;
  preview) erro "preview: preencha para a sua hospedagem" ;;
  remover-preview) echo "nada a remover" ;;
  *) erro "ação desconhecida: $acao" ;;
esac
