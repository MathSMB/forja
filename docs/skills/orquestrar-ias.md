# orquestrar-ias

> Divide uma tarefa entre Claude, GPT/Codex e Gemini por papel, faz outra IA revisar o que uma escreveu, troca de IA quando o limite acaba e registra quanto cada uma custou.

| | |
| --- | --- |
| Bloco | 6 · Orquestração entre IAs |
| Como chamar | `/orquestrar-ias <pedido>` (Claude Code e Antigravity), `$orquestrar-ias <pedido>` (Codex), "divide isso entre as IAs", "pede uma segunda opinião", "meu limite acabou" |
| Onde roda | Na conversa da IA que você abriu (ela vira a orquestradora); as outras são chamadas pelas CLIs `claude`, `codex` e `agy` |
| Usa IA no CI? | Não |
| Arquivos | [`skills/orquestrar-ias/`](../../skills/orquestrar-ias/) |

## Para que serve

Cada IA é melhor numa coisa, e cada assinatura tem seu limite. A skill faz o que um time faria:
alguém forte coordena, cada parte vai para quem é melhor naquilo (inclusive modelos menores para o
que é simples), **quem escreve não revisa**, e quando o limite de uma acaba, a próxima continua.
Sem plugin e sem prender você a uma empresa: a mesma skill funciona nas três.

## Quando usar

- A tarefa tem partes de natureza diferente (código, tela, documento enorme, pesquisa).
- Você quer segunda opinião de outra IA.
- O seu limite está acabando.

**Quando não usar:** tarefa pequena que cabe numa resposta. A própria skill manda fazer direto.

## Como funciona

```text
Você ──► orquestradora (quem estiver aberta)
           1. detectar: quem está instalado, logado e com limite
           2. quebrar em papéis e mostrar o plano
           3. um briefing.md por parte em .orquestra/tarefas/ (a outra IA não vê a conversa)
           4. orquestra.mjs chamar <papel> → escolhe pela ordem do papel, pula quem está sem limite
                 limite estourou? marca esgotado e chama a próxima
           5. confere cada resultado, manda revisar por OUTRA IA, junta
           6. custo da tarefa no corpo do PR (orquestra.mjs custo --publicar)
```

| Papel | 1ª opção | Nível |
| --- | --- | --- |
| `planejar`, `codigo` | Claude | forte |
| `codigo_mecanico` | Claude (modelo menor) | equilibrado |
| `frontend` | GPT | forte |
| `revisao` | GPT, depois Gemini; **nunca o autor** | forte |
| `documento_longo` | Gemini | forte |
| `multimidia`, `pesquisa_web`, `volume` | Gemini | equilibrado / rápido |
| `computador` (planilha, navegador, apps) | GPT | equilibrado |
| `decisao_dificil` (o forte errou duas vezes) | Claude (o maior) | máximo |

A fila completa e os modelos ficam em `config/modelos.json`. A revisão termina com
`Achados: alto=N medio=N baixo=N`, que vai para o placar de qualidade por IA do painel.

**Se o limite da orquestradora acabar,** ela grava `.orquestra/RETOMAR.md`, e você abre outra IA no
mesmo repo, chama a skill e ela continua dali.

## Exemplo

```text
Você: /orquestrar-ias cria a tela de relatórios com filtro por data e os testes
IA:   Claude e Codex liberados; Gemini sem limite até 22h.
      Plano: 1) API do filtro (codigo → eu)  2) tela (frontend → Codex)
             3) testes que faltam (codigo_mecanico → eu, modelo menor)  4) revisão de 1 e 2 (revisao → Codex / eu)
      (...)
      Pronto. API: Claude Opus · tela: GPT-6.3 Astra · revisão da tela: Claude.
      Custo: US$ 1,84 (bloco publicado no PR #44).
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.orquestra/tarefas/<id>/` | Briefing, resultado e log de cada parte (fora do git, por padrão) |
| `.orquestra/custos.jsonl` | Tokens e US$ de cada chamada, com branch e tarefa |
| `.orquestra/RETOMAR.md` | Quando o limite da orquestradora acaba |
| Bloco `<!-- forja-custo-ia ... -->` no corpo do PR | O que o painel da observabilidade soma |

Fora do projeto, `~/.orquestra/estado.json` guarda quem está sem limite e até quando.

## O que precisa de você

Ter Node 18+ e estar logado nas CLIs que quiser usar: `claude`, `codex` (`codex login`) e `agy`
(`agy login`). Sem CLI, uma chave de API serve, mas aí a IA só responde texto.

## Conversa com outras skills

- [`observabilidade`](observabilidade.md): soma o custo e os achados na aba IA.
- [`setup-quality-gate`](setup-quality-gate.md): se o repo tem o gate, ele roda antes de dizer que terminou.
- [`alerta-de-uso`](alerta-de-uso.md): a mesma ideia de não perder a tarefa quando o limite acaba.

## Para saber mais

- [`SKILL.md`](../../skills/orquestrar-ias/SKILL.md): o roteiro da orquestradora.
- [`README.md` da skill](../../skills/orquestrar-ias/README.md): instalação, comandos do script, custos e limites desta versão.
- `references/provedores.md` (modelos, CLIs, limites) e `references/protocolo.md` (briefing e resultado).
