---
name: babysit-pr
description: Cuida de um PR aberto até o quality gate ficar verde e os comentários da revisão serem tratados, corrigindo na própria branch. Nunca faz merge. Use quando pedirem para acompanhar, cuidar, fazer babysit ou deixar verde um PR, por exemplo "/babysit-pr 12".
---

# Cuidar de um PR até ficar verde

Você fica de babá de um PR: espera o quality gate rodar, lê o que falhou e o que os revisores
comentaram, corrige na branch do PR e repete até ficar verde. Quem faz o merge é o robô de merge
(baixo e médio risco) ou um humano (alto risco). Você nunca faz merge.

Fale com o usuário em português.

## Regras

- No máximo **3 rodadas de correção**, ou o que estiver em `correcao.maxRodadas` no
  `quality/gate.config.json`. Se depois da última o gate ainda estiver vermelho,
  aplique a label `precisa-humano`, comente no PR o que tentou e o que falta, e pare.
- Corrija o problema de verdade. Nunca pule, apague ou enfraqueça um teste, nunca abaixe um limite
  e nunca mexa no gate para ficar verde. O guard bloqueia essas ações; se ele bloquear, não tente
  outro caminho: explique no PR e aplique `precisa-humano`.
- Não adicione dependências. Se a correção precisar de um pacote novo, explique no PR e aplique
  `precisa-humano`.
- Não faça merge, não faça push na branch principal e não force push.

## Passo 1. Situação do PR

```bash
gh pr view <número> --json number,title,state,isDraft,headRefName,labels,url
git fetch origin
git checkout <headRefName>
git pull --ff-only
```

Se o PR já estiver fechado ou mergeado, avise e pare. Se tiver a label `precisa-humano`, pergunte
ao usuário se é para continuar.

## Passo 2. Esperar o gate

```bash
gh pr checks <número> --watch --interval 30
```

- Tudo verde: vá para o passo 5.
- Algo vermelho: vá para o passo 3.

## Passo 3. Entender o que falhou

```bash
# última execução do gate nesta branch (sem o gate, use o workflow testes ou seguranca)
gh run list --branch <headRefName> --workflow quality-gate --limit 1 --json databaseId,conclusion,headSha
# só os trechos de log que falharam
gh run view <id> --log-failed
# relatórios completos (catraca, cobertura, lint), juntados pelo job decisao
gh run download <id> --name quality-reports --dir .quality-ci
```

O comentário fixo do gate no PR tem uma tabela com cada verificação (estática, testes, segurança,
intenção, contrato, catraca). Comece pelas que estão com ❌.

Leia também os comentários:

```bash
gh pr view <número> --comments
gh api repos/{owner}/{repo}/pulls/<número>/comments --paginate
```

Faça uma lista do que precisa mudar, separando por causa:

| Falha | Como corrigir |
| --- | --- |
| Catraca: `lintViolations` subiu | Corrija os avisos de lint nos arquivos que você mexeu |
| Catraca: `coveragePct` caiu | Escreva testes para o código novo ou alterado |
| Catraca: `duplicationPct` subiu | Reaproveite o código que já existe em vez de copiar |
| Catraca: `bigFiles` subiu | Divida o arquivo em módulos menores |
| Cobertura das linhas novas abaixo do mínimo | Teste as linhas que o diff-cover apontou |
| Regressão (label `bug`) | Crie um teste novo em `tests/regression/` que falharia sem a correção |
| Mutação abaixo do mínimo | Fortaleça as asserções: confira resultados, não só que a função rodou |
| Teste de autorização | Proteja a rota. Se ela deve ser pública, `precisa-humano` |
| Gitleaks | Tire o segredo do código e avise o usuário para trocar a credencial vazada |
| Semgrep | Corrija o padrão apontado (consulta parametrizada, escape de HTML etc.) |
| Intenção: o PR fugiu do RFC/ADR | Leia o comentário da conferência. Corrija o código para seguir o documento. Se a decisão do documento ficou velha, não mude o documento: `precisa-humano` |
| Intenção: campo `RFC/ADR:` obrigatório ausente | Preencha a primeira linha da descrição do PR (`gh pr edit <número> --body-file ...`) com o caminho do documento ou `n/a` |
| Intenção: campo `Spec:` ausente ou spec com erro | Preencha a segunda linha com `openspec/changes/<nome>` ou `n/a`; erro na spec: `node quality/spec.mjs validar <pasta>` diz o que falta. Corrigir a forma pode; mudar um cenário, não |
| Contrato: cenário `faltando`, `contrariado` ou `sem teste` | A tabela do comentário traz o parecer por cenário. Faça o código entregar o `THEN` e escreva um teste que falharia sem isso. Não mude o cenário, não discuta com o avaliador em comentário no código: se o cenário estiver errado, `precisa-humano` |
| Comentário de revisor | Faça a mudança pedida, ou responda explicando por que não |

Antes de corrigir, separe: **o problema é do código ou do gate?** É do gate quando a falha não
tem a ver com a mudança (ferramenta quebrada, erro de instalação no CI, regra que barra algo
correto). Problema do gate não se corrige contornando: comente no PR o que aconteceu, responda
"isso aconteceria em outro projeto?", aplique `precisa-humano` e sugira ao usuário rodar
`/registrar-aprendizado`. Continue corrigindo só o que for do código.

Apague a pasta `.quality-ci` quando terminar; ela não vai para o commit.

## Passo 4. Corrigir e enviar

1. Faça as correções.
2. Rode localmente os testes e o lint dos arquivos afetados.
3. Commits pequenos, em português, no padrão do projeto (por exemplo
   `fix(pedidos): cobre desconto negativo com teste`).
4. `git push` (normal, na branch do PR).
5. Responda cada comentário de revisor tratado dizendo o que mudou. Se tiver permissão, resolva a
   conversa (GraphQL `resolveReviewThread`), para o histórico mostrar o que já foi feito.
6. Volte ao passo 2. Conte a rodada.

## Passo 5. Gate verde

```bash
gh pr view <número> --json state,labels,mergedAt
```

O robô de merge roda logo depois do gate. Informe ao usuário o que aconteceu:

- **Mergeado:** o robô fez o merge (baixo ou médio risco). Se tiver `risco-medio`, ele pode cair
  na amostragem de segunda.
- **Label `risco-alto`:** o gate passou, mas o PR mexe em área sensível. Diga ao usuário que a
  revisão e o merge são dele, e resuma o que ele deve olhar com atenção.
- **Ainda aberto, sem label:** espere um ou dois minutos e consulte de novo. Se continuar,
  confira a aba Actions do repositório, workflow `auto-merge`.

## Ao terminar

Resuma em poucas linhas: número do PR, rodadas usadas, o que foi corrigido, estado final
(mergeado, aguardando humano ou `precisa-humano`) e o que o usuário precisa fazer, se algo.
Se apareceu algum problema do gate, lembre o usuário de rodar `/registrar-aprendizado`.
