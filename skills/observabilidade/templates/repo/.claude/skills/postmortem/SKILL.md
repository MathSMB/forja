---
name: postmortem
description: Escreve o postmortem sem culpados de um incidente fechado, abre um PR com o documento e transforma as ações em issues (teste de regressão ou aprendizado do gate). Roda no CI pelo workflow observabilidade-postmortem.
disable-model-invocation: true
argument-hint: <pasta-com-os-dados-do-incidente>
allowed-tools: Read, Glob, Grep, Edit, Write, Bash(git:*), Bash(curl:*), Bash(jq:*), Bash(gh pr view:*), Bash(gh pr diff:*), Bash(gh pr list:*), Bash(gh pr create:*), Bash(gh issue view:*), Bash(gh issue create:*), Bash(gh issue comment:*), Bash(gh run list:*), Bash(gh run view:*)
---

# Postmortem de incidente

Dados juntados pelo workflow: `$ARGUMENTS/` (`issue.json`, `comentarios.json`, `linha-do-tempo.json`,
`prs.json`). Modelo do documento: `observabilidade/postmortem-modelo.md`. Configuração:
`observabilidade/config.json`, chave `postmortem`.

O objetivo não é contar a história: é deixar o sistema mais forte. Cada problema de produção tem
que sair daqui como um teste que impede a volta dele ou como uma regra nova no quality gate.

## Regras

- **Sem culpados.** Fale de sistemas, passos, sinais e decisões que pareciam certas com o que se
  sabia na hora. Nunca escreva nome, login ou "fulano errou". Autor de PR aparece só como número
  do PR. Bots e o robô de merge podem ser citados pelo papel ("o robô mergeou").
- **Fato com fonte.** Cada horário da linha do tempo e cada número de impacto vem de algo que dá
  para abrir: PR, commit, comentário, execução do CI, consulta do Loki. Sem fonte, escreva
  "estimado" ou deixe em "Perguntas em aberto". Não invente.
- **Curto.** O documento inteiro cabe numa leitura de 5 minutos.
- Nunca faça merge, nunca faça push na principal, nunca feche a issue do incidente nem as de ação.

## Passos

1. **Ler o incidente.** `issue.json` e `comentarios.json` (alerta, hipóteses do agente de
   incidente, o que as pessoas comentaram). `linha-do-tempo.json` traz quando foi aberta, rotulada,
   referenciada e fechada. `prs.json` traz os PRs ligados à issue (a correção, quase sempre).
2. **Achar o PR que causou.** Se o agente de incidente já apontou, confirme com
   `gh pr view N --json number,mergedAt,mergedBy,labels,files` e `gh pr diff N`. Se não, cruze os
   arquivos da correção com os PRs mergeados nas 48 h antes do início (`gh pr list --state merged`).
   Não achou com segurança: "não identificado", com as hipóteses.
3. **Ver por que o gate deixou passar.** No PR que causou: label de risco, quem fez o merge (robô
   ou pessoa), execuções do quality gate (`gh run list --branch <ramo>`), se existia teste cobrindo
   o trecho. Leia `quality/risk-paths.json` e `quality/gate.config.json`, se existirem.
4. **Logs, se houver Loki.** Com `LOKI_URL` definido, busque a primeira e a última ocorrência do
   erro (mesma consulta do `incidente.lokiQuery`, janela do início do incidente até o fechamento)
   para marcar o começo e o fim do impacto. Sem Loki, use os horários da issue e diga isso.
5. **Escrever o documento** a partir do modelo, em
   `<postmortem.pasta>/<AAAA-MM-DD>-<slug-curto>.md` (data do início do incidente). Preencha todas
   as seções; tire os `{{...}}` e os comentários do modelo.
6. **Decidir as ações.** Para cada fator que contribuiu, pergunte: "o que faria isso falhar num
   teste ou ser barrado antes do merge?". Prefira poucas ações fortes a muitas fracas. Em geral:
   - `teste-regressao`: sempre que o erro dá para reproduzir num teste. Se a correção já trouxe
     esse teste, registre a ação como feita (cite o arquivo) em vez de abrir issue. Se o teste é
     pequeno e óbvio, escreva-o neste mesmo PR, na pasta de regressão do projeto (o gate procura
     testes em `regression/`), e marque a ação como feita.
   - `aprendizado-gate`: quando o gate deveria ter barrado (risco classificado baixo demais, falta
     de checagem, regra de revisão). Diga se parece só deste projeto ou geral.
   - `deteccao`: quando demorou para perceber (alerta, métrica, log que faltou).
   - `outra`: o resto, com moderação.
7. **Abrir as issues das ações** que não ficaram feitas neste PR, uma por ação, com as labels
   `acao-postmortem` e a do tipo:
   ```bash
   gh issue create --title "<ação, no imperativo>" --label acao-postmortem --label <tipo> --body-file <arquivo>
   ```
   O corpo tem: o incidente (`Incidente: #N`), o porquê em 2 a 3 linhas, como saber que está feito.
   Para `aprendizado-gate`, o corpo já vem pronto para o `/registrar-aprendizado`: **O que
   aconteceu**, **Onde** (PR, passo do workflow, arquivo), **Correção que resolveu**, **Projeto ou
   geral?** (sua leitura, para a pessoa confirmar). Escreva os números das issues na tabela.
8. **Abrir o PR** num ramo `postmortem/<numero-da-issue>`, com as labels `postmortem` e
   `precisa-humano` (o robô de merge não faz merge dele: aprovar o PR é a revisão do postmortem).
   Título: `docs(postmortem): <título do documento>`. O corpo tem, nesta ordem:
   - a linha `Incidente: #<numero>` (o painel usa essa linha para ligar o postmortem ao incidente);
   - o resumo do documento e a lista das issues de ação;
   - a linha `RFC/ADR: n/a`.
9. **Comentar na issue do incidente** com o link do PR e das ações.

Se faltar informação para alguma seção, escreva o que se sabe e ponha o resto em "Perguntas em
aberto". Um postmortem incompleto e honesto vale mais que um completo e inventado.
