#!/usr/bin/env bash
# gravar-demo · sobe o app no próprio CI, quando não há preview do PR (ou para o "antes").
# Uso: bash demo/subir.sh <pasta-do-codigo> <roteiro.json>   → espera a URL responder
#      bash demo/subir.sh --parar <pasta-do-codigo>          → derruba o que subiu
# Os comandos vêm de "local" no demo/config.json (instalar, iniciar, url, esperar_segundos).
# Variáveis do app que não são segredo: coloque no próprio comando ou no .env.exemplo do projeto.
# Segredos de teste (nunca os de produção): secret DEMO_ENV, conteúdo de um .env.
# Instalado pela skill gravar-demo do kit Forja.
set -euo pipefail

if [ "${1:-}" = --parar ]; then
  P="${2:?pasta}"
  [ -f "$P/.forja-demo.pid" ] && kill -- "-$(cat "$P/.forja-demo.pid")" 2>/dev/null || true
  sleep 2; exit 0
fi
P="${1:?pasta}"; R="${2:?roteiro}"
INSTALAR="$(jq -r '.local.instalar // ""' "$R")"
INICIAR="$(jq -r '.local.iniciar // ""' "$R")"
URL="$(jq -r '.local.url // "http://localhost:3000"' "$R")"
ESPERA="$(jq -r '.local.esperar_segundos // 120' "$R")"
[ -n "$INICIAR" ] || { echo "ERRO: sem preview e sem local.iniciar no demo/config.json."; exit 1; }

cd "$P"
[ -n "${DEMO_ENV:-}" ] && [ ! -f .env ] && printf '%s\n' "$DEMO_ENV" > .env
[ -n "$INSTALAR" ] && bash -c "$INSTALAR"
setsid bash -c "$INICIAR" > .forja-demo.log 2>&1 &
echo $! > .forja-demo.pid
for _ in $(seq 1 "$ESPERA"); do
  if curl -s -o /dev/null --max-time 3 "$URL" 2>/dev/null; then echo "App no ar em $URL"; exit 0; fi
  kill -0 "$(cat .forja-demo.pid)" 2>/dev/null || { echo "ERRO: o app parou ao subir:"; tail -40 .forja-demo.log; exit 1; }
  sleep 1
done
echo "ERRO: $URL não respondeu em ${ESPERA}s:"; tail -40 .forja-demo.log; exit 1
