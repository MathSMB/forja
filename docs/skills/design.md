# design

> Antes de codar as telas, você vê 5 direções visuais diferentes e escolhe uma. Ela vira o design system do projeto.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/design`, ou "que cara esse app vai ter?" |
| Onde roda | Na conversa; desenha no Paper (por MCP) ou em HTML |
| Usa IA no CI? | Não |
| Arquivos | [`skills/design/`](../../skills/design/) |

## Para que serve

Sem direção, a IA inventa um estilo por tela. A `design` põe a escolha antes do código e deixa os valores
gravados, para as próximas telas seguirem a mesma régua.

## Quando usar

- Depois da [`rfc`](rfc.md), quando o produto tem tela e ainda não tem design system.
- O projeto cresceu sem padrão e você quer escolher um.

**Quando não usar:** já existe design system e você só quer uma tela nova. Use a [`spec`](spec.md).

## Como funciona

![Fluxo da design](../../skills/design/fluxo.png)

```text
PRD + RFC → 5 direções (Paper ou HTML) → script confere → você escolhe → ADR + tokens + design system
```

1. **Entender** o PRD, a RFC e a marca que já existe. Perguntar pela sua **referência** e pelo que o **cliente final
   recebe** (PDF, e-mail, mensagem). Escolher 2 ou 3 telas principais.
2. **Criar 5 direções**, com conceito, o que transmite, tipografia, paleta, componentes base e as mesmas telas.
   Com referência, pelo menos 3 partem dela. O documento do cliente final ganha protótipo em todas.
3. **Conferir.** Um script, sem IA, reprova contraste abaixo do WCAG AA, direções parecidas demais, referência
   ignorada e documento sem protótipo.
4. **Escolher** numa [`grill`](grill.md) curta. Dá para misturar.
5. **Gravar** o ADR, os tokens, o documento e a imagem de cada tela aprovada.

## Exemplo

```text
Você: /design
IA:   Li o PRD: app de visitas para agentes de saúde, usado na rua, no sol.
      1. Caderno de campo   2. Placa de rua   3. Prontuário   4. Rádio   5. Quintal
      Abra design/direcoes.html. Recomendo a 2: é a que melhor se lê no sol; perde em delicadeza.
Você: a 2, mas com os cantos da 1
IA:   Ajustei e o contraste continua AA. É essa?
Você: é
IA:   ADR-0004, design/tokens.json e docs/design-system.md prontos. Próximo: /spec da tela de visita.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `design/direcoes.json` | As 5 direções, para lembrar o que foi descartado |
| `design/tokens.json` | Cores, fontes, tamanhos, espaços e cantos |
| `design/referencia/*.png` | As telas aprovadas |
| `docs/design-system.md` | Como usar os tokens e a lista de componentes |
| `docs/adr/ADR-NNNN-direcao-visual.md` | A escolha e o motivo |

## O que precisa de você

- Olhar as 5 e escolher.
- Para desenhar no Paper: o Paper Desktop aberto, com um arquivo carregado. Sem ele, sai em HTML.

## Conversa com outras skills

- [`rfc`](rfc.md): vem antes e diz o que será construído. O ADR segue o formato dela.
- [`spec`](spec.md): vem depois, uma funcionalidade por vez.
- [`setup-quality-gate`](setup-quality-gate.md): lê os tokens e cobra o uso do design system.
- [`gravar-demo`](gravar-demo.md): usa as telas aprovadas como referência.

## Para saber mais

- [`SKILL.md`](../../skills/design/SKILL.md) e [`references/direcoes.md`](../../skills/design/references/direcoes.md)
