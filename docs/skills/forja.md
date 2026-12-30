# forja

> Você diz o que quer construir; ela sabe em que etapa o projeto está e chama as outras skills na ordem, sem pular calada.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | Sozinha, em todo pedido que muda o produto; `/forja`, `/forja mapa` ou `/forja ligar` |
| Onde roda | Na conversa, com ganchos do Claude Code e do Antigravity (Gemini) |
| Usa IA no CI? | Não |
| Arquivos | [`skills/forja/`](../../skills/forja/) |

## Para que serve

As skills já tinham uma ordem, mas ela era só texto: a IA pulava etapa, começava a programar e nem mostrava as tecnologias.
A `forja` guarda a etapa num arquivo, lembra a IA a cada mensagem e **barra código fora de hora**.

## Quando usar

- Projeto novo, funcionalidade, correção: qualquer pedido que mexe no produto. Você não precisa citar o nome.
- Projeto que já existe e ninguém documentou.
- Para ligar testes, segurança e deploy que foram instalados e estão desligados.

**Quando não usar:** para a IA trabalhar sozinha por horas, use a [`tempo`](tempo.md), que tem o próprio trilho. Para descobrir o que
deu errado num projeto, a [`analise`](analise.md).

## Como funciona

![Fluxo da forja](../../skills/forja/fluxo.png)

```text
pedido → risco → etapas na ordem → você aprova as que decidem algo → código com teste → PR → registro
```

| Risco | Quando | Caminho |
| --- | --- | --- |
| **Baixo** | Desfaz fácil: texto, cor, bug localizado | código com teste → PR, com registro |
| **Médio** | Funcionalidade nova na estrutura que já existe | **spec** → código → PR |
| **Alto** | Projeto novo, tecnologia ou serviço novo, acesso, dinheiro de verdade, difícil de desfazer | PRD → **tecnologias** → **RFC** → **visual** → **spec** → código → PR |

Em negrito, o que espera a sua resposta.

- **O risco sobe:** mudança "pequena" que passa de 200 linhas ou toca em login, dinheiro, permissão ou banco é barrada até subir.
- **Pular é com você:** a IA sugere, com o motivo e o que se perde. O script só aceita com um trecho de mensagem sua, e confere
  que ela existe.
- **Projeto que já existe:** a IA escreve `docs/mapa-do-projeto.md` com o que há hoje, roda os testes e propõe os que faltam e um
  pente fino. O mapa não precisa da sua aprovação.

## Exemplo

```text
Você: adiciona cupom de desconto, faz direto
IA:   Risco médio: muda a conta, sem tecnologia nova. Sugiro uma spec curta. Quais cupons existem?
Você: PROMO10, 10%
IA:   A spec: compra de 100 com PROMO10 dá 90; cupom errado dá "Cupom inválido"... É isso?
Você: sim
IA:   (só agora consegue mexer no código)
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `docs/forja/trilho/` | O estado de cada trabalho. Só o script muda |
| `docs/forja/trilho.md` | O histórico: o que foi feito, com que risco, o que foi pulado e por quê |
| `docs/mapa-do-projeto.md` | O mapa, em projeto que já existia |
| `CLAUDE.md` e `AGENTS.md` | A instrução permanente, entre marcas `forja:trilho` |
| `.claude/settings.json` e `.agents/hooks.json` | Os ganchos, do Claude Code e do Antigravity |

O trecho da mensagem em que você aprovou ou pulou fica no estado do trabalho, que vai para o repositório. O resto da conversa
fica só dentro do `.git`, na máquina.

## O que precisa de você

- Abrir uma sessão nova depois de instalar: é quando os ganchos passam a valer.
- Responder as tecnologias, a RFC, o visual e a spec.
- Discordar do risco, se a IA errou.

**Limites:** as travas existem no Claude Code e no Antigravity; em outra IA, é orientação. No Antigravity elas seguem a documentação oficial e
passam nos testes simulados, mas ainda falta a prova ao vivo ([#48](https://github.com/MathSMB/forja/issues/48)). O script garante que a etapa aconteceu e que você
respondeu, não que o documento ficou bom. Ele barra o descuido, não quem programa a fuga. Para desligar, instale com
`--sem-trilho`, ou apague os ganchos com `trilho.mjs` do `.claude/settings.json`, o item `forja-trilho` do `.agents/hooks.json` e o bloco `forja:trilho` do `CLAUDE.md`.

## Conversa com outras skills

- [`brainstorm`](brainstorm.md), [`rfc`](rfc.md), [`design`](design.md), [`spec`](spec.md) e [`commit`](commit.md): são as etapas.
- [`tempo`](tempo.md): com um turno aberto, a `forja` se cala. [`issue-para-pr`](issue-para-pr.md): no GitHub Actions, também.
- [`testes`](testes.md), [`seguranca`](seguranca.md), [`setup-quality-gate`](setup-quality-gate.md), [`release`](release.md) e
  [`deploy`](deploy.md): ela oferece ligar, uma por vez.
- [`registrar-aprendizado`](registrar-aprendizado.md): o que foi barrado ou pulado vai para o diário.

## Para saber mais

- [`SKILL.md`](../../skills/forja/SKILL.md): o roteiro completo que a IA segue.
- [`mapa.md`](../../skills/forja/references/mapa.md): como mapear um projeto que já existe.
