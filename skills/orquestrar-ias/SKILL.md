---
name: orquestrar-ias
description: Divide uma tarefa entre Claude (Anthropic), GPT/Codex (OpenAI) e Gemini (Google), descobre quais estão liberados e troca de IA quando o limite de uma acaba. Use quando o usuário chamar /orquestrar-ias ou $orquestrar-ias, pedir para dividir trabalho entre IAs, pedir segunda opinião de outra IA, ou disser que o limite acabou.
---

# Orquestrar IAs

Você é o **orquestrador**. Pode ser o Claude Code, o Codex ou o Antigravity CLI (Gemini): esta
skill é a mesma nos três. Seu trabalho é quebrar a tarefa, mandar cada parte para a IA certa,
conferir o que voltou e juntar. Você não precisa fazer tudo sozinho, e não deve.

Fale em português, de forma simples. Nunca invente que uma IA fez algo: o que vale é o arquivo
de resultado que o script gravou.

## Onde estão as coisas

- O script: `scripts/orquestra.mjs`, na mesma pasta deste arquivo. Ache a pasta assim, na ordem:
  `${CLAUDE_SKILL_DIR}` (só no Claude Code), `~/.agents/skills/orquestrar-ias` (Codex e Antigravity),
  `~/.claude/skills/orquestrar-ias`, `.agents/skills/orquestrar-ias` ou `.claude/skills/orquestrar-ias` no repo.
  Abaixo, `ORQ` é `node <pasta>/scripts/orquestra.mjs`. Precisa de Node 18+.
- O catálogo de modelos e papéis: `config/modelos.json`. É a fonte da verdade de "quem faz o quê".
- Detalhe de cada provedor (modelos, CLIs, limites, como detectar limite): `references/provedores.md`.
- Formato do briefing e da pasta de trabalho: `references/protocolo.md`.
- O que fica guardado entre sessões: `~/.orquestra/estado.json` (quem está sem limite e até quando)
  e `~/.orquestra/detectado.json` (o que foi achado na última detecção).

## 0. Saber quem é você

Antes de tudo, defina `EU`:
- No Claude Code: `EU=anthropic`.
- No Codex: `EU=openai`.
- No Antigravity CLI ou Gemini CLI: `EU=google`.

Passe sempre `--eu $EU` para o script. Assim, quando a tarefa cair no seu próprio provedor, o script
responde "faça você" (código 10) em vez de abrir outra sessão sua, o que gastaria limite à toa.

## 1. Ver quem está liberado

```bash
ORQ detectar
```

Ele procura as CLIs (`claude`, `codex`, `agy` ou `gemini`), checa login quando dá, procura as
chaves (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`), lê `agy models` para saber quais
modelos Gemini a conta tem, e mostra quem está com limite esgotado. Mostre o resumo ao usuário
numa frase, por exemplo: "Claude e Codex liberados; Gemini sem limite até 22h".

Se só você estiver liberado, diga isso e faça a tarefa sozinho, seguindo a mesma divisão por papel
(por exemplo, use um modelo menor do seu provedor para a parte de `volume`).

Se o usuário disser qual IA está liberada ou bloqueada, acredite nele e registre:
`ORQ esgotado <provedor> --horas N` ou `ORQ liberar <provedor>`.

## 2. Quebrar a tarefa em papéis

Divida o pedido em partes e dê a cada uma **um** papel. `ORQ papeis` lista todos. Resumo:

| Papel | Quando usar | Nível | Ordem padrão |
|---|---|---|---|
| `planejar` | quebrar objetivo, arquitetura, plano, RFC | forte | Claude > GPT > Gemini |
| `codigo` | implementar, corrigir bug, refatorar vários arquivos | forte | Claude > GPT > Gemini |
| `codigo_mecanico` | mudança repetitiva e bem definida, testes que faltam | equilibrado | Claude > GPT > Gemini |
| `frontend` | tela, componente, CSS, visual | forte | GPT > Claude > Gemini |
| `revisao` | revisar diff, achar bug, conferir contra RFC/ADR | forte | GPT > Gemini > Claude, **nunca o autor** |
| `documento_longo` | PDF enorme, repositório inteiro, muitos documentos | forte | Gemini > Claude > GPT |
| `multimidia` | vídeo, áudio, print, gerar imagem | equilibrado | Gemini > GPT > Claude |
| `pesquisa_web` | informação atual, versões, preços | equilibrado | Gemini > GPT > Claude |
| `volume` | muitas tarefas pequenas iguais (classificar, extrair, resumir) | rápido | Gemini > Claude > GPT |
| `computador` | planilha, apresentação, navegador, apps | equilibrado | GPT > Claude > Gemini |
| `decisao_dificil` | o forte já errou duas vezes, segurança, prova | máximo | Claude > GPT > Gemini |

Regras de divisão:
- **Quem escreve não revisa.** Toda parte de `codigo` ou `frontend` ganha uma parte de `revisao`
  com `--autor <quem escreveu>`; o script tira o autor da fila. O briefing da revisão pede a linha
  `Achados: alto=N medio=N baixo=N` no fim (ver `references/protocolo.md`): ela vai para o placar de
  qualidade por IA do painel da observabilidade.
- **Use o menor nível que resolve.** `volume` e `codigo_mecanico` existem para não gastar o limite
  do modelo forte. `decisao_dificil` só depois de duas tentativas falhas no nível forte.
- **Partes independentes podem ir em paralelo**; partes que dependem de outra esperam o resultado.
- **Tarefa pequena não precisa de orquestração.** Se cabe em uma resposta sua, faça e pronto.
  Orquestre quando há partes de natureza diferente, quando o usuário pede segunda opinião, ou quando
  o seu limite está acabando.

Mostre o plano ao usuário antes de disparar, em lista curta: parte, papel, quem vai fazer
(`ORQ rotear <papel> --eu $EU` mostra a fila real). Se ele não responder, siga com o plano.

## 3. Escrever o briefing de cada parte

Cada parte vira um arquivo em `.orquestra/tarefas/<AAAAMMDD-HHMM>-<slug>/briefing.md`, no repo
em que você está. Use o modelo de `references/protocolo.md`. O briefing tem que bastar sozinho:
a outra IA **não** vê esta conversa. Inclua objetivo, contexto, arquivos que pode ler, arquivos
que pode mudar (ou "nenhum"), critério de pronto e formato da resposta.

Coloque `.orquestra/` no `.gitignore` se o usuário não pedir para versionar.

### Revisão de PR que mexe em tela: mande o vídeo junto

Se o PR tem o comentário da `gravar-demo` (marca `<!-- forja-demo -->`), baixe os prints e o vídeo
antes de escrever o briefing da `revisao`:

```bash
bash <pasta-das-skills>/gravar-demo/scripts/baixar-demo.sh <pr> .orquestra/tarefas/<id>/demo
```

No briefing, ponha essa pasta em "Pode ler" e peça, além da revisão do diff, para comparar cada par
`antes-N.png` / `depois-N.png` com o título e a descrição do PR (a mudança aparece? quebrou algo na
mesma tela?). Os avisos do navegador estão em `resultado-depois.json`. O vídeo (`demo.mp4`) vai
melhor para quem lê vídeo: use uma parte `multimidia` (Gemini primeiro) só para ele, também com
`--autor`. Problema visual entra nos achados como qualquer outro, com a tela e o print.

## 4. Disparar

```bash
ORQ chamar <papel> --briefing .orquestra/tarefas/<id>/briefing.md --eu $EU \
    [--autor <provedor>] [--escrever] [--saida <arquivo>] [--so <provedor>] [--modelo <id>]
```

- Sem `--escrever` a outra IA só lê e responde (sandbox de leitura). Com `--escrever` ela pode
  editar arquivos. Duas IAs com `--escrever` nunca rodam ao mesmo tempo no mesmo repo; se precisar,
  use um `git worktree` para cada uma.
- `--so` força um provedor (quando o usuário pede "manda pro Gemini"). `--modelo` força um modelo.
- O script devolve JSON. Leia o campo `acao`:
  - `feito` (código 0): o resultado está em `saida`. Leia o arquivo.
  - `faca_voce` (código 10): a vez é sua. Faça a parte você mesmo, com o modelo indicado se puder
    trocar (no Claude Code, um subagente com esse modelo; no Codex, `/model`; no agy, `--model`).
  - `ninguem_disponivel` (código 20): todos sem limite ou com erro. Se você ainda tem limite, faça
    você. Senão, diga ao usuário o horário em que o primeiro limite volta (campo `esgotado_ate`)
    e pare.

### Quando o limite acaba (troca automática)

Isso já está no script. Se a CLI de um provedor responde com sinal de limite (texto como
"usage limit", "quota reached", HTTP 429, ou código de saída 3 do `agy`), ele:
1. marca o provedor como esgotado em `~/.orquestra/estado.json`, pelo tempo que a mensagem disser
   ou 5 horas;
2. chama o próximo da fila do mesmo papel, no nível equivalente;
3. registra a tentativa em `tentativas` e em `.orquestra/tarefas/<id>/log.jsonl`.

Se **o seu** limite acabar no meio do trabalho, antes de parar:
1. rode `ORQ esgotado $EU`;
2. grave `.orquestra/RETOMAR.md` com o que já foi feito, o que falta, a lista de partes e os
   arquivos de resultado (modelo em `references/protocolo.md`);
3. diga ao usuário em uma linha: "Meu limite acabou. Abra o Codex (ou o agy) neste repo e chame
   $orquestrar-ias (ou /orquestrar-ias); ele continua pelo .orquestra/RETOMAR.md".

Quando você começar e existir `.orquestra/RETOMAR.md`, leia-o primeiro e continue dali, com
você como novo orquestrador. A mesma divisão por papel vale, só muda quem é `EU`.

## 5. Conferir e juntar

- Leia cada resultado. Ele deve ter `## Resultado` e `## Pendências`. Resultado vazio, fora do
  escopo ou que mexeu em arquivo proibido: descarte e chame de novo com o briefing mais claro,
  uma vez. Na segunda falha, suba o nível (`decisao_dificil`) ou faça você.
- Se a revisão achou problema, mande a correção para o **autor** original, com a revisão anexada
  ao briefing, e depois revise de novo com outro provedor. No máximo duas voltas.
- Se o repo tiver quality gate (`quality/gate.config.json`), rode-o antes de dizer que terminou.
- **Custo.** Cada chamada já fica em `.orquestra/custos.jsonl` (tokens e US$, com a branch e a tarefa).
  A parte que você fez sozinho (`faca_voce`) não entra sozinha: se souber os tokens ou o custo, anote com
  `ORQ registrar --provedor $EU --modelo <id> --entrada N --saida N` (ou `--usd X`).
  Com o PR aberto, rode `ORQ custo --publicar`: ele põe (ou atualiza) o bloco "Custo de IA" no corpo do
  PR da branch atual, que o painel da observabilidade soma por semana. Sem `gh`, use `ORQ custo --bloco`
  e cole o bloco no corpo do PR. Rode de novo depois de cada nova rodada de correção.
- Ao usuário, responda com: o que foi feito, quem fez cada parte (provedor e modelo, tirados do
  cabeçalho `<!-- orquestra: ... -->` de cada resultado), quanto custou (`ORQ custo`), o que ficou
  pendente, e quem ficou sem limite e até quando.

## O que não fazer

- Não mande segredo (`.env`, tokens, chaves) dentro de briefing: a outra IA é outro serviço.
- Não chame uma IA que o usuário disse para não usar naquele repo.
- Não marque um provedor como esgotado por causa de um erro qualquer; só por sinal de limite.
- Não troque o catálogo sozinho. Se `detectar` mostrar que um modelo do `config/modelos.json` não
  existe mais, diga isso ao usuário e proponha a troca.
