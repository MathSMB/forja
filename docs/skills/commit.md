# commit

> Organiza as mudanças em commits pequenos e um PR por feature, com mensagem em português no padrão Conventional Commits.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | `/commit`, "commita isso", "abre o PR" |
| Onde roda | Na conversa; usa `git` e `gh` |
| Usa IA no CI? | Não |
| Arquivos | [`skills/commit/`](../../skills/commit/) |

## Para que serve

Garantir que todo trabalho termine salvo no GitHub, em commits que dá para entender e reverter um
por um, e num PR que explica o que mudou, por que e como testar. Sem atribuição de IA no commit nem
no PR.

## Quando usar

- Ao terminar uma mudança e querer salvar.
- Quando o projeto ainda não tem repositório: ela sugere pasta, nome e visibilidade e cria depois
  do seu ok.

**Quando não usar:** é para acompanhar um PR já aberto até ficar verde. Isso é a
[`babysit-pr`](babysit-pr.md).

## Como funciona

```text
confere pasta e repo → lê git status/diff → branch da feature → commits atômicos → lint e testes → push → PR
```

1. **Pasta e repositório.** Sem git ou sem remoto no GitHub, diz o que falta e só cria com o seu ok
   (privado por padrão).
2. **Antes de commitar.** Lê tudo o que mudou. Na branch principal, cria `feat/`, `fix/`, `docs/`
   ou `chore/<assunto>`. Mudança estrutural sem RFC aprovada: para e pergunta. Segredo (`.env`):
   avisa e não commita.
3. **Commits atômicos.** Um commit é uma mudança lógica que funciona sozinha. Título
   `tipo(escopo): descrição no imperativo`; corpo com o porquê; `!` e `BREAKING CHANGE:` quando
   quebra compatibilidade.
4. **Antes do push.** Roda lint e testes e atualiza a documentação afetada. Se o projeto usa a
   `release`, não mexe no `CHANGELOG.md`.
5. **PR.** Título no mesmo padrão (com squash, ele vira a linha do CHANGELOG). Corpo com
   Contexto, Mudanças, Como testar e Riscos. Atribui a você. Não faz merge.

## Exemplo

```text
Você: /commit
IA:   Você está na main; criei a branch feat/exportar-csv.
      Commits:
        feat(relatorios): exporta a tabela em CSV
        test(relatorios): cobre acentos e vírgulas no CSV
        docs: explica a exportação no README
      PR #42 aberto e atribuído a você. Pendente: revisar o nome do arquivo baixado.
```

## O que ela entrega

Branch, commits, push e o link do PR, com um resumo do que ficou pendente.

## O que precisa de você

Confirmar a criação do repositório (se faltar) e revisar o PR. Precisa do `gh` logado.

## Conversa com outras skills

- [`rfc`](rfc.md): mudança estrutural precisa de RFC antes.
- [`release`](release.md): o título do PR decide o número da próxima versão.
- [`setup-quality-gate`](setup-quality-gate.md): depois do PR, o gate julga e o robô faz o merge pelo risco.

## Para saber mais

- [`SKILL.md`](../../skills/commit/SKILL.md)
