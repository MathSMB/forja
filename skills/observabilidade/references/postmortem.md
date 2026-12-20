# Postmortem: como e por quê

Pesquisa de 18/12/2026. Resume o que as referências de SRE recomendam e como a skill aplica.

## O que as referências concordam

| Prática | Como a skill aplica |
| --- | --- |
| **Sem culpados.** O foco é no sistema e no processo, não em quem errou. Quem tem medo de ser culpado esconde informação, e o mesmo erro volta. | A skill `postmortem` proíbe nomes e logins no documento. O autor de um PR aparece só como número do PR. |
| **Escrever logo.** O ideal é começar em até 24 a 48 h e fechar em poucos dias, enquanto os detalhes estão frescos. | O workflow roda no momento em que a issue do incidente é fechada. |
| **Linha do tempo com fonte.** Horários em UTC, cada evento com link. | O workflow junta a issue, os comentários, a linha do tempo da issue e os PRs ligados antes de a IA escrever. A IA só usa o que tem fonte. |
| **Impacto, detecção e recuperação medidos.** Quanto tempo para perceber e para resolver. | Campos de tempo para detectar e para resolver no topo; o painel já mostra o tempo para resolver. |
| **Causas no plural.** Quase nunca há uma causa única: há o gatilho e os fatores que contribuíram. | Seção "Causa" pede o mecanismo e os fatores, mais duas perguntas fixas: por que o gate deixou passar e por que demorou para detectar. |
| **O que funcionou, o que atrapalhou e onde houve sorte.** | Seção própria. Sorte é o que não vai se repetir sozinho. |
| **Ações concretas, com prioridade e acompanhamento.** O erro mais comum é o postmortem virar documento esquecido, com ações que ninguém faz. | Cada ação vira uma issue `acao-postmortem`. O painel mostra as abertas e as atrasadas, e a régua (`acaoPostmortemDiasMax`, padrão 30 dias) gera alerta. |
| **Revisão.** O documento é revisado antes de valer. | O postmortem chega num PR com `precisa-humano`. Aprovar o PR é a revisão. |

## O que é próprio deste kit

O objetivo é que cada incidente deixe o gate mais forte. Por isso as ações têm tipos:

- `teste-regressao`: um teste que falha se o problema voltar. O quality gate procura esses testes
  numa pasta `regression/`. Se o teste é pequeno, a IA escreve no próprio PR do postmortem.
- `aprendizado-gate`: o gate deveria ter barrado (risco classificado baixo demais, checagem que
  faltou). A issue já vem no formato que o `/registrar-aprendizado` pede, que decide se a mudança
  fica no projeto ou sobe para a skill do gate.
- `deteccao`: alerta, métrica ou log que faltou.
- `outra`: o resto.

## Quando não fazer

Issue fechada como "não planejada" (alarme falso) ou com a label `sem-postmortem` não gera
postmortem. Para um incidente pequeno, o documento pode ser curto; o que não pode faltar são as ações.

## Fontes

- Google SRE Book, cap. 15, "Postmortem Culture: Learning from Failure": https://sre.google/sre-book/postmortem-culture/
- Atlassian, "Incident postmortems": https://www.atlassian.com/incident-management/postmortem
- incident.io, "SRE incident post-mortem best practices": https://incident.io/blog/sre-incident-postmortem-best-practices
- incident.io, "Why incident post-mortems fail and how to fix them": https://incident.io/blog/what-is-the-post-mortem-problem-why-incident-post-mortems-fail-and-how-to-fix-them
- Datadog, "Blameless postmortems": https://www.datadoghq.com/knowledge-center/blameless-postmortem/
