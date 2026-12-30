---
name: "rfc"
description: "Escreve PRD, escolhas técnicas, RFC, ADR e issues, com análise de impacto, registro de decisões e revisão pós-implementação. Use quando chamarem /rfc, quando a skill forja mandar, ou antes de projeto novo e de mudança grande (tecnologia, banco, estrutura, dinheiro, login)."
---

# RFC

Responda e escreva em português. Documentação em nível de desenvolvedor, mas explicada para um júnior entender. Em dúvida, pergunte; não decida sozinho.

## Fluxo
grill (produto) -> PRD -> escolhas técnicas -> RFC -> ADR -> issues -> direção visual, se houver tela (skill `design`) -> spec de cada funcionalidade (skill `spec`) -> código -> revisão pós-implementação. Nenhum código de mudança estrutural antes da RFC aprovada pelo usuário.

Com a skill `forja` instalada (`../forja/SKILL.md`), ela conduz: abra o trabalho por ela e passe por `pedir` e `aprovar` nas tecnologias e na RFC. No passo 0.6, crie a RFC em rascunho só com o cabeçalho e a tabela "Escolhas técnicas"; o resto vem depois da resposta.

## 0. Preparar
- Confirme pasta e repo no GitHub (se faltar, sugira e crie só após confirmação).
- Estrutura de docs padrão se não existir: `docs/prd/`, `docs/rfc/`, `docs/adr/`, `docs/decisoes.md`, `docs/prompts/` (prompts do usuário para auditoria).
- Leia o PRD, as RFCs/ADRs e o registro de decisões existentes. Sem PRD: proponha um curto antes (problema, usuários, objetivos, fora de escopo, métricas).
- Salve o pedido do usuário em `docs/prompts/` com data.

## 0.5. Grill (fechar as decisões antes de escrever)
- Use a `grill` no modo `completo`. Para usar a `grill`, abra e siga `../grill/SKILL.md`, na pasta ao lado desta (não basta citar o nome: leia o arquivo).
- Se houver um relatório ou resumo do `brainstorm`, parta dele: não repita pergunta já respondida.
- Resposta que é regra do negócio (limite, prazo, quem pode, valor) vai para `docs/regras-de-negocio.md`, pela skill `regras-de-negocio`. O PRD e a RFC citam o código, sem copiar a regra.
- Aqui ficam as decisões de produto (viram o PRD). As técnicas têm rodada própria, no passo 0.6.
- Não escreva o PRD antes de o usuário confirmar o resumo do acordo, nem a RFC antes do passo 0.6.
- Destino de cada coisa do resumo: decisões vão para a Proposta, alternativas descartadas para **Alternativas consideradas**, fora de escopo para **não objetivos**, pendentes para **Perguntas em aberto**.

## 0.6. Escolhas técnicas (com o usuário, antes de escrever)
Vale para o que é **difícil ou caro de trocar depois**: banco, organização do sistema, login, hospedagem, biblioteca central (geração de PDF, por exemplo), serviço pago. Linguagem e framework que o usuário já escolheu não fecham o resto.

1. Liste **todas** essas escolhas no chat, mesmo as que parecem óbvias. Escolha que só aparece no arquivo é escolha escondida.
2. Faça uma rodada no formato da `grill`, com uma pergunta por escolha:

   > ❓ **T1 · Banco de dados**: onde o sistema guarda tudo. PostgreSQL, MySQL ou SQLite?
   > PostgreSQL: gratuito, aguenta crescer; precisa de servidor. SQLite: um arquivo só, zero configuração; ruim com muita gente ao mesmo tempo. **Trocar depois:** caro, mexe em todo o sistema.
   > ➡️ PostgreSQL, porque várias pessoas vão usar juntas.

   Em linguagem simples: para que serve, opções, prós, contras, custo e o que acontece se trocar depois.
3. **Espere a resposta** e guarde as palavras dele. "Sim para todas" responde as que você listou, não as que ficaram de fora.
4. Ele delegou ("você decide", "siga o recomendado")? Mostre a lista com a sua escolha em cada uma e registre como delegada. Pedido de autonomia ou de trabalhar sozinho **não** dispensa este passo.
5. Escolha nova que aparecer durante a escrita ou o código volta para cá antes de ser usada.

## 1. Escrever a RFC
Arquivo `docs/rfc/RFC-NNNN-titulo-curto.md` (numeração sequencial), com:
- **Cabeçalho**: número, título, status (Rascunho, Em revisão, Aprovada, Rejeitada, Substituída), autor, data, **Prazo previsto** (ex.: `**Prazo previsto:** 10 dias`), links para PRD/issues. O prazo previsto é comparado com o real no índice de qualidade dos RFCs (painel da observabilidade, aba Decisões).
- **Contexto e problema**.
- **Objetivos e não objetivos**.
- **Proposta**: arquitetura (módulos), fluxos, modelo de dados, rotas/API, portas, configs e variáveis de ambiente, requisitos.
- **Design/UX** quando houver tela: o que a pessoa faz em cada uma. A direção visual é escolhida depois, na skill `design`.
- **Escolhas técnicas**, sempre com este título e estas colunas (a skill `tempo` vai ler a tabela):

  ```markdown
  ## Escolhas técnicas
  | Escolha | Recomendada | Alternativas | Prós | Contras | Custo | Trocar depois | Resposta do usuário |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Banco | PostgreSQL | MySQL, SQLite | Aguenta crescer | Precisa de servidor | Gratuito | Caro | "sim, pode ser o recomendado" |
  | Login | Biblioteca pronta | Serviço pago | Sem mensalidade | Manter atualizada | Gratuito | Caro | "você decide" (delegada) |
  | Hospedagem | Servidor próprio | Nuvem gerenciada | Barato | Você cuida dele | Mensal | Médio | |
  ```

  A última coluna leva as **palavras do usuário**, entre aspas; vazia é pendente, e pendente não se preenche por ele. O que ele já disse no pedido inicial entra com a frase dele. Se não há nenhuma: `Nenhuma escolha difícil de trocar.`
- **Alternativas consideradas** (o que não coube na tabela acima) com prós e contras e a recomendação.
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
- Só mude o status para Aprovada quando ele liberar **esta RFC**. Responder às perguntas do produto, ou só a parte das escolhas, não aprova o documento.
- Antes de pedir a aprovação, repita no chat a tabela de escolhas técnicas com as respostas. Com linha vazia, não peça: pergunte o que falta.

## 3. Depois de aprovada
- Registre como ADR as decisões marcadas "Vira ADR" no grill (difícil de reverter, estranha sem contexto e com alternativa real); as demais ficam só no registro de decisões. ADR em `docs/adr/ADR-NNNN-titulo.md`: contexto, decisão, análise de impacto (mesma tabela 2x2), consequências esperadas, status, link para a RFC. Se substitui outra ADR, marque a antiga como Substituída e linke as duas.
- **A decisão diz quem pode falar com quem?** ("a tela não acessa o banco direto", "só o módulo de cobrança usa o gateway"). Pergunte
  se ela vira **regra automática**: com o quality gate, o PR que furar a ADR reprova. Com o sim, grave em `docs/adr/regras.json`:

  ```json
  { "regras": [ { "adr": "ADR-0003", "porque": "a tela fala com a API, nunca com o banco",
                  "de": ["src/telas/"], "exceto": [], "naoPode": ["src/banco/", "pg"] } ] }
  ```

  O que termina com `/` é pasta do projeto; o resto é pacote. Confira com `node quality/arquitetura.mjs --tudo` (sem o gate, o script
  está em `../setup-quality-gate/templates/quality/`) e diga ao usuário quantos pontos já furam hoje: eles não travam, só os novos.
  Decisão que não é sobre quem importa quem não vira regra: não force. Decisão substituída leva a regra junto.
- **Registro de decisões**: adicione uma linha em `docs/decisoes.md` (tabela: Data | Decisão | Quem decidiu | Motivo | Link ADR/RFC | Status). É a linha do tempo única da evolução do produto. **"Quem decidiu" diz a verdade:**

  | Valor | Quando |
  | --- | --- |
  | Usuário | Há resposta dele para esta decisão |
  | Delegada à IA pelo usuário | Ele viu a escolha e disse para a IA decidir |
  | IA, aguarda confirmação | Todo o resto. Mostre a ele na próxima conversa |

- Quebre o plano de entrega em issues no GitHub (título, contexto, critérios de aceite, links, labels), mantendo painel local e GitHub iguais se houver. Cada PR da entrega cita o número no corpo (`RFC-0003`, `ADR-0007`): é assim que o painel liga bugs, incidentes e prazo à decisão.
- Cada issue que for funcionalidade nova ganha uma spec antes do código, com a skill `spec`: a RFC decide a estrutura, a spec diz como saber que aquela funcionalidade ficou pronta.
- Ideias fora do escopo vão para "Para depois".
- Atualize o índice de docs/README.

## 4. Revisão pós-implementação
- Depois que as issues da decisão forem entregues (ou quando o usuário pedir), adicione ao fim da ADR um bloco **Revisão pós-implementação**: data, o que foi feito (PRs), consequências confirmadas, efeitos não previstos, resultado (confirmada / ajustar / substituir). Se o repo tem a observabilidade, traga a nota da decisão no índice de qualidade (aba Decisões do painel): bugs, incidentes, mudanças no plano e previsto contra real.
- Se o resultado pedir mudança, proponha nova RFC/ADR e atualize `docs/decisoes.md`.

## 5. Ao terminar
Informe: arquivo da RFC, link do PR, escolhas técnicas com a resposta de cada uma, perguntas em aberto, ADRs, linhas novas no registro de decisões e issues criadas.
