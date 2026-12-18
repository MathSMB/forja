# Por que o painel mostra o que mostra

Pesquisa de 18/12/2026. O painel só lê o que já existe no GitHub (PRs, labels, execuções do gate,
issues, pastas de ADR/RFC). Nada depende de ferramenta paga nem de dado de deploy.

## As referências

- **DORA** (Google). Desde o relatório de 2024 são cinco métricas: frequência de deploy, lead time
  de mudança, taxa de falha de mudança, tempo de recuperação e **taxa de retrabalho** (deploys não
  planejados para corrigir bug em produção). O relatório de 2025 é todo sobre desenvolvimento com IA.
  DORA não publica faixas (elite, alto…) para o retrabalho; a mediana autodeclarada fica entre 8% e 16%.
- **DX Core 4**: velocidade, efetividade, qualidade e impacto. Diz que uso de IA, tokens e tarefas de
  agentes são telemetria de diagnóstico; não provam resultado sozinhos. Contagem de PR e tempo de ciclo
  podem enganar quando a IA entra.
- **Dados de 2026 sobre PR de IA** (LinearB, 8,1 milhões de PRs): PR de agente espera 5,3 vezes mais
  por um revisor (p75: 17,6 h contra 3,4 h), é aceito em 32,7% dos casos contra 84,4% dos humanos
  (aceito = mergeado em até 30 dias) e é 2,6 vezes maior. Recomendação: medir espera e aceitação
  separando IA e pessoa, e garantir que todo PR de IA tenha um dono humano.

## Como isso virou o painel

| Métrica no painel | De onde vem a ideia | Como é medida |
| --- | --- | --- |
| Revert | Taxa de falha de mudança (DORA) | PRs "Revert ..." / mergeados |
| Até o merge | Lead time (DORA), no nível do PR | Mediana de abrir até mergear |
| Até o merge, por risco | Gargalo humano | Mesma mediana, por label `risco-*` |
| Até a primeira revisão | Espera por revisor (LinearB) | Primeira revisão de outra pessoa, sem bots |
| Tamanho do PR | PR de IA 2,6× maior | Mediana de adições + remoções; régua 400 linhas |
| Abertos e parados | PR sem dono | Abertos sem rascunho; parados = sem atualização há 7 dias |
| Feitos por IA, aceitação, IA x pessoa | Recomendação LinearB e DX | Ramo, autor, label ou assinatura (config `ia`) |
| Correções | Taxa de retrabalho (DORA) | PRs `fix:`, hotfix ou label `bug` / mergeados |
| Tempo para resolver | Tempo de recuperação (DORA) | Mediana de abrir até fechar das issues `incidente` |
| PRs com decisão, alto risco sem decisão | Fluxo PRD, RFC, ADR | Corpo do PR cita ADR/RFC ou a pasta de decisões |
| Gate barrou, esperando você, pelo robô | Quality gate | Execuções do `quality-gate` e labels |

## Cuidados

- Use os números para achar onde olhar, não como meta. Métrica virando meta deixa de medir.
- "Correções" é um proxy: um `fix:` pode corrigir algo antigo. A taxa de retrabalho de verdade
  precisa ligar o deploy ao bug, e isso depende de como o projeto faz deploy.
- Com poucos PRs na semana, uma porcentagem pula muito. Olhe a tendência, não a semana sozinha.

## O que ficou para depois

- **Frequência de deploy** e **taxa de falha de deploy** de verdade: dá para ler da API de
  deployments do GitHub quando o projeto publicar por lá (Pages, environments).
- **Pesquisa rápida com você** (como foi a semana, o que travou): o DX Core 4 recomenda juntar
  número e percepção. Pode virar um formulário na issue semanal.
- **Custo de IA** por semana (tokens), quando houver uma fonte confiável para ler.

## Fontes

- DORA, State of AI-assisted Software Development 2025: https://services.google.com/fh/files/misc/2025_state_of_ai_assisted_software_development.pdf
- Taxa de retrabalho, a 5ª métrica: https://alev-b.com/en/blog/dora-rework-rate-fuenfte-metrik
- DX Core 4 na era da IA: https://getdx.com/blog/revisiting-the-dx-core-4-in-the-age-of-ai/
- Gargalo de revisão de PR de IA (LinearB 2026): https://linearb.io/resources/ai-code-review-bottleneck
