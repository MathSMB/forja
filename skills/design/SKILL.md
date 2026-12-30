---
name: design
description: Escolhe a direção visual de um produto antes de codar as telas. Lê o PRD e a RFC, cria 5 direções diferentes (no Paper por MCP, ou em HTML), confere o contraste WCAG AA, ajuda a escolher uma e grava ADR, tokens e o design system. Use quando pedirem direção visual, identidade, cara do app, paleta, design system do zero ou protótipo das telas, depois da rfc e antes do código, ou com /design.
argument-hint: "[<caminho do PRD ou RFC>]"
---

# /design

Sem uma direção escolhida, cada tela inventa o seu estilo. Aqui a pessoa vê 5 caminhos de verdade, escolhe
um, e ele vira regra: um ADR, `design/tokens.json` e `docs/design-system.md`. Não escreva código do produto.

Fale em português, de forma simples. `${CLAUDE_SKILL_DIR}` é a pasta deste arquivo; em outra IA, troque pelo
caminho real, por exemplo `.agents/skills/design`.

## 1. Entender

- Leia o PRD e a RFC (`docs/prd/`, `docs/rfc/`, ou o caminho em `$ARGUMENTS`). Sem documento, leia o README e
  pergunte em uma rodada: quem usa, em que situação, e o que a pessoa precisa sentir.
- Já existe design system (`design/tokens.json`, tema do Tailwind, biblioteca de componentes)? Então não
  recomece: diga o que achou e pergunte se é para trocar ou só completar. Marca existente (logo, cor, fonte)
  é limite, não sugestão.
- **Pergunte pela referência:** "tem algum site, app, documento ou imagem que você quer que pareça?" Se já mandou no
  pedido ou na conversa, use essa, sem perguntar de novo. Abra e anote a **estrutura** dela: o que vem primeiro, como
  agrupa, densidade, hierarquia. Aproveite a estrutura, não copie marca, texto nem imagem de outra empresa.
- **Pergunte o que o cliente final recebe:** tela, PDF, e-mail, mensagem, papel impresso. Quem usa o sistema e quem
  recebe o resultado podem ser pessoas diferentes. Se esse documento é o centro do produto (a proposta, o orçamento, o
  laudo), ele é a **primeira** coisa a desenhar, antes das telas.
- Escolha as **2 ou 3 telas principais**: as que a pessoa mais usa, não a de login.

## 2. Onde desenhar

- **Com o Paper:** se houver ferramentas do MCP `paper`, use. Ele roda no computador da pessoa e só responde
  com o Paper Desktop aberto e um arquivo carregado. Para ligar, ela usa o botão do Claude no painel de MCP do
  Paper Desktop ([instruções](https://paper.design/docs/mcp)). Liste as ferramentas que o servidor oferece antes
  de usar, em vez de supor nomes, e crie um quadro por tela, com o nome `<Direção> / <Tela>`. Não mude os
  quadros que já existiam.
- **Sem o Paper** (ou se ele não responder): telas em HTML, em `design/direcoes/<id>-<tela>.html`, um arquivo
  só por tela, sem dependência. Não insista na conexão: avise em uma linha e siga.

## 3. Criar as 5 direções

Leia `${CLAUDE_SKILL_DIR}/references/direcoes.md`. Grave `design/direcoes.json` e desenhe as mesmas telas em
todas (e o documento do cliente final, se houver), com **o mesmo conteúdo** e textos reais do produto, para a comparação ser justa. Confira:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/design.mjs" validar design/direcoes.json
node "${CLAUDE_SKILL_DIR}/scripts/design.mjs" html design/direcoes.json   # design/direcoes.html
```

**Com referência, pelo menos três das cinco partem dela**, cada uma aproveitando uma parte diferente; as outras duas podem
fugir, e dizem por quê. O script confere.

O script reprova contraste abaixo do WCAG AA e direções parecidas demais. Corrija a direção, nunca a régua.
Depois abra as telas e olhe cada uma: texto cortado, sobreposto, desalinhado? Corrija antes de mostrar. O script
só confere as cores da lista; o que você usar fora dela é com você.

## 4. Escolher (grill curto)

Mostre as 5 com nome, uma frase, o que aproveitou da referência e o que cada uma sacrifica. Diga qual recomenda e por quê. Depois, uma ou
duas rodadas no formato da `grill` (abra e siga `../grill/SKILL.md`): qual direção? mistura alguma coisa de
outra? o que incomodou? Misturou, ajuste o JSON da escolhida, rode `validar` e mostre de novo. **Não siga sem
o "é essa".**

## 5. Gravar

```bash
node "${CLAUDE_SKILL_DIR}/scripts/design.mjs" escolher design/direcoes.json <id>
```

1. Ele cria `design/tokens.json` e `docs/design-system.md`, e não sobrescreve os que existem. Complete a tabela
   de componentes.
2. **ADR** na pasta de ADR do projeto (`docs/adr/ADR-NNNN-direcao-visual.md`), no formato da `rfc`: a escolhida,
   as outras quatro com o motivo de cada recusa, e a consequência. Linha em `docs/decisoes.md`, se existir.
3. **Documento do cliente final:** se houver, guarde o protótipo aprovado em `design/referencia/documento.html` e complete a
   seção dele no `docs/design-system.md`.
4. **Referência das telas:** guarde a imagem de cada tela aprovada em `design/referencia/<tela>.png`, do
   tamanho da gravação (1280x720 por padrão). É com ela que a `gravar-demo` compara os PRs.
5. Apague as telas em HTML das que não foram escolhidas, se a pessoa concordar. O `direcoes.json` fica: é o registro.

## 6. Passar adiante

- Com o quality gate instalado, ligue a regra do design system: `/setup-quality-gate`, no modo atualizar. Ele lê
  `design/tokens.json` e passa a cobrar o uso dos componentes e tokens.
- Próximo passo: `/spec` da primeira funcionalidade com tela.

Termine dizendo: a direção escolhida, os arquivos criados e o que ficou para a pessoa.
