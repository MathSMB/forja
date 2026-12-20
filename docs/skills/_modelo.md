# nome-da-skill

> Uma frase: o que ela faz e para quem.

| | |
| --- | --- |
| Bloco | N · Nome do bloco |
| Como chamar | `/nome-da-skill [argumento]` |
| Onde roda | Na conversa / instala arquivos no repositório / no CI |
| Usa IA no CI? | Não / Sim, quando... |
| Arquivos | [`skills/nome-da-skill/`](../../skills/nome-da-skill/) |

## Para que serve

O problema que ela resolve, em 2 a 4 linhas. Escreva para alguém júnior.

## Quando usar

- Situação em que ela ajuda.
- Pedido típico ("...").

**Quando não usar:** o caso parecido que é de outra skill, com o link.

## Como funciona

![Fluxo da nome-da-skill](../../skills/nome-da-skill/fluxo.png)

(A imagem do fluxo da skill: escreva `skills/<nome>/fluxo.html` com o estilo de
`docs/fluxo/estilo.css` e rode `node docs/fluxo/gerar.mjs <nome>`. Skill nova já nasce com a sua.)

```text
passo 1 → passo 2 → passo 3
```

1. **Passo 1.** O que acontece e o que a skill decide.
2. **Passo 2.** ...

## Exemplo

```text
Você: /nome-da-skill ...
IA:   ...
```

O que fica no fim: arquivos, PR, relatório.

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `...` | ... |

(Para skill que só conversa, troque por "O que ela entrega".)

## O que precisa de você

- Secrets, contas, cliques no GitHub, ferramentas instaladas. Escreva "Nada" se não houver.

## Conversa com outras skills

- [`outra-skill`](outra-skill.md): como uma usa a outra.

## Para saber mais

- [`SKILL.md`](../../skills/nome-da-skill/SKILL.md): o roteiro completo que a IA segue.
