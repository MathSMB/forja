# Por que release-please

Pesquisa de dezembro de 2026. As três ferramentas mais usadas para release automática no GitHub
leem a mesma convenção (Conventional Commits + versionamento semântico) e mudam no *como* soltam a
versão.

| | release-please | semantic-release | changesets |
| --- | --- | --- | --- |
| Como decide a versão | Commits (`feat`, `fix`, `!`) | Commits | Arquivo `.changeset/*.md` escrito em cada PR |
| Quando solta | Quando o **PR de release** entra | Direto, a cada merge | Quando o PR "Version Packages" entra |
| Linguagens | 20+ (node, python, go, rust, java, php, dart, helm, simple...) | Feita para npm; outras via plugins | JavaScript/TypeScript |
| Precisa de Node no projeto | Não (roda como action) | Sim (config e plugins npm) | Sim |
| Monorepo | Sim, por manifest | Plugins da comunidade | Sim, nativo |
| Ponto de revisão humana | O PR de release | Nenhum | O PR de versão |

## A escolha

**release-please**, porque:

1. **Funciona em qualquer stack.** O kit Forja vai para projetos Node, Python, Go e outros; a
   semantic-release e a changesets puxam para o ecossistema npm.
2. **Usa o que a skill `commit` já faz.** O título do PR (squash) no padrão Conventional Commits já
   carrega o tipo da mudança. Changesets pediria um arquivo extra por PR, que a IA esqueceria.
3. **Tem um PR de release.** A versão nova e o CHANGELOG aparecem num PR antes de virar tag. Esse
   PR passa pelo quality gate como qualquer outro, e o modo `automatico` faz o merge sozinho quando o
   gate fica verde. No fim dá no mesmo que "release a cada merge", com um registro revisável no meio.
4. **Não publica nada sozinha.** Ela só cria tag e release; o deploy fica num job separado que só
   roda quando nasce uma tag. Separar "versionar" de "publicar" é o que permite voltar para uma tag
   antiga sem mexer no versionamento.

Quando trocar: biblioteca npm que precisa publicar a cada merge sem PR intermediário
(semantic-release), ou monorepo JS onde cada pacote tem versão própria escrita à mão (changesets).

## Boas práticas que a skill aplica

- **Squash merge com o título do PR** como mensagem: um commit por PR na principal, e o título vira a
  linha do CHANGELOG. O workflow `titulo-do-pr` barra título fora do padrão.
- **Tags imutáveis `vX.Y.Z`** e nunca reescritas: são o ponto de volta quando algo quebra.
- **Abaixo de 1.0.0**, mudança que quebra sobe o minor (`bump-minor-pre-major`).
- **CHANGELOG gerado**, nunca editado à mão. Só `feat`, `fix`, `perf` e `revert` aparecem e geram
  versão; `docs`, `chore`, `ci`, `test`, `refactor`, `style` e `build` ficam de fora.
- **Token que dispara workflows** (GitHub App ou token fine-grained): com o `GITHUB_TOKEN`, o PR de
  release não roda o gate e o merge dele não gera a tag.
- **Actions fixadas por SHA** e `permissions` mínimas por job (o mesmo padrão da skill `seguranca`).
- Opcional: ligar **releases imutáveis** nas configurações do repositório (Settings > General >
  Releases), para que tag e arquivos de uma release publicada não possam ser trocados.

## Fontes

- https://github.com/googleapis/release-please-action (v5, entradas, saídas e o aviso do GITHUB_TOKEN)
- https://github.com/googleapis/release-please/blob/main/docs/customizing.md
- https://www.conventionalcommits.org/pt-br/v1.0.0/
- https://semver.org/lang/pt-BR/
- https://www.tenki.cloud/blog/release-automation-github-actions (comparação, fev/2026)
- https://docs.github.com/en/actions/security-for-github-actions/security-guides/automatic-token-authentication
