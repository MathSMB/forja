# rfc

> Leva uma decisão do grill até o código: PRD, RFC, ADR, registro de decisões, issues e revisão depois de entregue.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/rfc <assunto>` ; a [`forja`](forja.md) também chega nela sozinha |
| Onde roda | Na conversa; grava em `docs/` e abre PR e issues no GitHub |
| Usa IA no CI? | Não (quem confere o PR contra a RFC é o quality gate) |
| Arquivos | [`skills/rfc/`](../../skills/rfc/) |

## Para que serve

Mudança estrutural (arquitetura, stack, modelo de dados, contrato de API) não deve começar sem
estar escrita e aprovada. A `rfc` organiza esse caminho, explicado para alguém júnior entender, e
deixa uma linha do tempo única de por que o produto é do jeito que é.

## Quando usar

- Antes de uma mudança grande ou difícil de desfazer.
- Depois de uma `brainstorm`, para transformar as escolhas em plano.

**Quando não usar:** correção pequena ou mudança que não muda arquitetura. Vá direto ao código e
à [`commit`](commit.md).

## Como funciona

```text
grill (produto) → PRD → escolhas técnicas, uma a uma → RFC → PR de docs (você revisa) → ADR + docs/decisoes.md → issues → código → revisão pós-implementação
```

1. **Preparar.** Cria `docs/prd/`, `docs/rfc/`, `docs/adr/`, `docs/decisoes.md` e
   `docs/prompts/` se faltarem, e guarda o seu pedido com data.
2. **Grill de produto.** Fecha as decisões de produto com a [`grill`](grill.md). Se veio de uma `brainstorm`, não
   repete pergunta.
3. **Escolhas técnicas.** Banco, login, hospedagem e tudo o que é caro de trocar: uma pergunta para cada, em
   linguagem simples, com opções, prós, contras e custo. A sua resposta fica na RFC, com as suas palavras. Pode
   delegar, mas vê a lista antes.
4. **RFC** em `docs/rfc/RFC-NNNN-titulo.md`: contexto, objetivos e não objetivos, proposta
   (módulos, fluxos, dados, rotas, configs), escolhas técnicas, alternativas, análise de impacto 2x2 (técnico e não
   técnico, direto e indireto), segurança, desempenho, testes, deploy, plano de entrega,
   perguntas em aberto e **prazo previsto**.
5. **Revisão.** PR só de docs; o status vira Aprovada quando você liberar a RFC. Responder só uma parte não aprova.
6. **Depois de aprovada.** ADRs das decisões que merecem, uma linha em `docs/decisoes.md`
   (Data | Decisão | Quem decidiu | Motivo | Link | Status), dizendo a verdade sobre quem decidiu, e o plano quebrado em issues.
   Cada PR da entrega cita `RFC-NNNN` ou `ADR-NNNN` no corpo.
7. **Revisão pós-implementação.** No fim da ADR: o que foi feito, efeitos não previstos e se a
   decisão fica, muda ou é substituída.

## Exemplo

```text
Você: /rfc trocar a fila de e-mails por SQS
IA:   (grill de produto, resumo do acordo, você confirma)
      T1 · Fila: SQS, RabbitMQ ou a tabela que já existe? Recomendo SQS, porque... Trocar depois: médio.
Você: pode ser SQS
IA:   T1 registrada com a sua resposta.
      Criei docs/rfc/RFC-0004-fila-sqs.md e abri o PR #31 só de docs.
      Perguntas em aberto: 1) quem paga a conta AWS? ...
Você: aprovada
IA:   ADR-0007 registrada, linha nova em docs/decisoes.md, issues #32 a #35 criadas.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `docs/prd/` | O que e para quem (produto) |
| `docs/rfc/RFC-NNNN-*.md` | Como (técnico), com prazo previsto |
| `docs/adr/ADR-NNNN-*.md` | Decisões que merecem registro próprio |
| `docs/adr/regras.json` | As decisões de camadas que viraram regra: o quality gate reprova o PR que fura |
| `docs/decisoes.md` | A linha do tempo de todas as decisões |
| `docs/prompts/` | Os pedidos originais, para auditoria |

## O que precisa de você

Responder o grill e as escolhas técnicas, revisar o PR de docs e dizer quando a RFC está aprovada.

## Conversa com outras skills

- [`spec`](spec.md): depois da RFC, cada funcionalidade ganha o seu contrato antes do código.
- [`grill`](grill.md): fecha as decisões antes de escrever.
- [`brainstorm`](brainstorm.md): pode entregar o resumo de partida.
- [`setup-quality-gate`](setup-quality-gate.md): o campo `RFC/ADR:` do PR é conferido contra o documento.
- [`observabilidade`](observabilidade.md): a aba Decisões do painel dá nota a cada RFC/ADR (bugs, incidentes, mudança de plano, prazo previsto contra real).
- [`commit`](commit.md): o PR de docs segue o mesmo padrão.

## Para saber mais

- [`SKILL.md`](../../skills/rfc/SKILL.md)
