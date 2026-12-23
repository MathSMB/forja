---
name: "commit"
description: "Use quando o usuário chamar /commit ou pedir para commitar, abrir PR ou organizar mudanças: garante pasta e repo no GitHub, commits atômicos, PR por feature, sem atribuição do Claude."
---

# Commit e PR

Responda e escreva em português.

## 0. Pasta local e repositório no GitHub
- Verifique se o trabalho está numa pasta própria e se é um repositório git (`git rev-parse`) com remoto no GitHub (`git remote -v`).
- Se faltar pasta, repositório git ou remoto no GitHub: diga ao usuário o que falta e sugira nome da pasta, nome do repo e visibilidade (privado por padrão). Só crie depois que ele confirmar.
- Ao criar: `git init`, `.gitignore` adequado à stack, README inicial, commit inicial, `gh repo create <nome> --private --source . --remote origin --push`.
- Salve tudo local E no GitHub: todo trabalho termina com push.

## 1. Antes de commitar
- Rode `git status` e `git diff` e entenda tudo que mudou.
- Se estiver na branch padrão (main/master), crie uma branch por feature: `feat/<assunto>`, `fix/<assunto>`, `docs/<assunto>`, `chore/<assunto>`.
- Mudança estrutural (arquitetura, stack, modelo de dados, contrato de API) sem RFC/ADR aprovada: pare e pergunte ao usuário antes de seguir.
- Nunca commite segredos (.env, credenciais, settings.local.json). Avise se aparecerem.
- Em dúvida sobre escopo, nome ou divisão: pergunte, não decida sozinho.

## 2. Commits pequenos e atômicos
- Um commit = uma mudança lógica que compila/testa sozinha. Separe com `git add -p` quando preciso.
- Ordem sugerida: infra/config, depois código, depois testes, depois docs.
- Mensagem no padrão Conventional Commits, em português:
  - Título: `tipo(escopo): descrição no imperativo` (até ~72 caracteres). Tipos: feat, fix, docs, refactor, test, chore, ci, style, perf.
  - Corpo (quando ajudar): o porquê da mudança e o que um dev júnior precisa saber. Cite a issue (`Refs #12` / `Closes #12`).
  - Mudança que quebra compatibilidade (API, formato de dados, config): `!` depois do tipo (`feat!: ...`) e `BREAKING CHANGE: <o que muda>` no corpo. Isso sobe o major na release.
- **NÃO incluir** linhas `Co-Authored-By` nem `Claude-Session` nem qualquer atribuição ao Claude.

## 3. Antes do push
- Rode lint e testes do projeto, se existirem. Se falharem, conserte ou relate a falha com a saída.
- Atualize a documentação afetada (README, docs de rotas/portas/configs). Se o projeto usa a skill `release` (tem `release-please-config.json`), não edite o `CHANGELOG.md`: ele é gerado dos títulos dos PRs.

## 4. Pull Request (um por feature)
- Título no mesmo padrão do commit. Com merge por squash, o título do PR vira o commit na branch principal e a linha do CHANGELOG, então escreva para quem vai ler a release.
- Se o repositório tem `.github/pull_request_template.md`, siga-o: com o quality gate, a primeira linha é `RFC/ADR:` e a segunda `Spec:` (caminho ou `n/a`).
- Corpo:
  - **Contexto**: o que e por quê, com link para issue/RFC/ADR.
  - **Mudanças**: lista curta por área.
  - **Como testar**: passos, portas, rotas e configs necessárias, explicados para júnior.
  - **Riscos / pendências**.
- **NÃO incluir** o rodapé "Generated with Claude Code" nem outra atribuição ao Claude.
- Atribua o PR ao usuário com `--assignee @me` (a conta logada no `gh`) e avise que está esperando a revisão dele. Se o projeto tiver outro revisor, peça a revisão a ele.
- Não faça merge sem o usuário pedir.

## 5. Ao terminar
Informe em poucas linhas: pasta e repo usados, branch, commits criados (títulos), link do PR e o que ficou pendente.
