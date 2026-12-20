# release

> Instala a release automática: a cada merge na principal, o projeto ganha número de versão, CHANGELOG, tag e release no GitHub, tirados dos títulos dos PRs.

| | |
| --- | --- |
| Bloco | 7 · Entrega |
| Como chamar | `/release [instalar \| status]` (só quando você chama) |
| Onde roda | Na conversa, para instalar; depois, no GitHub Actions (release-please) |
| Usa IA no CI? | Não |
| Arquivos | [`skills/release/`](../../skills/release/) |

## Para que serve

Saber exatamente o que está em cada versão e ter um ponto para onde voltar quando algo quebra.
A tag é esse ponto. Ninguém escreve CHANGELOG à mão: ele sai dos títulos dos PRs.

## Quando usar

- O projeto vai para produção ou é publicado (npm, PyPI, imagem Docker).
- Você quer versão semântica sem pensar nela.

**Quando não usar:** o projeto já tem outra ferramenta de release (semantic-release, changesets).
A skill para e pergunta se é para trocar; nunca instala duas.

## Como funciona

```text
PR "feat(login): entra com Google" --squash--> main
main --> workflow release --> PR de release (1.4.2 → 1.5.0 + CHANGELOG)
PR de release passa no gate --> merge (sozinho no modo automatico) --> tag v1.5.0 + release
```

| Título do PR | Versão |
| --- | --- |
| `fix: ...` | patch: 1.4.2 → 1.4.3 |
| `feat: ...` | minor: 1.4.2 → 1.5.0 |
| `feat!: ...` ou `BREAKING CHANGE:` | major: 1.4.2 → 2.0.0 |
| `docs`, `chore`, `ci`, `test`, `refactor` | não gera versão sozinho |

Passos da instalação: reconhecer (outra ferramenta? tags? como o repo faz merge? gate?), perguntar
o modo e o token, copiar os templates, encaixar no gate, configurar o GitHub (com o seu ok) e abrir
o PR na branch `ci/release`.

**Modos:** `automatico` (padrão: cada merge vira versão em minutos) ou `pr` (o PR de release junta
mudanças e você decide quando lançar), pela variável `RELEASE_MODO`.

**Token:** o `GITHUB_TOKEN` do Actions não dispara outros workflows (o PR de release não rodaria o
gate). Recomendado: um GitHub App (`RELEASE_APP_ID` e `RELEASE_APP_KEY`, não expira). Mais rápido:
um token fine-grained em `RELEASE_TOKEN` (expira).

## Exemplo

```text
Você: /release
IA:   Projeto Node, versão 0.4.1 no package.json, sem tags ainda, squash ligado. Gate instalado.
      P1 · Modo? ➡️ automatico.  P2 · Token? ➡️ GitHub App (não expira).
      PR #30 aberto na branch ci/release. Falta você criar o App e cadastrar RELEASE_APP_ID e RELEASE_APP_KEY.
(depois do primeiro feat mergeado)
      PR "chore(main): release 0.5.0" → passou no gate → tag v0.5.0.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/release.yml` | PR de release, tag, release, merge automático e job `publicar` (comentado, para o deploy) |
| `.github/workflows/titulo-do-pr.yml` | Barra PR com título fora de Conventional Commits |
| `release-please-config.json` | Seções do CHANGELOG em português, tag `vX.Y.Z` |
| `.release-please-manifest.json` | Versão atual |

Com o gate instalado: `CHANGELOG.md` e o manifesto entram como baixo risco, a config como alto, e
o robô de merge passa a ignorar o PR de release (label `autorelease: pending`).

## O que precisa de você

1. Escolher o modo e criar o GitHub App (ou o token) e cadastrar os secrets.
2. Aprovar os comandos que ligam o squash com o título do PR.
3. Se a principal tiver proteção, deixar o check `titulo` obrigatório.

**Voltar para uma versão:** `git checkout vX.Y.Z`. Para desfazer na principal, `git revert` com
título `revert: ...`, que gera uma versão de correção. Nunca apague nem mova uma tag publicada.

## Conversa com outras skills

- [`commit`](commit.md): o título do PR decide a versão e vira a linha do CHANGELOG.
- [`setup-quality-gate`](setup-quality-gate.md): o PR de release passa pelo gate.
- [`deploy`](deploy.md): coloca no ar a versão que a release marcou; o job `publicar` roda só quando nasce uma tag.

## Para saber mais

- [`SKILL.md`](../../skills/release/SKILL.md)
- `references/ferramentas.md`: por que release-please e não semantic-release ou changesets.
