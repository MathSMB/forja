#!/usr/bin/env bash
# deploy · depois de um rollback: abre a issue com o que entrou entre a versão boa e a ruim e prepara,
# em rascunho, o PR de revert na principal.
# Uso: bash deploy/registrar-rollback.sh <versao-ruim> <versao-boa> <motivo>
#   Sem versao-boa, o rollback não terminou: a issue avisa que a produção precisa de atenção.
#
# O rollback tira o problema da produção em segundos, mas o código ruim continua na principal: sem o
# revert (ou uma correção), a próxima release leva ele de volta. Enquanto a issue estiver aberta, o
# workflow deploy não leva nada para produção. O PR de revert fecha a issue quando é mergeado.
#
# Roda na raiz de um checkout da principal com o histórico completo.
# Precisa de GH_TOKEN (contents, issues e pull-requests: write) e GITHUB_REPOSITORY.
# TOKEN_DISPARA_GATE=false: o PR sai com o token padrão, que não dispara o quality gate; o texto avisa.
# Instalado pela skill deploy do kit Forja.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

RUIM="${1:-}"; BOA="${2:-}"; MOTIVO="${3:-rollback}"
R="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY vazio}"
EXECUCAO="${GITHUB_SERVER_URL:-https://github.com}/$R/actions/runs/${GITHUB_RUN_ID:-}"
CORPO="$(mktemp)"

gh label create rollback --color B60205 --description "Produção voltou para uma versão anterior; bloqueia o deploy" --repo "$R" 2>/dev/null || true

if [ -z "$BOA" ]; then
  # shellcheck disable=SC2016 # crases do Markdown
  printf 'O rollback automático **não conseguiu terminar**. Confira a produção agora.\n\n- Motivo: %s\n- Execução: %s\n\nEnquanto esta issue estiver aberta, nenhum deploy vai para produção (para forçar: Run workflow com `forcar`).\n' \
    "$MOTIVO" "$EXECUCAO" > "$CORPO"
  gh issue create --repo "$R" --title "Rollback FALHOU: produção precisa de atenção" --label rollback --body-file "$CORPO"
  exit 0
fi

# 1. O que entrou entre as duas versões: "sha<TAB>pr<TAB>título", do mais novo ao mais velho.
LISTA="$(mktemp)"
if gh api "repos/$R/compare/$BOA...$RUIM" --jq '.commits | reverse | .[:50][] | [.sha, (.commit.message | split("\n")[0])] | @tsv' > "$LISTA.commits" 2>/dev/null; then
  while IFS=$'\t' read -r sha titulo; do
    [ -n "$sha" ] || continue
    pr="$(gh api "repos/$R/commits/$sha/pulls" --jq '[.[] | select(.merged_at != null)][0].number // ""' 2>/dev/null || true)"
    printf '%s\t%s\t%s\n' "$sha" "${pr:--}" "$titulo" >> "$LISTA"
  done < "$LISTA.commits"
else
  aviso "Não consegui comparar $BOA com $RUIM."
fi
mapfile -t PRS < <(cut -f2 "$LISTA" | grep -E '^[0-9]+$' | awk '!visto[$0]++' || true)

# 2. O PR provável: o que o agente de incidente apontou, ou o único que entrou. Senão, ninguém chuta.
PROVAVEL=""; PORQUE=""
INCIDENTE="$(gh api "repos/$R/issues?labels=incidente&state=open&per_page=1" --jq '.[0] | select(. != null) | "\(.number)\t\(.body // "" | [scan("(?i)pr prov[áa]vel[^\n]*\n?[^\n]*")] | join(" ") | gsub("[\t\n]"; " "))"' 2>/dev/null || true)"
if [ -n "$INCIDENTE" ]; then
  for n in $(cut -f2- <<< "$INCIDENTE" | grep -oE '#[0-9]+' | tr -d '#' || true); do
    if printf '%s\n' "${PRS[@]}" | grep -qx "$n"; then PROVAVEL="$n"; PORQUE="apontado no incidente #$(cut -f1 <<< "$INCIDENTE")"; break; fi
  done
fi
if [ -z "$PROVAVEL" ] && [ ${#PRS[@]} -eq 1 ]; then PROVAVEL="${PRS[0]}"; PORQUE="foi o único PR entre as duas versões"; fi

# 3. A issue.
{
  echo "A produção voltou para **$BOA**. A versão **$RUIM** ficou marcada como ruim e não volta mais sem um deploy novo."
  echo; echo "- Motivo: $MOTIVO"; echo "- Execução: $EXECUCAO"
  echo; echo "### O que entrou entre $BOA e $RUIM"
  if [ -s "$LISTA" ]; then
    while IFS=$'\t' read -r sha pr titulo; do
      marca=""; [ "$pr" = "$PROVAVEL" ] && marca=" ⬅️ **provável culpado** ($PORQUE)"
      if [ "$pr" = - ]; then echo "- \`${sha::7}\` $titulo"; else echo "- #$pr $titulo$marca"; fi
    done < "$LISTA"
  else echo "Não consegui listar. Compare à mão: https://github.com/$R/compare/$BOA...$RUIM"; fi
  [ -n "$PROVAVEL" ] || { echo; echo "Não dá para dizer qual deles causou o problema: olhe a lista e reverta o certo (\`git revert <commit>\`)."; }
  echo; echo "### Próximo passo"
  echo "O código ruim ainda está na principal. Reverta ou corrija num PR com \`Fixes #<esta issue>\`: o merge fecha a issue e libera o deploy."
  echo "**Enquanto ela estiver aberta, nenhum deploy vai para produção** (para forçar: Actions › deploy › Run workflow, com \`forcar\`)."
} > "$CORPO"
ISSUE_URL="$(gh issue create --repo "$R" --title "Rollback: produção voltou de $RUIM para $BOA" --label rollback --body-file "$CORPO")"
ISSUE="${ISSUE_URL##*/}"
echo "$ISSUE_URL"
resumo "Issue do rollback: $ISSUE_URL"

# 4. O PR de revert, em rascunho: você decide se reverte ou corrige.
[ "$(cfg '.rollback.preparar_revert')" != false ] || exit 0
[ -n "$PROVAVEL" ] || exit 0
nota() { gh issue comment "$ISSUE" --repo "$R" --body "$1"; }
RAMO="revert/pr-$PROVAVEL-issue-$ISSUE"
TITULO="$(awk -F'\t' -v p="$PROVAVEL" '$2 == p { print $3; exit }' "$LISTA" | sed -E 's/ *\(#[0-9]+\)$//')"
git config user.name "deploy[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git checkout -q -b "$RAMO"
# Do mais novo ao mais velho. Um PR sem squash tem vários commits, e o de merge já desfaz todos.
MERGE=""; COMMITS=()
while IFS=$'\t' read -r sha pr _; do
  [ "$pr" = "$PROVAVEL" ] || continue
  if git rev-parse -q --verify "$sha^2" > /dev/null; then MERGE="$sha"; fi
  COMMITS+=("$sha")
done < "$LISTA"
if [ -n "$MERGE" ]; then ok=0; git revert --no-edit -m 1 "$MERGE" > /dev/null 2>&1 || ok=1
else ok=0; git revert --no-edit "${COMMITS[@]}" > /dev/null 2>&1 || ok=1; fi
if [ "$ok" != 0 ]; then
  git revert --abort 2>/dev/null || true
  nota "Não consegui preparar o revert do #$PROVAVEL: deu conflito com o que entrou depois (ou ele já foi revertido). Faça à mão, ou corrija num PR \`fix: ...\`."
  exit 0
fi
git push -q origin "HEAD:refs/heads/$RAMO"
{
  echo "Desfaz o #$PROVAVEL, provável causa do rollback de $RUIM para $BOA ($PORQUE)."
  echo; echo "Rascunho: confira se é mesmo ele. Se for, marque como pronto e o quality gate julga como qualquer PR. Se preferir corrigir, feche este e abra um \`fix: ...\`."
  echo; echo "Atenção: o revert desfaz só o código. Se o PR tinha migração de banco, veja se ela precisa de outra."
  [ "${TOKEN_DISPARA_GATE:-true}" != false ] || { echo; echo "> Este PR saiu com o token padrão do GitHub, que não dispara o gate. Marcar como pronto (\"Ready for review\") já faz ele rodar."; }
  echo; echo "Fixes #$ISSUE"; echo; echo "RFC/ADR: n/a"; echo "Spec: n/a"
} > "$CORPO"
if PR_URL="$(gh pr create --repo "$R" --draft --head "$RAMO" --title "revert: ${TITULO:-PR #$PROVAVEL}" --body-file "$CORPO")"; then
  nota "Revert preparado em rascunho: $PR_URL"
else
  nota "O ramo \`$RAMO\` tem o revert do #$PROVAVEL, mas não consegui abrir o PR (em Settings › Actions › General, ligue \"Allow GitHub Actions to create and approve pull requests\")."
fi
