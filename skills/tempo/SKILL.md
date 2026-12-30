---
name: tempo
description: Conduz um período longo da IA desenvolvendo sozinha (até 10 horas, em blocos de 2), com plano aprovado uma vez, trilho passo a passo pelas skills da Forja, revisão a cada 3 funcionalidades e travas por script. Use quando chamarem /tempo, ou pedirem "desenvolve por 4 horas", "fica trabalhando sozinho", "tem 2 horas para ir melhorando".
argument-hint: "<horas>h [objetivo]"
---

# /tempo

O usuário vai deixar você trabalhando sozinho. O que dá errado nesses períodos não é falta de código: é
funcionalidade inventada para preencher o tempo, processo largado no meio e defeito grave achado no fim. Aqui
você combina **o que vale a pena** no começo e depois segue um trilho.

Fale em português, para alguém júnior entender. `T` é
`node "${CLAUDE_SKILL_DIR}/scripts/tempo.mjs"`; em outra IA, troque pelo caminho real.

Pedido: `$ARGUMENTS`

## A regra que vale o tempo todo

**Pergunte ao script qual é o próximo passo (`T proximo`) e faça só aquele.** Não pule passo, não pegue item fora
do plano e não faça merge. Se a Forja não cobrir algo, não improvise fora dela: anote no diário, siga com o que
der e apresente no final. Barrado? O script explica; não procure outro caminho para a mesma ação.

## 1. Preparar

- Turno aberto (`T status`)? Vá para a seção 3.
- **Travas:** `T ligar`. Se ele ligou agora, elas só valem numa **sessão nova**: peça para o usuário abrir uma e
  chamar `/tempo` de novo. Com o quality gate, `.claude/` é protegida: quem roda o comando é o usuário. Fora do
  Claude Code não há travas: diga isso e pergunte se ele quer seguir só com o texto.
- **Skills do trilho:** `spec`, `testes`, `seguranca`, `commit` e `gravar-demo`. Falta alguma? Diga ao usuário e ofereça
  `npx github:MathSMB/forja init --blocos 1,4,5`. Dá para seguir sem, só com o texto de cada passo.
- **Projeto:** leia PRD (inclusive o **fora de escopo**), RFCs, `docs/decisoes.md`, `CLAUDE.md`, issues abertas,
  diário e o relatório do último turno. Rode os testes. Vermelho, sem testes ou sem remoto: resolva isso primeiro.

## 2. Planejar com o usuário

**Uma rodada de perguntas**, no formato da `../grill/SKILL.md`, cada uma com a sua recomendação: o objetivo do
turno, para quem é, o que não pode quebrar, o que fica fora. Não pergunte o que os documentos respondem.

Monte a lista em **ordem de valor para o objetivo**:

- O que trava o objetivo vem primeiro. Se só o usuário destrava, vai em `dependeDeVoce`.
- Corrigir e desfazer erro do dia a dia costuma valer mais que tela nova.
- Item que o PRD pôs fora de escopo não entra sem o usuário dizer que mudou de ideia.
- Mudança de arquitetura, banco ou stack não entra sem RFC aprovada.
- **Tecnologia difícil de trocar precisa da resposta do usuário.** O script lê as RFCs em vigor e recusa o plano se faltar
  alguma. Sem RFC, declare em `escolhasTecnicas`; `[]` só se o turno não traz nenhuma. Faltou? Pergunte (skill `rfc`,
  passo 0.6). Nunca escreva a resposta por ele: a lista aparece no plano que ele vai ler.
- **Não consegue dizer em uma frase como o item serve ao objetivo? Não entra.**
- Lista curta para o tempo pedido: diga "isso cabe em 2 blocos, não em 5" e proponha menos horas. Não encha.

Grave num arquivo temporário e rode `T planejar <arquivo>`:

```json
{"horas": 4, "objetivo": "primeira vidraçaria usar em uma obra real", "testes": "npm test && npm run e2e",
 "naoQuebrar": ["cálculo das medidas"], "foraDeEscopo": ["nota fiscal"], "dependeDeVoce": ["vidraceiro validar folgas"],
 "escolhasTecnicas": [{"escolha": "Banco", "opcao": "PostgreSQL", "resposta": "\"pode ser o recomendado\""}],
 "blocos": [{"pronto": "todo erro comum se desfaz pela tela", "itens": [
   {"titulo": "Desfazer pagamento", "porque": "erro comum no balcão", "tipo": "feature", "tela": true},
   {"titulo": "Total arredonda errado", "porque": "cobra a menos", "tipo": "correcao"}]}]}
```

Cada bloco tem até 2 horas, e o turno vai até 10. O script acrescenta uma revisão a cada 3 itens e no fim de cada
bloco. Mostre a tabela que ele devolve e peça para responder **"aprovado"**. Pediu mudança? Ajuste e planeje de
novo. Quem registra a aprovação é o gancho, com a mensagem do usuário: nunca tente registrar por ele.

Aprovado: crie a branch de trabalho e rode `T comecar`.

## 3. Trabalhar

`T proximo` → faça o passo, com a skill que ele indicar → `T feito` → repita.

| Situação | Comando |
| --- | --- |
| Mesmo erro 3 vezes, ou 15 minutos nele | O script estaciona o item; guarde o que fez e siga |
| Tempo do teste esgotou | Não conta como falha. Feche o que pesa na máquina e rode de novo; na terceira vez, estaciona |
| O motivo de um item ter parado sumiu | `T devolver <id> "<o que mudou>"`, uma vez por item |
| Um ajudante entregou o código pronto | No passo do teste: `T feito --comando "..." --ja-existe "<arquivos>"`. O script tira o código, vê o teste falhar e devolve |
| CI do PR vermelho | `T ci "<o que falhou>"` abre o conserto, na frente |
| Não dá para seguir sem decisão do usuário | `T estacionar "<o que falta decidir>"` |
| Defeito grave (perde dado, vaza dado, cobra errado, ninguém entra) | `T grave "<título>"`: passa na frente |
| Ideia boa fora do plano | `T ideia "<texto>"`, e **não faça** |
| O usuário escreveu no meio | Responda e volte ao trilho. "Pare" põe em pausa; `T retomar` devolve o tempo |

- **A aprovação do plano vale pela da `spec`:** não pare para pedir outra. O que você decidir sozinho vai em
  "Decidido sem perguntar" e no relatório.
- Um comando por vez para testar e para salvar. Nunca junte teste e merge, ou teste e push, na mesma linha.
- Teste que falha: descubra se o erro é do código ou do teste **antes** de mexer no teste.
- Lista acabou antes do tempo? O turno acaba antes. Não invente item.

## 4. Fechar cada bloco

`T fechar-bloco` roda todos os testes, confere que nenhum sumiu e libera o bloco seguinte. Depois:

1. Faça commit de `docs/forja/`, suba a branch e abra um PR do bloco. Se só pode usar uma branch, atualize o mesmo
   PR com uma seção por bloco. **O merge é do usuário** ou do robô do quality gate.
2. Mande um resumo de até 5 linhas. O script listou regras de negócio que você criou? Ponha a lista e peça a confirmação,
   **sem parar o turno**. O usuário respondeu: atualize a origem pela skill `regras-de-negocio`.
3. **Acompanhe o PR até ficar verde**, sem parar o turno: entre um passo e outro, `T pr` lê o CI. Vermelho? Leia a falha como
   na skill `babysit-pr` e conserte; na terceira vez, para e vai para o relatório. Sem CI ou sem remoto: `T pr --sem "<motivo>"`.
   O turno não encerra sem isso.
4. `T proximo` relê o objetivo e abre o próximo bloco.

Testes falhando 3 vezes no fechamento encerram o turno: trabalho novo em cima de base quebrada só piora.

## 5. Encerrar

`T encerrar` cria o relatório em `docs/forja/tempo/`. Preencha com honestidade o que **não foi provado**, o que
**precisa do usuário** e o que **decidiu sozinho**. Rode `T encerrar` de novo, faça commit, suba e mostre no chat,
do mais importante para o menos. Termine com os atritos do diário e a oferta de rodar `/registrar-aprendizado`.

## O que o trilho não garante

As travas provam que os passos aconteceram, não que foram bem feitos, e leem comando como texto. Spec fraca e revisão
preguiçosa passam. Não use a trava como desculpa: o usuário vai confiar no relatório.
