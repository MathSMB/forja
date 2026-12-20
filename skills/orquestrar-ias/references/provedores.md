# Provedores: modelos, CLIs e limites

Conferido nas páginas oficiais em 19/12/2026. Preços por token, com cache e prompt longo: `config/precos.json` (conferido em 20/12/2026). Nomes de modelo mudam a cada poucos meses: o que manda é o que
`ORQ detectar`, `claude /model`, `codex /model` e `agy models` mostram na sua conta. Para
atualizar, edite `config/modelos.json`; o script lê dele.

## Anthropic (Claude)

| Nível | Modelo | Id | Preço por milhão (entrada/saída) | Para quê |
|---|---|---|---|---|
| máximo | Claude Fable 5.2 | `claude-fable-5-2` | US$ 8 / 40 | raciocínio pesado, trabalho agêntico muito longo |
| forte | Claude Opus 5.5 | `claude-opus-5-5` | US$ 4 / 20 | padrão recomendado; código e trabalho agêntico longo |
| equilibrado | Claude Sonnet 5.5 | `claude-sonnet-5-5` | US$ 2 / 10 | velocidade com inteligência |
| rápido | Claude Haiku 5.5 | `claude-haiku-5-5` | a partir de US$ 0,10 / 0,50 | classificação, extração, roteamento, volume |

Todos com 1M de tokens de contexto, 128K de saída, leem imagem; não leem vídeo nem áudio.

- **CLI**: `claude` (Claude Code). Modo sem tela: `claude -p "<prompt>" --model <id> --output-format text|json`.
  Para deixar editar arquivos: `--permission-mode acceptEdits`.
- **Contexto do repo**: `CLAUDE.md`. **Skills**: `~/.claude/skills/<nome>/` ou `.claude/skills/<nome>/`, chamadas por `/<nome>`.
- **API**: `ANTHROPIC_API_KEY`, `POST https://api.anthropic.com/v1/messages`.
- **Limite**: assinatura tem janela de 5 h e teto semanal. A mensagem costuma dizer "usage limit reached"
  e "resets at <hora>". Na API, HTTP 429 (rate limit) ou 529 (overloaded).
- **Dentro do agy**: o Antigravity também oferece Sonnet 5.5 e Opus 5.5 (`claude-opus-5-5-high`),
  com cota separada da Gemini. Útil quando o seu Claude Code acabou mas o plano Google tem cota.

Fonte: [visão geral dos modelos](https://platform.claude.com/docs/en/about-claude/models.md).

## OpenAI (GPT / Codex)

| Nível | Modelo | Id | Preço por milhão (entrada/saída) | Como a OpenAI descreve |
|---|---|---|---|---|
| máximo / forte | GPT-6.3 Astra | `gpt-6.3-astra` | US$ 8 / 40 | carro-chefe "para os projetos mais difíceis"; código, frontend e design; entende áudio e vídeo |
| forte / equilibrado | GPT-6.2 Sol | `gpt-6.2-sol` | US$ 2 / 10 | o modelo "do dia a dia, de código a agentes em escala" |
| equilibrado (computador) | GPT-6.1 Terra | `gpt-6.1-terra` | US$ 1 / 5 | "rápido e eficiente para raciocínio visual, uso preciso do computador e escrita natural" |
| rápido | GPT-6 Luna | `gpt-6-luna` | US$ 0,10 / 0,50 | "o mais eficiente, para tarefas focadas e de alto volume" |

Os quatro ids estão na página oficial de preços da API da OpenAI (conferido em 20/12/2026). Todos com
1,05M de contexto e 128K de saída na API. Esforço de raciocínio: `low` a `max` (Terra e Luna também
aceitam `none`). Não há mais variantes mini, nano ou codex.

No Codex, os ids são os mesmos e o contexto padrão é menor: Astra 272K, Sol 500K. O Codex também
aceita os anteriores `gpt-6.2-astra`, `gpt-6-astra` e `gpt-6.1-sol`. O Sol substituiu o GPT-5.5
nos planos Plus, Pro, Business, Enterprise e Edu; o Luna é o modelo do Free e do Go. O esforço se
troca em `/model` > "More reasoning…". `gpt-5.4`, `gpt-5.4-mini` e `gpt-5.3-codex-spark` foram
aposentados; `gpt-5.2` e `gpt-5.3-codex` estão descontinuados.

- **CLI**: `codex` (npm `@openai/codex`). Sem tela: `codex exec -m <id> --sandbox read-only|workspace-write -o <arquivo> "<prompt>"`.
  `--json` dá eventos em JSON Lines. `--full-auto` foi removido; use `--sandbox workspace-write`.
  Retomar: `codex exec resume --last "<continuação>"`.
- **Contexto do repo**: `AGENTS.md`. **Skills**: `~/.agents/skills/<nome>/` ou `.agents/skills/<nome>/`,
  chamadas por `$<nome>` ou `/skills`.
- **API**: `OPENAI_API_KEY` (ou `CODEX_API_KEY` só para o `codex exec`), `POST https://api.openai.com/v1/responses`.
- **Limite**: Plus e Business contam mensagens por 5 h (Astra 18 a 150; Luna 350 a 3.000). Pro tem
  franquia semanal. Free e Go só usam o Luna. `/status` mostra quanto resta. Modo Fast gasta 2x.

Fontes oficiais: [modelos da API OpenAI](https://developers.openai.com/api/docs/models),
[modelos no Codex](https://learn.chatgpt.com/docs/models),
[Codex: modo sem tela](https://learn.chatgpt.com/docs/non-interactive-mode.md),
[skills no Codex](https://learn.chatgpt.com/docs/build-skills.md).
Limites por plano: [tracker de terceiros](https://aicatchup.com/tracker/codex) (a OpenAI só dá estimativas).

## Google (Gemini)

O Google usa **dois conjuntos de nomes**, e o script escolhe sozinho conforme o modo:

**No Antigravity CLI (`agy`)**, que é o que contas Free, Pro e Ultra usam. O esforço vai no fim do
slug (`-low`, `-medium`, `-high`, `-xhigh`) ou em `--effort`:

| Modelo | Slug | Planos | Papel segundo o Google |
|---|---|---|---|
| Gemini Neon | `gemini-4-neon-<esforço>` | Pro, Ultra, Enterprise | modelo de raciocínio de topo; padrão das conversas novas; 512K de contexto |
| Gemini Carbon | `gemini-4-carbon…` | Pro, Ultra, Enterprise | raciocínio de topo, opção de planejador |
| Gemini Helium | `gemini-helium-<esforço>` | todos | execução rápida e eficiente; padrão do Free e Plus; 512K |
| Gemini Hydrogen | `gemini-4-hydrogen-<esforço>` | todos | executor padrão do Orchestrator |
| Orchestrator | `gemini-pro-orchestrator` | Pro, Ultra, Enterprise | planejador (Neon) + executor (Hydrogen) na mesma conversa |
| Claude Opus 5.5 / Sonnet 5.5 | `claude-opus-5-5-…` / `claude-sonnet-5-5-…` | Opus só em Pro pago e Ultra | planejador / executor, cota separada |
| Argon, 3.1 Pro, 3.6–3.8 Flash | | só Enterprise no agy | |

Só `gemini-4-neon-xhigh`, `gemini-helium-xhigh` e `gemini-pro-orchestrator` aparecem escritos por
extenso na página oficial; os demais slugs seguem o mesmo padrão. Por isso o `detectar` cruza a lista
do `config/modelos.json` com o que `agy models` devolve na sua conta e só usa o que existe lá.

**Na API Gemini** (chave `GEMINI_API_KEY` ou o Gemini CLI antigo):

| Nível | Modelo | Id |
|---|---|---|
| máximo / forte | Gemini 4 Argon | `gemini-4-argon` (raciocínio de topo, 1M de contexto) |
| equilibrado | Gemini 3.8 Flash | `gemini-3.8-flash` (o Flash mais inteligente, para agentes e código longo) |
| rápido | Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` (estável; volume e subagentes) |

Outros na API: `gemini-3.6-flash` (geração anterior), `gemini-3.1-pro-preview`, imagem
`gemini-nano-banana-2.1`, vídeo `gemini-omni-1.1-flash`, transcrição `gemini-3.5-transcribe`,
voz `gemini-3.8-flash-tts`.

- **CLI**: desde 18/06/2026, contas Free, Google AI Pro e Ultra usam o **Antigravity CLI** (`agy`); o
  Gemini CLI (`gemini`) só atende licenças Gemini Code Assist Standard/Enterprise e chave de API paga.
  - Instalar no Windows: `irm https://antigravity.google/cli/install.ps1 | iex`. Login: `agy login`.
  - Sem tela: `agy -p "<prompt>" --model <slug> --output-format json` (campo `response`).
  - Modelos da conta: `agy models`. Uso: `agy usage`.
  - Gemini CLI antigo: `gemini -p "<prompt>" -m <modelo> --output-format json --approval-mode auto_edit`.
- **Contexto do repo**: `GEMINI.md` e `AGENTS.md`. **Skills**: `~/.agents/skills/<nome>/`,
  `~/.gemini/config/skills/<nome>/` ou `.agents/skills/<nome>/`, chamadas por `/<nome>`.
- **API**: `GEMINI_API_KEY`, `POST https://generativelanguage.googleapis.com/v1beta/models/<id>:generateContent`.
- **Limite**: Pro e Ultra renovam a cada 5 h até um teto semanal; Free renova por semana. Gemini e
  Claude dentro do agy têm cotas separadas. Quando acaba, o `agy -p` sai com **código 3** e a mensagem
  "Individual quota reached. Please upgrade your subscription...". Com "AI Credit Overages = Always",
  ele cobra em vez de parar: deixe em "Never" se não quiser gasto extra.

Fontes oficiais: [modelos no Antigravity](https://antigravity.google/docs/models.md),
[modelos da API Gemini](https://aistudio.google.com/docs/models),
[changelog da API Gemini](https://ai.google.dev/gemini-api/docs/changelog),
[Antigravity CLI](https://replicas.dev/resources/antigravity-cli),
[guia do agy](https://continuumcode.ai/guides/antigravity-cli/),
[skills no Antigravity](https://antigravity.google/docs/skills.md),
[cola do Gemini CLI](https://devhints.io/gemini-cli).

## Como o script decide que foi limite

Para cada provedor, `config/modelos.json` tem `sinais_de_limite` (trechos de texto) e, no Google,
`codigo_de_saida_limite: 3`. Se a chamada falha e a saída contém um desses sinais, é limite: o
provedor fica esgotado pelo tempo que a mensagem disser ("try again in 3 hours", "resets in 40 min")
ou por `espera_padrao_horas` (5). Qualquer outra falha é só erro: entra em `tentativas`, passa para o
próximo da fila, mas o provedor continua liberado.
