# spec

> Escreve a spec de uma funcionalidade antes do código: o que e por quê, o contrato em cenários e as tarefas. Você aprova, a IA implementa, o gate confere.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/spec <funcionalidade ou #issue>`, `/spec aplicar <nome>`, `/spec arquivar <nome>` |
| Onde roda | Na conversa; grava em `openspec/` |
| Usa IA no CI? | A skill, não. O gate usa, para avaliar o PR contra o contrato |
| Arquivos | [`skills/spec/`](../../skills/spec/) |

## Para que serve

Com IA, escrever código ficou barato. O caro é descobrir, com o código pronto, que ele não fazia o que
você queria. A `spec` põe isso no papel antes, em 5 minutos de leitura: cenários concretos que dizem
quando a funcionalidade está pronta, inclusive nas bordas (vazio, limite, erro, sem permissão).

## Quando usar

- Funcionalidade nova, ou mudança no comportamento de uma que existe.
- "Escreve os critérios de aceite", "faz a spec da issue #42".

**Quando não usar:** decisão de arquitetura, stack ou modelo de dados é da [`rfc`](rfc.md). Correção
pequena vai direto para o código, com `Spec: n/a` no PR.

## Como funciona

![Fluxo da spec](../../skills/spec/fluxo.png)

```text
issue ou pedido → perguntas que faltam → proposta + contrato + tarefas → você aprova → código → arquivar
```

1. **Entender.** Lê a issue, a RFC/ADR, as specs vivas e o código.
2. **Perguntar** só o que muda o contrato, com recomendação, no estilo da [`grill`](grill.md).
3. **Escrever** em `openspec/changes/<nome>/` e **conferir** com o `spec.mjs` (um script, sem IA).
4. **Aprovar.** Num PR só da spec, o seu merge é a aprovação. Mudar o contrato depois é sempre alto risco.
5. **Aplicar.** Uma tarefa por vez, um teste por cenário, sem mexer no contrato.
6. **Arquivar** depois do merge: as specs vivas passam a dizer como o sistema se comporta hoje.

O formato é o do [OpenSpec](https://github.com/Fission-AI/OpenSpec), sem depender da ferramenta dele. O
porquê está na [ADR-0001](../adr/ADR-0001-formato-da-spec.md).

## Exemplo

```text
Você: /spec cupom de desconto no carrinho
IA:   P1 · Pode juntar dois cupons? ➡️ Proponho não, um por pedido...
      Contrato: Cupom de 10% → total R$ 90,00 · Cupom vencido → total não muda e avisa · ...
      Fora: cupom por produto. 3 tarefas. É isso?
Você: é
IA:   PR #52 só com a spec. Quando você fizer o merge, rode /spec aplicar adiciona-cupom.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `openspec/changes/<nome>/` | A mudança em andamento: `proposal.md`, `specs/`, `design.md`, `tasks.md` |
| `openspec/specs/` | Como o sistema se comporta hoje |
| `openspec/changes/archive/` | O que já foi entregue |

## O que precisa de você

Responder as perguntas e aprovar o contrato.

## Conversa com outras skills

- [`rfc`](rfc.md): decide a estrutura; a spec cita a RFC/ADR que segue.
- [`grill`](grill.md): o formato das perguntas.
- [`setup-quality-gate`](setup-quality-gate.md): lê o campo `Spec:` do PR, recusa spec incompleta e avalia cada cenário com outra IA, só de leitura.
- [`commit`](commit.md): o PR segue o mesmo padrão.

## Para saber mais

- [`SKILL.md`](../../skills/spec/SKILL.md)
- [`references/formato.md`](../../skills/spec/references/formato.md): cada arquivo, com exemplo.
