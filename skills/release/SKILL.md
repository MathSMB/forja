---
name: release
description: Instala no repositório atual a release automática com release-please (versão semântica pelos commits, CHANGELOG, tag e release no GitHub a cada merge na principal) e a checagem do título do PR. Use só quando o usuário chamar /release.
disable-model-invocation: true
argument-hint: "[instalar | status]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" *), Read, Glob, Grep, Edit, Write
---

# /release

Instala, no repositório em que a sessão está, a release automática: a cada merge na branch
principal, o projeto ganha um número de versão novo, um CHANGELOG e uma tag com release no GitHub.
A tag é o ponto exato para onde voltar quando algo quebra.

`${CLAUDE_SKILL_DIR}` é a pasta deste arquivo. O Claude Code preenche sozinho; em outra IA (Codex,
Gemini, Copilot), troque pelo caminho real, por exemplo `.agents/skills/release`.

Por que release-please, e não semantic-release ou changesets: `${CLAUDE_SKILL_DIR}/references/ferramentas.md`.

Argumento recebido: `$ARGUMENTS`. Vazio = `instalar`. `status` = só diga o que já está instalado e o que falta.

Fale em português, de forma simples. Trabalhe numa branch `ci/release`; nunca na principal.

## Como funciona (explique ao usuário em duas linhas se ele perguntar)

```text
PR "feat(login): entra com Google"  --squash-->  main
main  -->  workflow release  -->  PR de release (1.4.2 -> 1.5.0 + CHANGELOG)
PR de release passa no gate  -->  merge (sozinho no modo automatico)  -->  tag v1.5.0 + release
```

| Título do PR (vira o commit) | Versão |
| --- | --- |
| `fix: ...` | patch: 1.4.2 → 1.4.3 |
| `feat: ...` | minor: 1.4.2 → 1.5.0 |
| `feat!: ...` ou `BREAKING CHANGE:` no corpo | major: 1.4.2 → 2.0.0 (abaixo de 1.0.0, sobe o minor) |
| `docs`, `chore`, `ci`, `test`, `refactor`, `style`, `build` | não gera versão sozinho |

## 0. Reconhecer (sem perguntar nada ainda)

- `git rev-parse --show-toplevel`, `git remote get-url origin`, `gh repo view --json nameWithOwner,defaultBranchRef`.
  Sem repo no github.com: pare e explique.
- Já existe outra ferramenta de release? Procure `.releaserc*`, `release.config.*`, `semantic-release`
  no `package.json`, `.changeset/`, `.github/release-drafter.yml`, `release-please-config.json` e
  workflows com `release` no nome. Se houver, pare e pergunte se é para trocar; não instale duas.
- Tags e versão: `git tag --list --sort=-v:refname | head`, versão no arquivo do projeto
  (`package.json`, `pyproject.toml`, `Cargo.toml`...). Existe `CHANGELOG.md` escrito à mão?
  O release-please escreve no topo e mantém o que já existe abaixo.
- Como o repo faz merge: `gh api repos/{owner}/{repo} --jq '{allow_squash_merge, allow_merge_commit, allow_rebase_merge, squash_merge_commit_title, allow_auto_merge}'`.
- Quality gate instalado? (`.github/workflows/quality-gate.yml`, `auto-merge.yml`, `quality/risk-paths.json`).
- Guard do gate ativo (`.claude/hooks/guard.mjs` + hook no `.claude/settings.json`)? Ele bloqueia
  escrita em `.github/`. Nesse caso, explique e peça para o usuário rodar a instalação com o Claude
  Code iniciado sem os hooks, ou aplicar os arquivos à mão. Não contorne o guard.
- Secrets e variáveis que já existem: `gh secret list`, `gh variable list` (procure `RELEASE_*`).
- Se o argumento for `status`, responda com isso e pare.

## 1. Perguntas (só o que o código não diz; uma rodada, com proposta pronta)

1. **Modo.** `automatico` (padrão): o PR de release entra sozinho quando os checks obrigatórios
   passam, então cada merge vira uma versão em poucos minutos. `pr`: o PR de release fica aberto
   juntando mudanças e você faz o merge quando quiser lançar.
2. **Token.** O `GITHUB_TOKEN` do Actions não dispara outros workflows: o PR de release não rodaria o
   gate e, no modo automático, o merge não criaria a tag. Proponha:
   - **GitHub App** (recomendado, não expira e serve para todos os projetos): crie um App com
     permissões Contents, Pull requests e Issues em leitura e escrita, instale no repo, e cadastre a
     variável `RELEASE_APP_ID` (Client ID) e o secret `RELEASE_APP_KEY` (chave privada).
   - **Token fine-grained** (mais rápido): só este repo, mesmas três permissões, validade de até um
     ano, no secret `RELEASE_TOKEN`. Avise que ele expira.
   - Sem nenhum dos dois, o workflow ainda funciona no modo `pr`, mas o PR de release não roda o gate.
3. Confirme o que o reconhecimento achou: tipo do projeto, versão atual e branch principal.
4. O projeto tem deploy ou publicação (npm, PyPI, imagem Docker)? Se sim, o job `publicar` do
   workflow fica pronto para receber o passo, rodando só quando nasce uma tag.

## 2. Copiar os templates

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh"                       # detecta tipo e versão
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" --tipo python --versao 0.3.0
```

O script não sobrescreve nada, preenche branch, tipo, versão, `bootstrap-sha` (o CHANGELOG começa do
commit atual, e não do primeiro do repositório) e se as tags usam `v`. Ele não mexe no GitHub.

| Caminho | O que é |
| --- | --- |
| `.github/workflows/release.yml` | release-please: PR de release, tag, release, merge automático e job `publicar` comentado |
| `.github/workflows/titulo-do-pr.yml` | Barra PR com título fora de Conventional Commits (o título vira o commit) |
| `release-please-config.json` | Seções do CHANGELOG em português, tag `vX.Y.Z`, regra abaixo de 1.0.0 |
| `.release-please-manifest.json` | Versão atual; o release-please atualiza a cada release |

Tipos aceitos em `--tipo`: `node`, `python`, `go`, `rust`, `maven`, `php`, `dart`, `helm`, `simple`
(qualquer outro projeto: versão em `version.txt`). Lista completa em
https://github.com/googleapis/release-please#release-types-supported. Para versão em outro arquivo
(por exemplo, uma constante no código), use `extra-files` no `release-please-config.json`.

## 3. Encaixar no quality gate (só se ele estiver instalado)

O PR de release passa pelo gate como qualquer PR. Dois ajustes evitam ruído:

- Em `quality/risk-paths.json`, adicione `CHANGELOG.md` e `.release-please-manifest.json` em `baixo`
  e `release-please-config.json` em `alto` (mudar a regra de versão é decisão humana).
- O robô de merge (`auto-merge.yml`) classificaria o PR de release pelo arquivo de versão (num
  projeto Node, `package.json` é alto risco) e comentaria pedindo revisão humana, mesmo com o merge
  automático já pedido. Logo depois do teste de `precisa-humano`, adicione:

  ```bash
  if jq -e '.labels[] | select(.name == "autorelease: pending")' <<< "$INFO" > /dev/null; then
    echo "PR #$PR é o PR de release; o workflow release cuida do merge."; exit 0
  fi
  ```

  No modo `pr`, não faça esse ajuste: aí o comentário de alto risco é útil.

O robô de merge já usa o mesmo GitHub App (ou o `RELEASE_TOKEN`) quando eles existem. Assim, o merge
de um PR comum feito pelo robô dispara a release. Se o `auto-merge.yml` do projeto for de antes
disso (o passo "Decidir e fazer o merge" usa só `github.token`), atualize-o pelo modo atualização do
`/setup-quality-gate`.

Os dois arquivos são protegidos pelo gate e entram no mesmo PR da instalação, com revisão humana.
Se o ajuste valer para todos os projetos, sugira `/registrar-aprendizado` para levá-lo à skill do gate.

## 4. Configurar o GitHub (mostre os comandos e só rode com o ok do usuário)

```bash
# Squash com o título do PR como mensagem: um commit por PR, e o título vira a linha do CHANGELOG.
gh api -X PATCH repos/{owner}/{repo} -F allow_squash_merge=true -F allow_merge_commit=false \
  -F allow_rebase_merge=false -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=PR_BODY -F allow_auto_merge=true
gh variable set RELEASE_MODO --body automatico     # ou pr
```

Se a principal tiver regras de proteção, peça para o usuário deixar o check `titulo` obrigatório. O
secret do token ele cadastra (você não vê nem digita o valor): `gh secret set RELEASE_TOKEN`, ou a
variável e o secret do App.

## 5. Validar e abrir o PR

- Valide os workflows se tiver as ferramentas: `actionlint`, `zizmor .github/workflows/release.yml .github/workflows/titulo-do-pr.yml`.
- Confira que os dois JSON abrem (`node -e 'JSON.parse(require("fs").readFileSync("release-please-config.json"))'`).
- Commits pequenos em português (Conventional Commits, por exemplo `ci(release): adiciona release automática`),
  seguindo a skill `commit` se ela estiver instalada. PR para a principal com: o que muda, o modo
  escolhido, o que o usuário precisa cadastrar e como testar.

## 6. Depois do merge (diga ao usuário)

- O primeiro push na principal roda o workflow `release`. Se só houver `docs`/`chore` desde a última
  versão, ele não abre nada; o primeiro `feat` ou `fix` abre o PR de release.
- Conferir: aba Actions (`release`), o PR `chore(main): release X.Y.Z`, depois Releases e `git tag`.
- **Voltar para uma versão:** `git checkout vX.Y.Z` para olhar ou fazer deploy do que estava lá. Para
  desfazer na principal, `git revert` do commit problemático com título `revert: ...`; isso gera uma
  versão nova de correção. Nunca apague nem mova uma tag publicada. Com a
  skill `deploy`, o rollback já abre esse PR de revert em rascunho e segura a produção até ele (ou a
  correção) entrar: a release seguinte cria a tag, mas o deploy dela só passa com a issue fechada.
- **Forçar um número** (por exemplo, lançar a 1.0.0): commit vazio com `Release-As: 1.0.0` no corpo,
  ou `release-as` no `release-please-config.json` só para essa vez.
- Não edite `CHANGELOG.md` à mão; para mudar o texto de uma linha, edite o título do PR antes do merge.
