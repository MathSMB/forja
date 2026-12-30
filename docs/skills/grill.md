# grill

> Entrevista você em rodadas de perguntas, sempre com recomendação, até não sobrar decisão suposta.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/grill <assunto>`, "me entrevista", "testa essa ideia"; também é chamada pela `brainstorm` e pela `rfc` |
| Onde roda | Na conversa |
| Usa IA no CI? | Não |
| Arquivos | [`skills/grill/`](../../skills/grill/) (adaptada de mattpocock/skills, MIT) |

## Para que serve

Pesquisa descobre fatos; o grill tira de você as decisões. Ele não escreve código nem pesquisa
mercado. Pergunta, recomenda, espera a resposta e fecha um acordo por escrito, para que nenhum
documento ou código nasça de uma suposição.

## Quando usar

- Antes de escrever um plano, PRD ou RFC.
- Quando você quer que alguém questione a sua ideia.

**Quando não usar:** você precisa de fatos (preço, concorrente, versão). Isso é pesquisa, ou a
[`brainstorm`](brainstorm.md).

## Como funciona

```text
rodada de perguntas (com exemplo do seu projeto e recomendação) → sua resposta → próxima rodada → resumo do acordo → confirmação
```

1. **Árvore de decisões.** Cada decisão abre as que dependem dela. Em cada rodada vai só o que já
   dá para decidir.
2. **Sempre com recomendação.** Cada pergunta traz a resposta recomendada e o motivo, escrita para
   "sim" aceitar a recomendação. Você pode responder por número.
3. **Fato é com a IA.** O que dá para descobrir no código ou na web ela descobre sozinha.
4. **Cutuca.** Termo vago, contradição ou caso de borda é apontado na hora, com exemplo.
5. **Fim.** Tabela de decisões, lista do que ficou fora de escopo e do que ficou pendente. Nada é
   escrito antes de você confirmar.

| Modo | Quem chama | Tamanho |
| --- | --- | --- |
| `foco` | `brainstorm`, antes da pesquisa | 1 rodada, até 5 perguntas |
| `escolha` | `brainstorm`, depois do relatório | 1 ou 2 rodadas |
| `completo` | `rfc`, ou você com `/grill` | Até acabar |

## Exemplo

```text
Você: /grill quero trocar o login por magic link
IA:   ❓ P1 · Senha continua existindo? ➡️ Recomendo manter por 30 dias, para quem já usa...
      ❓ P2 · O link expira em quanto tempo? ➡️ 15 minutos, padrão do mercado...
Você: 1 sim, 2 10 minutos
IA:   (próxima rodada... e no fim)
      | # | Decisão | Motivo | Alternativa descartada | Vira ADR? |
      É isso mesmo?
```

## O que ela entrega

O resumo do acordo na conversa. Uma decisão "vira ADR" só quando é difícil de voltar atrás, vai
parecer estranha para quem ler depois e tinha alternativa de verdade.

## O que precisa de você

Responder. "Não sei" é resposta válida: vira pendência.

## Conversa com outras skills

- [`brainstorm`](brainstorm.md) e [`rfc`](rfc.md) abrem este arquivo e seguem o roteiro.

## Para saber mais

- [`SKILL.md`](../../skills/grill/SKILL.md)
