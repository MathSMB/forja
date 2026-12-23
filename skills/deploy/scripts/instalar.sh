#!/usr/bin/env bash
# deploy · copia os templates para o repositório atual, com o adaptador da hospedagem escolhida.
# Uso: bash instalar.sh --provedor <vps-docker|vercel|fly|cloud-run|modelo> [--gatilho release|main] [--flags <ferramenta>] [--forcar]
#   --provedor  onde o projeto roda (modelo = outra hospedagem: a skill preenche o adaptador)
#   --gatilho   release (padrão se existir .github/workflows/release.yml): o deploy começa quando
#               nasce uma tag; main: cada push na branch principal vira uma tag e um deploy
#   --flags     liga as feature flags: arquivo|flagd|unleash|growthbook|outra (sem isto, ficam desligadas)
#   --forcar    sobrescreve arquivos que já existem (cuidado)
# Não mexe em configurações do GitHub nem da hospedagem; isso fica para a skill, com o ok do usuário.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ORIGEM="$AQUI/templates/repo"
DESTINO="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "ERRO: rode dentro de um repositório git."; exit 1; }
command -v jq > /dev/null || { echo "ERRO: precisa do jq instalado."; exit 1; }

PROVEDOR=""; GATILHO=""; FLAGS=""; FORCAR=0
while [ $# -gt 0 ]; do
  case "$1" in
    --provedor) PROVEDOR="${2:?--provedor precisa de um valor}"; shift 2 ;;
    --gatilho) GATILHO="${2:?--gatilho precisa de um valor}"; shift 2 ;;
    --flags) FLAGS="${2:?--flags precisa de um valor}"; shift 2 ;;
    --forcar) FORCAR=1; shift ;;
    *) echo "argumento desconhecido: $1"; exit 1 ;;
  esac
done
[ -f "$ORIGEM/deploy/provedores/$PROVEDOR.sh" ] || {
  echo "ERRO: --provedor precisa ser um de: $(find "$ORIGEM/deploy/provedores" -name '*.sh' -exec basename {} .sh \; | sort | tr '\n' ' ')"
  exit 1
}
case "$FLAGS" in ""|arquivo|flagd|unleash|growthbook|outra) ;; *) echo "ERRO: --flags precisa ser arquivo, flagd, unleash, growthbook ou outra."; exit 1 ;; esac
cd "$DESTINO"
if [ -z "$GATILHO" ]; then
  if [ -f .github/workflows/release.yml ]; then GATILHO=release; else GATILHO=main; fi
fi
case "$GATILHO" in release|main) ;; *) echo "ERRO: --gatilho precisa ser release ou main."; exit 1 ;; esac

BRANCH="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')" || true
[ -n "$BRANCH" ] || BRANCH="$(git branch --show-current)"
[ -n "$BRANCH" ] || BRANCH=main

criados=(); pulados=()
# grava <relativo> lendo o conteúdo do stdin, sem sobrescrever (a não ser com --forcar)
grava() {
  local rel="$1" alvo="$DESTINO/$1"
  if [ -e "$alvo" ] && [ "$FORCAR" = 0 ]; then pulados+=("$rel"); cat > /dev/null; return; fi
  mkdir -p "$(dirname "$alvo")"
  cat > "$alvo"
  case "$rel" in *.sh) chmod +x "$alvo" ;; esac
  criados+=("$rel")
}

# workflow <arquivo> -> conteúdo pronto (gatilho e branch preenchidos)
workflow() {
  local src="$ORIGEM/.github/workflows/$1"
  if [ "$1" = deploy.yml ] && [ "$GATILHO" = release ]; then
    sed '/# gatilho-main/,/# fim-gatilho-main/d' "$src"
  else
    sed -e '/# gatilho-main/d' -e '/# fim-gatilho-main/d' "$src"
  fi | sed "s#__DEFAULT_BRANCH__#$BRANCH#g"
}
for f in deploy.yml deploy-preview.yml deploy-rollback.yml; do
  grava ".github/workflows/$f" < <(workflow "$f")
done

for f in lib.sh saude.sh versoes.sh etapas.sh voltar.sh registrar-rollback.sh comentar-preview.sh flags.mjs flag-resolveu.sh; do
  grava "deploy/$f" < "$ORIGEM/deploy/$f"
done
grava deploy/provedor.sh < "$ORIGEM/deploy/provedores/$PROVEDOR.sh"
grava deploy/config.json < <(jq -s --arg p "$PROVEDOR" --arg f "$FLAGS" \
  '.[0] * .[1] | .provedor = $p | (if $f != "" then .flags.ativo = true | .flags.ferramenta = $f else . end) | with_entries(select(.value != null))' \
  "$ORIGEM/deploy/config.json" "$ORIGEM/deploy/provedores/$PROVEDOR.json")

if [ -n "$FLAGS" ]; then
  grava .github/workflows/flags.yml < "$ORIGEM/.github/workflows/flags.yml"
  grava flags/flags.json <<< '{ "flags": [] }'
  if [ "$(jq -r '.flags.ativo // false' deploy/config.json)" != true ]; then # config que já existia
    jq --arg f "$FLAGS" --slurpfile m "$ORIGEM/deploy/config.json" '.flags = ($m[0].flags + (.flags // {}) + {ativo: true, ferramenta: $f})' deploy/config.json > deploy/config.json.novo
    mv deploy/config.json.novo deploy/config.json
  fi
fi

# Liga a release ao deploy: troca o job `publicar` comentado por um que dispara o deploy da tag.
RELEASE=.github/workflows/release.yml
LIGOU=nao
if [ "$GATILHO" = release ] && [ -f "$RELEASE" ] && ! grep -q '^  publicar:' "$RELEASE"; then
  if grep -q '^  # publicar:' "$RELEASE"; then
    linha="$(grep -n '^  # Publicar o que a release gerou' "$RELEASE" | cut -d: -f1 || true)"
    [ -n "$linha" ] || linha="$(grep -n '^  # publicar:' "$RELEASE" | cut -d: -f1)"
    head -n $(( linha - 1 )) "$RELEASE" > "$RELEASE.novo"
  else
    cp "$RELEASE" "$RELEASE.novo"
  fi
  cat >> "$RELEASE.novo" <<'YAML'
  # Quando nasce uma tag, começa o deploy dela (workflow deploy, da skill deploy).
  # workflow_dispatch funciona até com o GITHUB_TOKEN, ao contrário dos outros eventos.
  publicar:
    needs: release
    if: ${{ needs.release.outputs.criada == 'true' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      actions: write
    steps:
      - name: Começar o deploy
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
          TAG: ${{ needs.release.outputs.tag }}
        run: gh workflow run deploy.yml -f versao="$TAG"
YAML
  mv "$RELEASE.novo" "$RELEASE"
  LIGOU=sim
fi

# Gravação de demo por PR (skill gravar-demo) já instalada? Liga ela a cada preview que sobe.
DEMO=nao
if [ -f .github/workflows/demo-pr.yml ]; then
  if [ -f "$AQUI/../gravar-demo/scripts/ligar-preview.sh" ]; then
    [ "$(bash "$AQUI/../gravar-demo/scripts/ligar-preview.sh" "$DESTINO")" = ligado ] && DEMO=sim
  else
    DEMO=falta
  fi
fi

echo "== deploy instalado em $DESTINO"
echo "   hospedagem: $PROVEDOR | começa por: $GATILHO | branch principal: $BRANCH"
echo "-- criados (${#criados[@]}):"; printf '   %s\n' "${criados[@]:-}"
echo "-- já existiam, NÃO mexi (${#pulados[@]}):"; printf '   %s\n' "${pulados[@]:-}"
[ "$LIGOU" = sim ] && echo "-- release.yml: job publicar agora começa o deploy de cada tag nova"
[ "$GATILHO" = release ] && [ ! -f "$RELEASE" ] && echo "-- AVISO: gatilho release, mas não achei $RELEASE. Instale a skill release ou use --gatilho main."
[ "$DEMO" = sim ] && echo "-- deploy-preview.yml: job demo grava prints e vídeo de cada preview (skill gravar-demo)"
[ "$DEMO" = falta ] && echo "-- AVISO: há demo-pr.yml, mas não achei a skill gravar-demo ao lado desta; rode o instalar.sh dela para ligar ao preview."
echo "-- placeholders que sobraram:"
grep -ln "__[A-Z_]*__" .github/workflows/deploy*.yml deploy/config.json 2>/dev/null | sed 's#^#   #' || echo "   nenhum"
