# orquestrar-ias

Uma skill para dividir trabalho entre **Claude (Anthropic)**, **GPT/Codex (OpenAI)** e
**Gemini (Google)**, sem plugin e sem prender você a nenhuma das três.

## A ideia

Funciona como eu já trabalho por dentro: um modelo forte **coordena** (quebra a tarefa, decide quem
faz cada parte, confere e junta), e o trabalho vai para quem é melhor naquilo, inclusive modelos
menores e mais baratos para o que é simples. A diferença é que aqui os executores podem ser de
empresas diferentes.

```
Você ────► Orquestrador (quem estiver aberto: Claude Code, Codex ou agy)
               │  1. detectar: quem está liberado e com limite?
               │  2. quebrar em papéis (codigo, revisao, documento_longo, volume...)
               │  3. briefing.md por parte, na pasta .orquestra/
               ▼
          orquestra.mjs chamar <papel>
               │  escolhe o provedor pela ordem do papel, pula quem está sem limite
               ├──► claude -p      (Anthropic)
               ├──► codex exec     (OpenAI)
               └──► agy -p         (Google)
               │  limite estourou? marca esgotado e chama o próximo
               ▼
          resultado-<papel>.md  ──► orquestrador confere, manda revisar por OUTRA IA, junta
```

## Quem faz o quê (padrão)

| Tipo de trabalho | 1ª opção | 2ª | 3ª |
|---|---|---|---|
| Planejar, arquitetura, RFC | Claude Opus 5.5 | GPT-6.3 Astra | Gemini Neon |
| Código (feature, bug, refactor) | Claude Opus 5.5 | GPT-6.3 Astra | Gemini Neon |
| Código mecânico, testes que faltam | Claude Sonnet 5.5 | GPT-6.2 Sol | Gemini Neon médio |
| Frontend e visual | GPT-6.3 Astra | Claude Opus 5.5 | Gemini Neon |
| Revisão | GPT-6.3 Astra | Gemini Neon | Claude, **nunca quem escreveu** |
| Documento enorme, repo inteiro | Gemini Neon | Claude Opus 5.5 | GPT-6.3 Astra |
| Vídeo, áudio, imagem | Gemini | GPT-6.3 Astra | Claude (só imagem) |
| Pesquisa na web | Gemini | GPT | Claude |
| Volume (classificar, extrair, resumir muito) | Gemini Helium | Claude Haiku 5.5 | GPT-6 Luna |
| Planilha, navegador, apps | GPT-6.1 Terra | Claude Sonnet 5.5 | Gemini Neon médio |
| Problema muito difícil | Claude Fable 5.2 | GPT-6.3 Astra | Gemini Neon xhigh |

Os motivos de cada linha estão em `config/modelos.json` (campo `por_que`) e os detalhes de cada
modelo em `references/provedores.md`. Os nomes do Gemini acima são os do Antigravity CLI; com chave de API o script usa os da API (Argon, 3.8 Flash, 3.5 Flash-Lite). Se o seu plano Google for Free ou Plus, o Neon não aparece e o script cai para o Helium. Para mudar a ordem, edite o JSON.

## Limite acabou

- **Limite de um executor**: o script percebe a mensagem de limite (ou o código 3 do `agy`), marca
  o provedor como esgotado até a hora que a mensagem disser (ou 5 h) e chama o próximo da fila.
- **Limite do orquestrador** (por exemplo, o seu Claude Code acabou): ele grava `.orquestra/RETOMAR.md`.
  Você abre o Codex ou o agy no mesmo repo, chama a skill, e ele continua dali como novo
  orquestrador. A mesma skill está instalada nos três.

## Instalar

Precisa de Node 18+. A partir da raiz deste repo:

```bash
node .claude/skills/orquestrar-ias/scripts/instalar.mjs
```

Isso copia a skill para `~/.claude/skills/` (Claude Code) e `~/.agents/skills/` (Codex e Antigravity
leem dessa pasta). Depois:

```bash
node ~/.agents/skills/orquestrar-ias/scripts/orquestra.mjs detectar
```

Para cada IA que você quiser usar como executora, deixe a CLI instalada e logada:
- Claude Code: `claude` (já tem).
- Codex: `npm i -g @openai/codex` e `codex login`.
- Gemini: Antigravity CLI (`irm https://antigravity.google/cli/install.ps1 | iex` no PowerShell) e `agy login`.
  O Gemini CLI antigo não atende mais contas Free/Pro/Ultra desde 18/06/2026.

Sem CLI, uma chave de API também serve (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`), mas
aí a IA só responde texto: não lê nem edita o repo.

## Chamar

- Claude Code: `/orquestrar-ias <pedido>`
- Codex: `$orquestrar-ias <pedido>`
- Antigravity: `/orquestrar-ias <pedido>`

Ou fale "divide isso entre as IAs", "pede uma segunda opinião pro Gemini", "meu limite acabou".

## Comandos do script

```bash
ORQ=~/.agents/skills/orquestrar-ias/scripts/orquestra.mjs
node $ORQ detectar                     # quem está liberado, com quais modelos
node $ORQ papeis                       # lista de papéis e ordem
node $ORQ rotear revisao --eu anthropic --autor anthropic   # fila real para um papel
node $ORQ chamar codigo --briefing .orquestra/tarefas/x/briefing.md --eu anthropic --escrever
node $ORQ esgotado google --horas 3    # marcar à mão que acabou
node $ORQ liberar google
node $ORQ status
node $ORQ custo                       # quanto a IA gastou na branch atual (--todas, --desde, --json)
node $ORQ custo --publicar            # põe o bloco "Custo de IA" no corpo do PR da branch (precisa do gh)
node $ORQ registrar --provedor anthropic --modelo claude-opus-5-5 --usd 0.80   # o que o orquestrador gastou
```

## Custo de cada IA

Toda chamada grava em `.orquestra/custos.jsonl` os tokens (entrada, cache, saída) e o custo em US$,
com a branch e a tarefa. O `claude` informa o próprio custo; para o Codex, o Gemini e as APIs, o script
usa `config/precos.json`, conferido nas páginas oficiais de preço de cada provedor (data e links no
arquivo). Quando um preço mudar, edite o JSON: ele aceita preço com data de início (`desde`) e preço
de prompt longo (`acima_de`).

Na CLI com assinatura você não paga por token: o valor é o equivalente se fosse pela API, útil para
comparar IAs e tarefas. `ORQ custo --publicar` leva o resumo para o PR, e a aba IA do painel da
observabilidade mostra o gasto por semana, por IA, por PR e o custo por PR aceito.

## Limites desta versão

- Os nomes de modelo foram conferidos nas páginas oficiais da Anthropic, OpenAI e Google em 19/12/2026;
  os quatro ids da OpenAI foram confirmados na página oficial de preços em 20/12/2026. Mudam a cada
  poucos meses; quando `detectar` não achar um modelo, atualize `config/modelos.json`.
- O `gemini-4-argon` não aparece na página de preços do Gemini Developer API (é de conta Google
  Cloud), então o custo dele fica de fora do total e o bloco do PR avisa.
- O formato de uso de cada CLI (`claude` JSON, `codex exec --json`, `agy` JSON) veio da documentação
  oficial e foi testado com CLIs simuladas; confira na primeira rodada real.
- O teste foi feito com CLIs simuladas (limite, troca, revisão por outro provedor, todos esgotados).
  A primeira rodada real com as três CLIs no seu PC ainda precisa ser feita.
- Login do Claude Code não é checado (não há comando para isso); se a CLI existir, conta como liberada
  até a primeira chamada dizer o contrário.
