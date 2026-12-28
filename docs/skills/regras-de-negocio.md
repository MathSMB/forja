# regras-de-negocio

> Um documento só, em cada projeto, com todas as regras do negócio: o que vale, de onde veio e se o sistema já faz.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | Sozinha, quando você diz uma regra; `/regras-de-negocio`, ou `/regras-de-negocio montar` num projeto que já existe |
| Onde roda | Na conversa, com um gancho do Claude Code ao abrir PR |
| Usa IA no CI? | Não |
| Arquivos | [`skills/regras-de-negocio/`](../../skills/regras-de-negocio/) |

## Para que serve

As regras do negócio se espalham por RFC, spec e código, e ninguém consegue responder "que regra o sistema segue aqui?".
Pior: a IA decide detalhes sozinha, e eles passam a valer sem você saber. Aqui fica tudo num lugar, com a origem.

## Quando usar

- Você disse uma regra: ela registra na hora.
- Quer ver ou conferir as regras do projeto.
- Projeto que já tem código e nunca teve o registro: `/regras-de-negocio montar`.

**Quando não usar:** decisão técnica, como banco ou biblioteca, que é da [`rfc`](rfc.md). O que a Forja aprende sobre as
próprias skills é da [`registrar-aprendizado`](registrar-aprendizado.md), e nenhuma regra de negócio vai para lá.

## Como funciona

![Fluxo da regras-de-negocio](../../skills/regras-de-negocio/fluxo.png)

```text
você diz, ou a IA precisa decidir → é regra de negócio? (papel e caneta) → código + origem no documento
→ a spec cita o código → PR: o script confere → você confirma as que a IA criou
```

| Código | Regra | Origem | Situação |
| --- | --- | --- | --- |
| PED-01 | Desconto acima de 10% precisa do gerente | usuário (26/12/2026) | o sistema faz |
| PED-02 | Pedido parado há 30 dias é cancelado | IA, a confirmar | o sistema faz |

Ao abrir um PR, o script **avisa**, sem bloquear: código repetido, spec que cita regra que não existe, spec nova que não diz
que regra segue, e regras novas da IA esperando você.

## Exemplo

```text
Você: ah, e cliente novo só compra à vista
IA:   Registrei CLI-03: "Cliente sem compra anterior só compra à vista". O sistema hoje aceita prazo:
      anotei em "Diferenças a corrigir". Quer que eu corrija agora?
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `docs/regras-de-negocio.md` | O registro. Se o projeto já tinha um parecido, é ele que vale |
| `CLAUDE.md` e `AGENTS.md` | A instrução permanente, entre marcas `forja:regras` |
| `.claude/settings.json` | O gancho que confere ao abrir PR |

## O que precisa de você

- Confirmar as regras que a IA criou: no fim de cada bloco da `tempo` ou ao abrir o PR.
- Em repositório público, decidir se as regras podem ficar visíveis.

**Limite:** o script confere códigos e origem. Ele não sabe se a regra está certa, nem percebe regra que ninguém registrou.

## Conversa com outras skills

- [`brainstorm`](brainstorm.md), [`grill`](grill.md) e [`rfc`](rfc.md): registram o que descobrem ou o que você responde.
- [`spec`](spec.md): cita os códigos na linha `Regras:`.
- [`tempo`](tempo.md): mostra as regras novas da IA no fim de cada bloco e no relatório.

## Para saber mais

- [`SKILL.md`](../../skills/regras-de-negocio/SKILL.md): o roteiro completo que a IA segue.
