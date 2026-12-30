---
name: grill
description: Entrevista o usuário a fundo sobre uma ideia, plano ou decisão, em rodadas de perguntas com recomendação, até não sobrar nada suposto. Use quando o usuário chamar /grill, pedir "me entrevista", "me questiona", "testa essa ideia", ou quando as skills brainstorm e rfc mandarem usar.
---

# grill

Pesquisa descobre **fatos**. O grill tira do usuário as **decisões**. Ele não escreve código e não
pesquisa mercado: pergunta, recomenda, espera a resposta e fecha um acordo.

Adaptada de `grilling` e `grill-with-docs`, de Matt Pocock (MIT, veja `LICENSE.txt`).

## Como entrevistar

Trate o assunto como uma árvore: cada decisão abre as decisões que dependem dela.

1. **Trabalhe em rodadas.** Em cada rodada, pergunte tudo o que já dá para decidir agora, e só isso.
   Pergunta que depende de outra ainda aberta fica para a rodada seguinte.
2. **Sempre recomende.** Toda pergunta vem com a sua resposta recomendada e o motivo curto. Escreva
   a pergunta de modo que "sim" aceite a recomendação.
3. **Fato é com você, decisão é com o usuário.** O que dá para descobrir no código, nos documentos ou
   na web, descubra sem perguntar. Nunca responda uma decisão no lugar dele.
4. **Espere a resposta** antes da próxima rodada. Depois de cada uma, refaça a lista do que abriu.
5. **Cutuque.** Termo vago, contradição com o código ou com o que já foi dito, caso de borda sem
   resposta: aponte na hora, com um exemplo concreto.
6. **"Não sei" é resposta válida.** Se conversar não resolve (como a tela deve ficar, por exemplo),
   pare e proponha um protótipo rápido ou uma pesquisa. Anote como pendente.
7. **Toda pergunta traz um exemplo do projeto dele**, com nome, número ou situação de verdade. Pergunta abstrata ("qual o
   critério de desistência?") vira concreta ("se depois de 2 meses nenhuma loja pagar, você para ou muda o preço?").
   Ele não entendeu? O erro é da pergunta: refaça com outro exemplo, sem repetir as mesmas palavras.
8. **Regra do negócio se registra na hora.** Se a resposta diz como o negócio funciona (limite, prazo, quem pode, quanto
   custa), siga `../regras-de-negocio/SKILL.md`, se a skill existir. Sem projeto ainda, ponha no resumo do acordo.

Formato da rodada:

```
❓ **P1 · <título>**: <pergunta, com as opções se houver>
   Por exemplo: <uma situação do projeto dele>
➡️ <recomendação e motivo curto>

❓ **P2 · <título>**: ...
➡️ ...
```

O usuário pode responder por número ("1 sim, 2 a segunda opção, 3 não, porque...").
Se ele pedir uma pergunta por vez, faça assim.

## Modos

| Modo | Quem chama | Tamanho | Para quê |
|---|---|---|---|
| `foco` | `brainstorm`, antes da pesquisa | 1 rodada, até 5 perguntas | Saber o que ele quer, para quem e com que limite, e não pesquisar a coisa errada |
| `escolha` | `brainstorm`, depois do relatório | 1 ou 2 rodadas | Decidir, com os fatos na mão, o que entra no MVP, o que fica de fora e qual é a aposta |
| `completo` | `rfc`, ou o usuário com `/grill` | Até acabar | Fechar todas as decisões antes de escrever PRD, RFC e ADR |

Sem modo informado, use `completo`.

## Como termina

Termina quando não sobra decisão aberta nem suposição escondida. Então:

1. Mostre o **resumo do acordo**:

   | # | Decisão | Motivo | Alternativa descartada | Vira ADR? |
   |---|---|---|---|---|

   Abaixo da tabela, liste **Fora de escopo** e **Pendentes** (o que ele não soube responder).
2. Pergunte se é isso mesmo. **Não escreva documento nem código antes da confirmação.**
3. Confirmado, devolva o resumo para a skill que chamou. Se foi o usuário que chamou direto, pergunte
   se quer levar para a `rfc`; sem arquivo, o resumo fica só na conversa.

**Vira ADR** só quando as três coisas são verdade: é difícil voltar atrás, quem ler depois vai
estranhar sem explicação, e havia alternativa de verdade. O resto fica só no registro de decisões.
