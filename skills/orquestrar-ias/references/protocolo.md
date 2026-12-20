# Protocolo de trabalho entre as IAs

A regra de ouro: **nenhuma IA depende da memória da outra.** Tudo o que uma precisa saber está num
arquivo, e tudo o que ela produz volta num arquivo. Por isso qualquer uma das três pode assumir a
orquestração no meio do caminho.

## Pasta de trabalho

```
.orquestra/
├── RETOMAR.md                       # só existe se o orquestrador parou no meio (limite, erro)
└── tarefas/
    └── 20261218-1945-login-oauth/   # uma pasta por parte
        ├── briefing.md              # o pedido, escrito pelo orquestrador
        ├── resultado-codigo.md      # o que a IA devolveu (cabeçalho diz quem fez)
        ├── resultado-revisao.md
        └── log.jsonl                # uma linha por chamada: quem, modelo, tempo, limite
```

Fora do repo, em `~/.orquestra/`:
- `estado.json`: provedores sem limite e até quando. Vale para todos os repos.
- `detectado.json`: o que a última detecção achou (CLIs, login, modelos). Refeito a cada 12 h.
- `ORQUESTRA_HOME` muda essa pasta; `ORQUESTRA_CATALOGO` aponta para outro `modelos.json`.

## Modelo de briefing

```markdown
# Briefing: <título curto>

- Papel: <codigo | revisao | ...>
- Pedido por: <EU> (orquestrador), para o usuário
- Repo: <caminho absoluto do repo>

## Objetivo
<uma ou duas frases do que tem que existir no final>

## Contexto
<o que a outra IA precisa saber e não sabe: decisão já tomada, RFC/ADR que vale,
 stack, convenções do repo. Cole trechos curtos; aponte caminhos para o resto.>

## Pode ler
- <caminhos ou "o repo todo">

## Pode mudar
- <caminhos, ou "nenhum: só responda">

## Pronto quando
- <critério verificável: "os testes de src/auth passam", "lista com no máximo 10 achados">

## Formato da resposta
Termine com:
## Resultado
<o que fez ou achou>
## Pendências
<o que ficou de fora, ou "nenhuma">
```

Para `revisao`, inclua no contexto o diff (`git diff <base>...HEAD`) ou o caminho dele, o
RFC/ADR que vale, e peça os achados em ordem de gravidade, cada um com arquivo e linha.
Peça também que o `## Resultado` termine com uma linha de contagem, mesmo sem achados:

```
Achados: alto=1 medio=2 baixo=0
```

O `chamar` grava essa contagem (e o `--autor`) em `.orquestra/custos.jsonl`, o `custo --publicar` leva
para o bloco do PR, e o painel da observabilidade usa no placar de qualidade por IA. Alto é o que
quebra, perde dado ou abre falha de segurança; médio é bug provável ou desvio do RFC/ADR; baixo é o resto.

Para `volume`, um briefing pode ter a lista inteira de itens e pedir uma linha de saída por item
(por exemplo, JSON Lines), para o orquestrador juntar sem ler texto solto.

## Modelo de RETOMAR.md

```markdown
# Retomar orquestração

- Parou em: <data e hora>, por: <limite do anthropic | erro | pedido do usuário>
- Orquestrador anterior: <anthropic | openai | google>
- Pedido original do usuário: "<texto>"

## Partes
| Pasta | Papel | Status | Quem fez |
|---|---|---|---|
| tarefas/20261218-1945-login-oauth | codigo | feito | openai/gpt-6.3-astra |
| tarefas/20261218-1950-revisao | revisao | falta | - |

## Próximo passo
<o que o próximo orquestrador deve fazer primeiro>
```

Quem retomar: leia este arquivo, rode `ORQ detectar`, continue da tabela e apague o
`RETOMAR.md` quando tudo estiver feito.

## Cabeçalho de cada resultado

O script grava na primeira linha de cada resultado:

```
<!-- orquestra: papel=codigo provedor=openai modelo=gpt-6.3-astra modo=cli segundos=412 usd=0.2053 tokens=35345 em=2026-12-18T19:52:10Z -->
```

É daí que o orquestrador tira "quem fez o quê" para o relatório final. `usd` e `tokens` só aparecem
quando a CLI informa o uso.

## Registro de custo

`.orquestra/custos.jsonl`, uma linha por chamada (inclusive as que falharam, porque o token foi gasto):

```json
{"em":"2026-12-20T00:52:54Z","branch":"feat/login","tarefa":"20261220-0950-login","papel":"revisao","provedor":"openai","modelo":"gpt-6.3-astra","modo":"cli","uso":{"entrada":22241,"cache_leitura":12544,"cache_escrita":0,"saida":560},"usd":0.2053,"fonte_usd":"tabela","segundos":412,"ok":true,"achados":{"alto":0,"medio":2,"baixo":1},"autor":"anthropic"}
```

`achados` e `autor` só aparecem na revisão (`autor` vem de `--autor`).

`entrada` é a entrada sem cache. `fonte_usd`: `cli` (o `claude` calculou), `tabela` (`config/precos.json`)
ou `null` (modelo sem preço). `ORQ custo --publicar` resume as linhas da branch num bloco entre
`<!-- forja-custo-ia:inicio -->` e `<!-- forja-custo-ia:fim -->` no corpo do PR; o JSON do bloco é o
que o `observabilidade/custo-ia.mjs` lê.
