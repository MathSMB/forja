# Postmortem: {{título curto do que o usuário sentiu}}

<!-- Modelo usado pela skill postmortem. Regras: sem culpados (fale de sistemas, passos e
     sinais, nunca de pessoas), fatos com fonte (link de PR, log, gráfico), horários em UTC.
     Escreva para alguém que não estava lá entender em 5 minutos. -->

| | |
| --- | --- |
| Incidente | #{{número da issue}} |
| Status | Rascunho (vira "Revisado" quando o PR deste documento é aprovado) |
| Severidade | {{alta, média ou baixa, pelo impacto no usuário}} |
| Começou | {{AAAA-MM-DD HH:MM UTC}} |
| Detectado | {{AAAA-MM-DD HH:MM UTC}} ({{alerta do Grafana, usuário, pessoa olhando}}) |
| Resolvido | {{AAAA-MM-DD HH:MM UTC}} |
| Tempo para detectar | {{x min}} |
| Tempo para resolver | {{x h}} |
| PR que provavelmente causou | {{#N ou "não identificado"}} |
| PR que corrigiu | {{#N}} |

## Resumo

{{Duas a quatro frases: o que quebrou, quem sentiu, quanto tempo durou e o que resolveu.}}

## Impacto

{{Quem foi afetado e quanto: requisições com erro, porcentagem, telas ou funções fora do ar,
dados afetados (sim ou não). Números com fonte. Se não dá para medir, diga isso.}}

## Linha do tempo (UTC)

| Quando | O que aconteceu | Fonte |
| --- | --- | --- |
| {{HH:MM}} | {{PR #N mergeado (pelo robô, risco baixo)}} | {{link}} |
| {{HH:MM}} | {{primeiro erro nos logs}} | {{consulta do Loki}} |
| {{HH:MM}} | {{alerta disparou}} | {{issue}} |
| {{HH:MM}} | {{PR de correção aberto / mergeado}} | {{link}} |
| {{HH:MM}} | {{erro voltou ao normal}} | {{gráfico}} |

## Causa

{{O mecanismo técnico: o que mudou, por que isso quebrou e por que só apareceu em produção.
Quase nunca há uma causa única: liste também os fatores que contribuíram (falta de teste,
configuração diferente entre ambientes, dado inesperado, dependência).}}

### Por que o quality gate deixou passar

{{Qual era o risco do PR, quem fez o merge (robô ou pessoa), quais checagens rodaram e o que
faltou para pegar o problema: um teste, um caminho classificado com risco baixo demais, uma
regra de revisão. Se o gate não tinha como pegar, diga por quê.}}

### Por que demorou para detectar

{{O alerta pegou na hora? Faltou métrica, log ou alerta? Se foi rápido, diga isso.}}

## O que resolveu

{{A correção (PR #N), se houve rollback ou revert, e como foi confirmado que voltou ao normal.}}

## O que funcionou e o que atrapalhou

- Funcionou: {{ex.: o alerta disparou em 5 minutos; o agente achou o PR certo}}
- Atrapalhou: {{ex.: o log não tinha o id da requisição}}
- Sorte: {{o que ajudou sem ser planejado, porque isso não vai se repetir sozinho}}

## Ações para não repetir

Cada ação é concreta, verificável e tem uma issue. Tipos: `teste-regressao` (um teste que falha se
o problema voltar), `aprendizado-gate` (uma mudança no quality gate, levada pelo
`/registrar-aprendizado`), `deteccao` (alerta, métrica ou log), `outra`.

| Ação | Tipo | Prioridade | Issue |
| --- | --- | --- | --- |
| {{Teste que reproduz o pedido com desconto zero}} | teste-regressao | alta | #{{N}} |
| {{Subir src/pagamentos/ para risco alto}} | aprendizado-gate | média | #{{N}} |

## Perguntas em aberto

{{O que ainda não se sabe. Remova a seção se não houver.}}
