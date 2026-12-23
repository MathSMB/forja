# ADR-0001: spec por funcionalidade no formato do OpenSpec, sem depender da CLI

- **Status:** Aceita (o usuário delegou a escolha em 23/12/2026; confirma ao fazer o merge)
- **Data:** 23/12/2026
- **Issue:** #18

## Contexto

Cada funcionalidade passa a ter spec, plano e contrato antes do código. O
[OpenSpec](https://github.com/Fission-AI/OpenSpec) (MIT) já resolve isso com arquivos Markdown e uma CLI
no npm. A dúvida: usar a ferramenta, copiar o formato ou inventar um. A preocupação com usar é a
dependência; com não usar, ficar desatualizado.

## Decisão

Usar o **formato** do OpenSpec (pastas, títulos e cenários `WHEN`/`THEN`), escrito e lido pela skill `spec`,
com um script próprio e pequeno (`spec.mjs`, só Node) para validar, listar cenários e arquivar. A CLI do
OpenSpec é opcional: funciona nos mesmos arquivos.

## Alternativas

| Opção | A favor | Contra |
| --- | --- | --- |
| Usar a CLI do OpenSpec | Pronta, mantida por outros | 66 pacotes no projeto e no CI; uma versão nova pode quebrar o gate, que lê esses arquivos; instala comandos próprios que competem com os da Forja |
| **Formato do OpenSpec, sem a CLI** | Sem dependência; formato conhecido; porta aberta para a CLI | Melhoria deles não chega sozinha |
| Formato próprio (`spec.md`, `plan.md`, `contract.md`) | Nomes em português | Mais um formato para manter, sem ferramenta em volta |

## Impacto

| | Direto | Indireto |
| --- | --- | --- |
| **Técnico** | Skill nova, pasta `openspec/` no projeto, campo `Spec:` no PR | O gate depende do formato; a #19 usa os cenários como contrato |
| **Não técnico** | Você aprova um texto curto antes do código | Menos retrabalho; um pouco mais de leitura antes |

## Consequências

- Os títulos ficam em inglês (`## Why`, `#### Scenario:`), porque é o que a CLI reconhece.
- O script foi conferido com o OpenSpec 2.4.2: a mesma spec passa nos dois, e arquivar dá o mesmo resultado.
- **Para não ficar para trás:** ao mexer na skill `spec`, olhe as novidades do OpenSpec. O que for útil
  entra por PR, com a versão conferida atualizada aqui e no `spec.mjs`.
