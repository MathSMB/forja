# registrar-aprendizado

> Quando o gate erra, incomoda ou deixa passar algo, separa o que é só do projeto do que vale para todos e leva cada parte para o lugar certo, por PR.

| | |
| --- | --- |
| Bloco | 1 · Quality gate |
| Como chamar | `/registrar-aprendizado`, "leva isso para o gate", "sobe para a skill" |
| Onde roda | Na conversa; abre PR no projeto e, se for geral, no repositório da Forja |
| Usa IA no CI? | Não |
| Arquivos | [`skills/registrar-aprendizado/`](../../skills/registrar-aprendizado/) |

## Para que serve

O gate melhora de dois jeitos: no projeto (lista de risco, regras, baseline) e na skill que o
instala em todos os projetos. Sem um caminho claro, o que um projeto ensinou se perde. A pergunta
que guia tudo: **"isso aconteceria em outro projeto?"**

## Quando usar

- O gate barrou algo certo ou deixou passar algo errado.
- Uma ferramenta quebrou numa stack, faltou uma pergunta na instalação, o agente achou um jeito de
  contornar uma regra.
- Um postmortem gerou uma issue `aprendizado-gate`.

## Como funciona

```text
entender o caso (3 a 5 linhas, você confirma) → separar projeto x geral (você confirma)
→ PR no projeto com a parte dele → PR na Forja com a parte geral (sem nada do projeto) → resumo
```

| Se o aprendizado é sobre... | Vai para |
| --- | --- |
| Qual pasta é sensível neste sistema | `quality/risk-paths.json` do projeto |
| Regra de negócio ou de estilo do time | `REVIEW.md` do projeto |
| Ferramenta que quebra numa stack | `references/stacks.md` da peça certa, na Forja |
| Defeito num script ou workflow | `templates/` da skill dona do arquivo, na Forja |
| Pergunta que faltou na entrevista | `references/perguntas.md`, na Forja |
| Jeito novo de o agente contornar o gate | `guard.mjs` e `testes-do-gate.md`, na Forja |

Na Forja, ela também registra a entrada em `docs/quality-gate/APRENDIZADOS.md` e roda `npm test`
antes do PR. Nunca faz merge, nem no projeto nem na Forja.

## Exemplo

```text
Você: o gate barrou o PR 40 porque o pnpm não gera o relatório de cobertura onde o coletor espera
IA:   Do projeto: nada. Geral: o coletor precisa aceitar o caminho do pnpm workspace.
      Confirma?
Você: sim
IA:   PR na Forja: fix(setup-quality-gate): coletor lê cobertura de cada pacote do pnpm.
      Depois do merge, os projetos recebem com "npx github:MathSMB/forja init --blocos qualidade --forcar".
```

## O que ela entrega

Um PR no projeto e/ou um PR na Forja, e a linha nova em `APRENDIZADOS.md`. Se nada for geral, diz
isso e para.

## O que precisa de você

Confirmar o resumo e a separação, e revisar os PRs.

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): no fim da instalação, faz a pergunta do hábito.
- [`observabilidade`](observabilidade.md): o postmortem cria as issues `aprendizado-gate`.

## Para saber mais

- [`SKILL.md`](../../skills/registrar-aprendizado/SKILL.md)
- [`docs/quality-gate/APRENDIZADOS.md`](../quality-gate/APRENDIZADOS.md): o histórico do que os projetos ensinaram.
