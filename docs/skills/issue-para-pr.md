# issue-para-pr

> Você abre uma issue e põe uma label. A IA faz a triagem, escreve o documento se precisar, coda, abre o PR e corrige até o gate ficar verde, contando na issue em que pé está.

| | |
| --- | --- |
| Bloco | 1 · Quality gate |
| Como chamar | `/issue-para-pr` instala; depois, a label `forja:fazer` na issue |
| Onde roda | No GitHub Actions |
| Usa IA no CI? | Sim: na triagem, na escrita e em cada correção, com limite de custo por issue |
| Arquivos | [`skills/issue-para-pr/`](../../skills/issue-para-pr/) |

## Para que serve

Do PR em diante a Forja já andava sozinha. Faltava o começo: pegar uma ideia escrita numa issue e levar até o
PR, sem você abrir o computador. Dá para tocar pelo celular.

## Quando usar

- Correções e funcionalidades que cabem numa issue bem escrita.
- Você está longe do computador, ou quer várias coisas andando ao mesmo tempo.

**Quando não usar:** ideia ainda solta ([`brainstorm`](brainstorm.md)), ou decisão que você quer discutir
conversando ([`rfc`](rfc.md), [`spec`](spec.md)).

## Como funciona

![Fluxo da issue-para-pr](../../skills/issue-para-pr/fluxo.png)

```text
label → triagem → (spec ou RFC → você aprova) → código → PR → gate → correções → merge por risco
```

1. **Label.** Só vale de quem tem permissão de escrita. De outra pessoa, a IA comenta que não vai rodar.
2. **Triagem.** Pequena vai para o código. Funcionalidade nova ganha uma spec. Grande, ou em caminho de alto
   risco, ganha uma RFC. O documento sai num PR só dele, e **o seu merge é a aprovação**.
3. **Código.** PR com título em Conventional Commits, `RFC/ADR:`, `Spec:` e `Closes #N`.
4. **Gate.** Vermelho, a IA lê o relatório e corrige, até `correcao.maxRodadas` (3) ou o custo máximo (US$ 5).
5. **Merge.** Baixo e médio, o robô; alto, você. Com `mergeSempreHumano: true`, todos são seus.
6. **Parou?** A label vira `forja:bloqueada`, com o motivo num comentário. Resolva e ponha `forja:fazer` de novo:
   as rodadas e o custo recomeçam.

**Segurança.** A IA não tem rede, segredo nem escrita no GitHub. Um script confere a mudança e recusa tudo se ela
tocar no gate, em dependências ou em alto risco sem RFC. Editar a issue depois da label também para o fluxo.

**Limite conhecido.** A IA não roda os testes antes do PR: quem roda é o gate, e o erro volta para ela na rodada
seguinte. É mais lento que no seu computador, e mais seguro.

## Exemplo

```text
#58 "O total do carrinho ignora o frete grátis"   + forja:fazer
  ▶️ Comecei.
  🔎 Triagem: pequena, vou direto para o código.
  📬 PR aberto: #59. Rodadas: 0 de 3 · custo estimado: US$ 0.61 de 5
  🔧 O gate reprovou o PR #59. Vou corrigir. (faltava o teste de regressão)
  🟢 Gate verde no PR #59.
  ✅ PR #59 mergeado. Pronto.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/issue-para-pr.yml` | O fluxo, em cinco jobs |
| `.github/scripts/issue-para-pr.mjs` | O que decide, comenta e publica, sem IA |
| `.claude/skills/implementar-issue/` | O roteiro da IA em cada etapa |
| `quality/gate.config.json` | `mergeSempreHumano`, `issueParaPr.custoMaximoUsd`, `correcao.maxRodadas` |

## O que precisa de você

1. O GitHub App da [`release`](release.md) (com permissão de leitura em Actions) ou o secret `RELEASE_TOKEN`.
2. O secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`.
3. A variável `FORJA_ROBO` com o nome do App.
4. No dia a dia: pôr a label, aprovar specs e RFCs, fazer o merge do alto risco.

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): julga o PR e decide o merge. É obrigatória.
- [`rfc`](rfc.md) e [`spec`](spec.md): os roteiros dos documentos.
- [`babysit-pr`](babysit-pr.md): o roteiro de correção.
- [`deploy`](deploy.md) e [`release`](release.md): continuam a partir do merge.

## Para saber mais

- [`SKILL.md`](../../skills/issue-para-pr/SKILL.md)
