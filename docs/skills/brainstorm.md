# brainstorm

> Transforma "quero fazer um app tipo X" num estudo de produto feito com pesquisa real, e depois na stack por camada.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/brainstorm <ideia>`, ou "pesquisa a fundo um app tipo X" |
| Onde roda | Na conversa (pesquisa na web; não escreve código) |
| Usa IA no CI? | Não |
| Arquivos | [`skills/brainstorm/`](../../skills/brainstorm/) |

## Para que serve

Antes de decidir construir algo, você precisa saber o que os concorrentes fazem, quanto cobram,
que licença ou regra pode matar o projeto e onde dá para ser diferente. A `brainstorm` pesquisa
tudo isso nas fontes oficiais, nesta hora, e entrega um relatório com tabelas e fontes. Ela
descobre fatos; quem decide é você.

## Quando usar

- Você tem uma ideia ainda crua e quer saber se vale a pena.
- Você cita produtos de referência ("um UPDF + iLovePDF", "um Notion para clínicas").
- Depois do relatório, você pergunta "quais seriam as techs?".

**Quando não usar:** a ideia já está decidida e você quer o documento técnico. Aí é a
[`rfc`](rfc.md).

## Como funciona

```text
grill de foco → pesquisa em paralelo → relatório → grill de escolha → (opcional) stack por camada → rfc
```

1. **Entender a ideia.** Tira do pedido as referências, o tipo de produto e o público.
2. **Grill de foco.** Uma rodada de até 5 perguntas, cada uma com recomendação, usando a
   [`grill`](grill.md) no modo `foco`: **o que mais importa para você**, problema, público, limites. Os sites que a rede
   bloqueia são pedidos de uma vez, e o relatório separa fonte lida de resumo de busca. Evita
   pesquisar a coisa errada.
3. **Pesquisa em paralelo.** Lê as páginas oficiais de cada referência (features, preços, limites
   do plano grátis), bibliotecas e licenças da área (procura AGPL/GPL escondidas), mercado e o
   ângulo Brasil (LGPD, ICP-Brasil, Pix, preço em reais).
4. **Relatório** com formato fixo: comparação das referências, varredura de features
   (Feature | Dificuldade | Fase), arquitetura recomendada, armadilhas de licença, onde se
   diferenciar, modelo de negócio, roteiro em fases, riscos e fontes.
5. **Grill de escolha.** Com os fatos na mão, você decide a aposta, o que entra no MVP e o que fica
   de fora.
6. **Stack por camada** (se pedir). Primeiro a decisão que muda as regras (por exemplo, a licença
   do projeto), depois a tabela Camada | Tecnologia | Para quê, com a licença de cada uma.

## Exemplo

```text
Você: /brainstorm um app tipo iLovePDF, mas que roda tudo no navegador
IA:   P1 · É para vender ou para uso próprio? ➡️ Recomendo tratar como negócio...
      (você responde)
IA:   Pesquisa concluída; montando o relatório.
      # App de PDF no navegador: estudo completo
      | Referência | Formato | Onde processa | Preço | ...
      ⚠️ Armadilhas: MuPDF é AGPL, não pode em produto fechado...
      Quer seguir para as escolhas do MVP?
```

## O que ela entrega

Um relatório em português na conversa, com fontes no fim. Nada é gravado no repositório. Se você
seguir, o resumo das escolhas vai para a [`rfc`](rfc.md) sem repetir perguntas.

## O que precisa de você

Responder as perguntas do grill. A IA precisa ter busca na web.

## Conversa com outras skills

- [`grill`](grill.md): usada nos modos `foco` (antes) e `escolha` (depois).
- [`rfc`](rfc.md): recebe o resumo das escolhas e vira PRD e RFC.

## Para saber mais

- [`SKILL.md`](../../skills/brainstorm/SKILL.md): o roteiro completo, com o formato obrigatório do relatório e o checklist.
