# Camada de intenção: o PR seguiu o RFC/ADR?

O gate julga se o código está bom. A camada de intenção julga se ele faz **o que foi decidido**.
Assim você aprova a decisão (o RFC ou ADR) antes do código e deixa de revisar linha por linha.

## As peças

| Peça | Onde fica | O que faz |
| --- | --- | --- |
| Campo `RFC/ADR:` | `.github/pull_request_template.md` | O PR diz qual documento implementa, ou `n/a` |
| `quality/intencao.mjs` | `quality/` | Lê o campo e diz se a conferência roda (sem IA) |
| Job `intencao` | `.github/workflows/quality-gate.yml` | A IA confere o PR contra o documento; se fugiu, o job fica vermelho e o robô não faz merge |
| Skill `conferir-adr` | `.claude/skills/conferir-adr/` | Roteiro da conferência; comenta no PR e deixa comentário inline em cada fuga |
| Workflow `resumo-rfc-adr` | `.github/workflows/` | Resumo de uma tela de todo RFC/ADR novo ou alterado num PR |
| Skill `resumo-adr` | `.claude/skills/resumo-adr/` | Roteiro do resumo |
| Pastas de RFC/ADR em alto risco | `quality/risk-paths.json` | Documento de decisão só entra com você aprovando |

O job `intencao` fica **dentro** do workflow `quality-gate` de propósito: o robô de merge acorda
quando esse workflow termina. Se fosse um workflow separado, o robô poderia fazer o merge antes
da conferência acabar.

## Spec por funcionalidade (campo `Spec:`)

O RFC/ADR vale para muitas funcionalidades; a spec (skill `spec`) descreve uma, com cenários
`WHEN`/`THEN`. O PR cita a pasta na segunda linha: `Spec: openspec/changes/<nome>`, ou `n/a`.
`quality/spec.mjs` confere, sem IA, se a pasta existe e se a spec está completa. O campo é obrigatório por
padrão (`spec.exigirCampo`), com `n/a` aceito; do Dependabot e do release-please ele não é cobrado.

## O contrato foi cumprido? (job `avaliador`)

```text
avaliador (IA, só leitura) → parecer por cenário → decisao (script) → vermelho? babysit-pr corrige → avalia de novo
```

- Quem avalia não é quem escreveu: é outra sessão, sem permissão de escrita e com roteiro de procurar
  falha. Dá para usar outro modelo com a variável `QG_MODELO_AVALIADOR`.
- `quality/contrato.mjs` decide. Cenário sem parecer, sem código ou sem teste que o prove reprova.
- O `babysit-pr` lê a tabela e corrige, até `correcao.maxRodadas` (padrão 3); depois, `precisa-humano`.
- PR que só traz a spec não é avaliado: ele existe para você aprovar o contrato.
- Sem a chave da Anthropic, o gate avisa na tabela que o contrato não foi avaliado, e não reprova.

## Quando a IA roda

- Campo com caminho ou link: roda e decide `segue`, `fugiu` ou `sem-doc`. Só `segue` deixa o job verde.
- Campo `n/a`: não roda (sem custo). Use para mudança pequena sem decisão nova.
- Campo ausente: não roda. Se `intencao.exigirCampo` for `true` no `gate.config.json`, o job fica
  vermelho até o campo ser preenchido.
- Sem o secret `ANTHROPIC_API_KEY` (ou `CLAUDE_CODE_OAUTH_TOKEN`): não roda e deixa um aviso.

## Quando o PR fugiu do documento

O agente (babysit-pr) lê o comentário. Se o código está errado, corrige. Se o documento ficou
velho (a decisão mudou), ele não corrige sozinho: aplica `precisa-humano` e explica. Atualizar o
RFC/ADR é decisão sua.

## Spec que a IA consegue conferir

Peça estes três itens em todo RFC/ADR (vão no `CLAUDE.md`):

1. **Critério de aceite testável:** número, não adjetivo ("responde em menos de 200 ms com mil usuários").
2. **Não objetivos:** o que não é para fazer. Sem isso, a IA "melhora" o que ninguém pediu.
3. **Exemplos concretos:** esta entrada vira esta saída.

## Ferramentas de spec (opcionais)

Um dono por etapa, para não ter tarefa duplicada:

| Etapa | Dono sugerido |
| --- | --- |
| Entrevista e rascunho do RFC/ADR | Grill With Docs (`npx skills add https://github.com/mattpocock/skills --skill grill-with-docs`) ou a skill `/rfc` do usuário |
| Spec por funcionalidade | Skill `spec` da Forja (`openspec/`), conferida no job `intencao` |
| Outra opção: spec ancorada (critério de aceite ↔ teste) | ONP Spec Driven (`npx @onovoprogramador/onp-spec init --agents claude`) |
| Audit mecânico no CI | Passo "Audit da spec (ONP)" do job `qualidade`: roda `npx @onovoprogramador/onp-spec audit --ci` quando existe `.spec/` |
| Conferência de intenção | Job `intencao` |

O `audit --ci` da ONP sai com erro se um critério de aceite não tiver teste passando (conferido no
README e no ARQUITETURA.md da ONP em 17/12/2026).

## Custo

Uma execução de IA por PR que cita documento, limitada por `--max-turns 30` e `timeout-minutes: 15`.
Com o token da assinatura (`CLAUDE_CODE_OAUTH_TOKEN`, gerado com `claude setup-token`), o uso sai do
plano do Claude em vez da API.
