# Desempenho: comparar o PR com a principal

P50 é o tempo de que metade das chamadas não passa. P99 é o que só 1% ultrapassa, e é ali que o usuário sente
a lentidão. O job `desempenho` mede as duas versões no mesmo runner e reprova o PR que piorar o P99 além do limite.

Vem **desligado**. Ligue quando houver uma conta pesada, uma consulta lenta ou uma API que não pode ficar mais
devagar. Num CRUD simples, ele só gasta minutos. Comece por 1 a 5 benchmarks do que importa.

## Config

No gate, a chave `desempenho` do `quality/gate.config.json`. Sem o gate, as mesmas chaves em `.github/desempenho.json`.

| Chave | O que é | Padrão |
| --- | --- | --- |
| `ativo` | Liga o job | `false` |
| `limiteP99Pct` | Quanto o P99 pode piorar, em % | `20` |
| `minimoMs` | Diferença mínima, em ms, para contar como piora. Suba se benchmark rápido demais oscilar | `0` |
| `rodadas` | Quantas vezes medir cada versão (vale a mediana) | `5` |
| `preparar` | Roda uma vez em cada versão: instalar, compilar | `npm ci` |
| `comando` | Roda os benchmarks e grava o `resultado` | (preencha) |
| `resultado` | Arquivo JSON que o comando grava | `reports/desempenho-bruto.json` |
| `copiar` | Arquivos de benchmark e de dados do PR a copiar para a principal, para as duas medirem o mesmo | `[]` |
| `limites` | Limite próprio por benchmark: `{ "nome": 50 }` | `{}` |
| `ignorar` | Nomes que saíram ou que não contam mais | `[]` |

Benchmark novo entra como "sem base para comparar" e passa. Benchmark que some reprova, senão bastaria apagar.
O `gate.config.json` é protegido: afrouxar o limite passa por revisão humana. Sem o gate, nada protege o arquivo.

## Por ferramenta

O formato é reconhecido sozinho. Confira os comandos na documentação da versão instalada.

**Vitest 5** (`test` com `bench` no contexto):

```js
test("ordenar", async ({ bench }) => { await bench("ordenar", () => { ordenar(dados); }).run(); });
```

- `comando`: `npx vitest bench --run --reporter=json --outputFile=reports/desempenho-bruto.json`
- Para ter o P90, `test.benchmark.retainSamples: true` na config do Vitest. Sem isso, a coluna sai `n/d`.
- `copiar`: a pasta dos `*.bench.*` e dos dados.

**Vitest até a 4** (`bench("nome", fn)` solto): `npx vitest bench --run --outputJson reports/desempenho-bruto.json`.
Essa saída não traz o P90.

**JMH (Java):** só no modo `sample`, o único em que os percentis são das chamadas.

- `preparar`: `mvn -q -DskipTests package`
- `comando`: `java -jar target/benchmarks.jar -bm sample -f 1 -wi 3 -i 5 -rf json -rff reports/desempenho-bruto.json`

**k6 (API):** o `comando` é um script do projeto (`bash bench/api.sh`) que sobe o app com um banco de dados
descartável e **sempre os mesmos dados**, espera a rota de saúde, roda o k6 e derruba tudo.

```bash
k6 run --quiet --summary-trend-stats="med,p(90),p(99)" --summary-export=reports/desempenho-bruto.json bench/api.js
```

Um P99 por rota: marque a chamada com `tags: { name: "lista" }` e declare
`thresholds: { "http_req_duration{name:lista}": [] }`. Use uma quantidade fixa de chamadas (`iterations`), não de
tempo. O k6 precisa estar no runner: instale no job, com a versão fixada.

**Outra ferramenta:** grave `[{ "nome": "x", "p50": 1.2, "p90": 1.9, "p99": 3.4 }]`, em milissegundos.

## Antes de ligar

1. Rode a comparação da principal com ela mesma: `git worktree add ../base HEAD` e
   `node .github/scripts/desempenho.mjs medir ../base`. Tudo tem que passar.
2. Reprovou? É ruído. Aumente o trabalho de cada chamada (alvo: acima de 1 ms), as rodadas ou o `minimoMs`. Só
   depois disso suba o limite.
3. Deixe o código lento de propósito e confira que reprova.

Medido em 23/12/2026 com o Vitest 5 (fora do GitHub Actions), numa função de 0,5 ms: código igual variou até 10% no
P99 em 4 comparações, e uma versão lenta de propósito (P99 37% pior) foi reprovada. O runner do GitHub pode oscilar
mais: por isso o primeiro teste acima.
