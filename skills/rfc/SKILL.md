---
name: "rfc"
description: "Use só quando o usuário chamar /rfc: escreve e documenta RFCs no fluxo PRD, RFC, ADR e issues, com análise de impacto, registro de decisões e revisão pós-implementação."
---

# RFC

Responda e escreva em português. Documentação em nível de desenvolvedor, mas explicada para um júnior entender. Em dúvida, pergunte; não decida sozinho.

## Fluxo
grill -> PRD -> RFC -> ADR -> issues -> direção visual, se houver tela (skill `design`) -> spec de cada funcionalidade (skill `spec`) -> código -> revisão pós-implementação. Nenhum código de mudança estrutural antes da RFC aprovada pelo usuário.

## 0. Preparar
- Confirme pasta e repo no GitHub (se faltar, sugira e crie só após confirmação).
- Estrutura de docs padrão se não existir: `docs/prd/`, `docs/rfc/`, `docs/adr/`, `docs/decisoes.md`, `docs/prompts/` (prompts do usuário para auditoria).
- Leia o PRD, as RFCs/ADRs e o registro de decisões existentes. Sem PRD: proponha um curto antes (problema, usuários, objetivos, fora de escopo, métricas).
- Salve o pedido do usuário em `docs/prompts/` com data.

## 0.5. Grill (fechar as decisões antes de escrever)
- Use a `grill` no modo `completo`. Para usar a `grill`, abra e siga `../grill/SKILL.md`, na pasta ao lado desta (não basta citar o nome: leia o arquivo).
- Se houver um relatório ou resumo do `brainstorm`, parta dele: não repita pergunta já respondida.
- Primeiro as decisões de produto (viram o PRD), depois as técnicas (viram a RFC).
- Não escreva PRD nem RFC antes de o usuário confirmar o resumo do acordo.
- Destino de cada coisa do resumo: decisões vão para a Proposta, alternativas descartadas para **Alternativas consideradas**, fora de escopo para **não objetivos**, pendentes para **Perguntas em aberto**.

## 1. Escrever a RFC
Arquivo `docs/rfc/RFC-NNNN-titulo-curto.md` (numeração sequencial), com:
- **Cabeçalho**: número, título, status (Rascunho, Em revisão, Aprovada, Rejeitada, Substituída), autor, data, **Prazo previsto** (ex.: `**Prazo previsto:** 10 dias`), links para PRD/issues. O prazo previsto é comparado com o real no índice de qualidade dos RFCs (painel da observabilidade, aba Decisões).
- **Contexto e problema**.
- **Objetivos e não objetivos**.
- **Proposta**: arquitetura (módulos), fluxos, modelo de dados, rotas/API, portas, configs e variáveis de ambiente, requisitos.
- **Design/UX** quando houver tela: o que a pessoa faz em cada uma. A direção visual é escolhida depois, na skill `design`.
- **Alternativas consideradas** com prós e contras e a recomendação.
- **Análise de impacto**: tabela 2x2 com linhas Técnico / Não técnico e colunas Direto / Indireto.
  - Técnico: código, dados, infra, CI/CD, outros módulos, integrações.
  - Não técnico: usuário, negócio, custo, prazo, marca, regulatório/LGPD.
- **Segurança e dados**, **desempenho**, **observabilidade**, **testes**, **CI/CD / deploy**.
- **Plano de entrega**: fatias que viram issues.
- **Perguntas em aberto** para o usuário.
- Diagramas (Mermaid) quando ajudar.

## 2. Revisão
- Abra um PR só de docs (padrão da skill `commit`, sem atribuição do Claude) e peça revisão ao usuário.
- Liste as perguntas em aberto e espere as respostas. Aplique as revisões e registre no histórico da RFC.
- Só mude o status para Aprovada quando ele liberar.

## 3. Depois de aprovada
- Registre como ADR as decisões marcadas "Vira ADR" no grill (difícil de reverter, estranha sem contexto e com alternativa real); as demais ficam só no registro de decisões. ADR em `docs/adr/ADR-NNNN-titulo.md`: contexto, decisão, análise de impacto (mesma tabela 2x2), consequências esperadas, status, link para a RFC. Se substitui outra ADR, marque a antiga como Substituída e linke as duas.
- **Registro de decisões**: adicione uma linha em `docs/decisoes.md` (tabela: Data | Decisão | Quem decidiu | Motivo | Link ADR/RFC | Status). É a linha do tempo única da evolução do produto.
- Quebre o plano de entrega em issues no GitHub (título, contexto, critérios de aceite, links, labels), mantendo painel local e GitHub iguais se houver. Cada PR da entrega cita o número no corpo (`RFC-0003`, `ADR-0007`): é assim que o painel liga bugs, incidentes e prazo à decisão.
- Cada issue que for funcionalidade nova ganha uma spec antes do código, com a skill `spec`: a RFC decide a estrutura, a spec diz como saber que aquela funcionalidade ficou pronta.
- Ideias fora do escopo vão para "Para depois".
- Atualize o índice de docs/README.

## 4. Revisão pós-implementação
- Depois que as issues da decisão forem entregues (ou quando o usuário pedir), adicione ao fim da ADR um bloco **Revisão pós-implementação**: data, o que foi feito (PRs), consequências confirmadas, efeitos não previstos, resultado (confirmada / ajustar / substituir). Se o repo tem a observabilidade, traga a nota da decisão no índice de qualidade (aba Decisões do painel): bugs, incidentes, mudanças no plano e previsto contra real.
- Se o resultado pedir mudança, proponha nova RFC/ADR e atualize `docs/decisoes.md`.

## 5. Ao terminar
Informe: arquivo da RFC, link do PR, perguntas em aberto, ADRs, linhas novas no registro de decisões e issues criadas.
