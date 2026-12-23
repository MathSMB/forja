# Feature flags

Uma flag é um liga e desliga no código: a funcionalidade vai para produção **desligada**, você liga quando
quiser e, se der problema, desliga sem deploy.

## Qual ferramenta

| `flags.ferramenta` | Quando | Liga para parte dos usuários? | O que precisa |
| --- | --- | --- | --- |
| `arquivo` | Projeto pequeno; quer começar hoje | Não | Nada novo: um JSON no ramo `forja-flags` |
| `flagd` (OpenFeature) | Quer o padrão aberto e regras por público | Sim | Rodar o flagd ao lado do app |
| `unleash` (OpenFeature) | Time com tela para ligar e desligar | Sim | Servidor do Unleash; variável `UNLEASH_URL` e secret `UNLEASH_TOKEN` (de administração) |
| `growthbook` (OpenFeature) | Quer teste A/B junto | Sim | Conta ou servidor; variável `GROWTHBOOK_URL` (a da API) e secret `GROWTHBOOK_TOKEN` |
| `outra` | A hospedagem já tem (Vercel, AWS AppConfig, Firebase) | Depende | Escrever a função `outra` em `deploy/flags.mjs` |

Recomende `arquivo` para começar. No código, use sempre uma função só (`flag("nome")`) ou o SDK do
OpenFeature, para trocar de ferramenta sem mexer nas telas. Os secrets ficam no ambiente `producao`.
Antes de gravar, confira a rota e a permissão do token na documentação da versão instalada.

## Cadastro: `flags/flags.json`

```json
{ "flags": [ { "nome": "cupom-no-carrinho", "descricao": "Campo de cupom no carrinho", "dono": "MathSMB",
  "criada": "2026-12-23", "remover_ate": "2027-01-31" } ] }
```

- Vale para toda ferramenta. `remover_ate`: em geral 30 dias depois de ligar para todos.
- `"permanente": true` no lugar da data: chave de operação (modo manutenção), não funcionalidade nova.
- `"desligar_no_incidente": false`: nunca desligar sozinha (por exemplo, desligar também quebraria algo).

## Ler no app (ferramentas `arquivo` e `flagd`)

O estado fica em `flags.json`, no ramo `forja-flags`, no formato do flagd. O app lê **em execução**; se ele for
empacotado no build, desligar volta a depender de deploy.

- Repositório público: `https://raw.githubusercontent.com/<dono>/<repo>/forja-flags/flags.json`. O GitHub guarda
  em cache por alguns minutos, então desligar não é instantâneo.
- Repositório privado: `https://api.github.com/repos/<dono>/<repo>/contents/flags.json?ref=forja-flags`, com
  `Accept: application/vnd.github.raw+json` e um token só de leitura **no servidor**, nunca no navegador.

```js
const URL_FLAGS = process.env.FLAGS_URL;
let estado = {};
async function atualizar() {
  try {
    const cabecalho = { accept: "application/vnd.github.raw+json" };
    if (process.env.FLAGS_TOKEN) cabecalho.authorization = `Bearer ${process.env.FLAGS_TOKEN}`;
    const r = await fetch(URL_FLAGS, { headers: cabecalho, signal: AbortSignal.timeout(5000) });
    if (r.ok) estado = (await r.json()).flags ?? {};
  } catch { /* sem rede: fica com o último estado lido */ }
}
await atualizar();
setInterval(atualizar, 60_000).unref();
export const flag = (nome) => { const f = estado[nome]; return f?.state === "ENABLED" && f.variants?.[f.defaultVariant] === true; };
```

Flag que não existe ou que nunca foi lida conta como **desligada**. Com o `flagd`, aponte uma fonte HTTP dele
para o mesmo arquivo e use o SDK do OpenFeature (veja a documentação de fontes da versão instalada).

## No alerta

Quando o Grafana alerta com uma severidade de `rollback.severidades`, o `deploy-rollback` desliga primeiro as
flags suspeitas: a do label `flag` do alerta, se houver, ou (em `arquivo` e `flagd`) as que foram ligadas nos
últimos `flags.janela_minutos`. Espera `flags.observar_minutos` e mede de novo. Melhorou, não há rollback. Não
melhorou, ou não há métrica para provar que melhorou, a versão volta como antes. No Unleash e no
GrowthBook ele só sabe a flag pelo label. Nos alertas de uma funcionalidade, ponha `flag: <nome>`.
