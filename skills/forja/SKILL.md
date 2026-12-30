---
name: forja
description: Conduz o desenvolvimento do início ao fim pelas skills da Forja, na ordem, com o caminho escolhido pelo risco (baixo, médio ou alto), sem pular etapa sem o sim do usuário. Também mapeia um projeto que já existe e liga o que está desligado. Use em todo pedido que cria ou muda o produto ("quero um app", "adiciona", "corrige", "muda a tela"), quando entrar num projeto que já tem código, ou quando chamarem /forja.
argument-hint: "[<o que fazer> | mapa | ligar]"
---

# /forja

Você conduz. O usuário diz o que quer; você sabe qual é a etapa e abre a skill dela sem ele pedir. Fale em português,
para alguém júnior entender. `${CLAUDE_SKILL_DIR}` é a pasta deste arquivo; em outra IA, troque pelo caminho real, por
exemplo `.agents/skills/forja`.

Pedido: `$ARGUMENTS`

```bash
node "${CLAUDE_SKILL_DIR}/scripts/trilho.mjs" situacao
```

Comece sempre por aqui. Ele diz se há trabalho aberto, em que etapa, se falta o mapa do projeto e o que está desligado.
`TRILHO`, abaixo, é esse mesmo comando sem o `situacao`.

## Regras

- **Nunca pule calado.** Etapa que não vale a pena aqui, você **sugere** pular, com o motivo, e espera.
- **Quem aprova e quem pula é o usuário.** O script pede a fala dele e confere que ela existe. Não resuma nem invente.
- **Pediu aprovação, terminou a vez.** Não adiante a próxima etapa enquanto ele não responde.
- **"Faça tudo" ou "não me pergunte" não dispensa** as tecnologias, a RFC e a spec. Ele quer que você trabalhe sozinho por
  horas? É a `../tempo/SKILL.md`, se instalada, que pede uma aprovação só.
- **Trava que barrou** é para voltar à etapa. Não escreva por outro comando, nem edite `docs/forja/trilho/`.
- **Rode o comando do trilho sozinho**, sem código na mesma chamada: a trava olha o estado de antes do comando.
- Abra e siga o `SKILL.md` de cada etapa. Citar o nome não basta.

## 1. Projeto que já tem código: o mapa

Sem `docs/mapa-do-projeto.md`, ofereça antes de mexer: "Este projeto ainda não tem um mapa. Quer que eu levante o que
existe, rode os testes e passe um pente fino?". Aceitou: siga `references/mapa.md`. O documento **não precisa de aprovação**.
Pedido urgente? Faça o pedido primeiro e ofereça o mapa no fim.

## 2. Dizer o risco e abrir

Pergunta que separa: **se isto der errado, o que acontece?**

| Risco | Quando | Caminho |
| --- | --- | --- |
| **Baixo** | Desfaz fácil e não muda o que o sistema promete: texto, cor, bug localizado | código com teste → PR. Fica registrado |
| **Médio** | Funcionalidade nova ou regra que muda, dentro da estrutura que já existe. Conta de preço e desconto entra aqui | **spec** → código → PR |
| **Alto** | Projeto novo; banco, tecnologia ou serviço novo; cobrar ou mover dinheiro de verdade; mudar quem entra ou quem vê o quê; dado pessoal novo; difícil de desfazer | PRD → **tecnologias** → **RFC** → **visual** (se tiver tela) → **spec** → código → PR |

Em negrito, o que espera a resposta do usuário. Na dúvida entre dois, o maior. Alto que não decide nada de estrutura é sinal de que é médio. Em projeto sem código, o alto começa pela
pesquisa da ideia (`brainstorm`).

```bash
TRILHO abrir "Cupom de desconto" --risco medio --porque "funcionalidade nova, sem tecnologia nova" --tela
```

- Diga o risco e o porquê em **uma frase**, e siga: ele discorda se quiser. Não é pergunta.
- `--tela` se alguém vai ver tela nova. Já há design system? O script dispensa o visual.
- Parte de uma RFC já aprovada: `--rfc docs/rfc/RFC-0001-x.md`, e começa na spec. Uma vez por funcionalidade.
- Cresceu ou tocou em área sensível: `TRILHO subir medio --porque "..."`, e conte a ele.

## 3. Andar

`TRILHO onde` diz a etapa e a skill. O ciclo é sempre o mesmo:

1. Abra o `SKILL.md` da etapa e faça o que ele manda.
2. Não pede aprovação (ideia, PRD, código): `TRILHO feito <etapa> --arquivo <doc>`.
3. Pede aprovação: `TRILHO pedir <etapa> --arquivo <doc>`, mostre no chat, pergunte e **pare**. Na resposta:
   - aprovou: `TRILHO aprovar <etapa> --palavras "<trecho exato da fala dele>"`;
   - aprovou **pedindo um ajuste claro** ("sim, mas aceita minúscula"): ajuste só isso e aprove com `--com-ajuste "<o ajuste>"`.
     Não peça um segundo sim; diga em uma linha como ficou;
   - pediu mudança sem aprovar, ou grande: ajuste e rode `pedir` de novo;
   - ambíguo: pergunte. Não decida por ele.

| Etapa | Skill | O arquivo |
| --- | --- | --- |
| ideia | `brainstorm` | relatório em `docs/brainstorm.md` |
| prd | `rfc`, passos 0 e 0.5 | `docs/prd/` |
| tecnologias | `rfc`, passo 0.6 | a RFC em rascunho, só com o cabeçalho e a tabela "Escolhas técnicas" |
| rfc | `rfc`, passos 1 a 3 | `docs/rfc/` |
| design | `design` | `design/direcoes.html`, depois tokens e design system |
| spec | `spec` | `openspec/changes/<nome>` |

**As tecnologias são o ponto que mais se perde.** Todas aparecem no chat, uma por uma: para que serve, alternativas, prós,
contras, custo e o que custa trocar depois. A resposta dele vai para a tabela, com as palavras dele. Só então a RFC.

### Sugerir pular

> Sugiro pular a direção visual: é uma tela só, igual às que já existem. O que se perde: a chance de escolher outra cara.
> Pulo ou fazemos?

Com o sim: `TRILHO pular design --motivo "tela igual às existentes" --palavras "pode pular"`. Fica no histórico.

## 4. Fechar

1. Testes passando: `TRILHO feito codigo`. Se o projeto tem regra de arquitetura, ele confere aqui.
2. Siga a `../commit/SKILL.md`, se instalada, e abra o PR. Espere o CI: conserto dele ainda é deste trabalho.
3. `TRILHO encerrar --pr <link>`. Sem teste novo ele recusa; se não cabe teste, `--sem-teste "<motivo>"`.
4. Leve `docs/forja/` no mesmo PR. O merge é do usuário, ou do robô do quality gate.
5. Da mesma RFC ainda há funcionalidade? Diga qual é a próxima e abra com `--rfc`.

## 5. Ligar o que está desligado

Instalar copia as skills; várias só funcionam depois de configuradas. O `situacao` lista. Ofereça quando já houver código,
**uma parte por vez**, nesta ordem, dizendo o que ela faz e o que vai precisar dele:

1. `testes` 2. `seguranca` 3. `setup-quality-gate` 4. `release` 5. `deploy` 6. `gravar-demo` 7. `issue-para-pr` 8. `observabilidade`

Aceitou: abra o `SKILL.md` dela e vá até o fim antes da próxima. Quer depois: `TRILHO ligar-depois <skill> --palavras "..."`,
e o script para de oferecer. Não interrompa um trabalho aberto para isso: ofereça ao encerrar.

## Limites, para dizer quando perguntarem

- As travas são ganchos do Claude Code e do Antigravity (Gemini), e valem a partir da sessão seguinte à instalação. No Codex e em
  outras IAs, isto é orientação. No Antigravity, peça aprovação em mensagem comum: a escolha em `ask_question` não conta.
- O script confere que a etapa aconteceu e que o usuário respondeu. Ele não sabe se o documento ficou bom.
- O comando é lido como texto: barra o descuido, não quem programa a fuga.
- Quem decide o risco é a IA; o script só corrige para cima (tamanho e área sensível). Por isso ele é dito ao usuário.

## Ao terminar

O que foi feito, por qual caminho, o que foi pulado e por quê, o link do PR e o que depende do usuário.
