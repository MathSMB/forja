# deploy

> Pergunta onde o projeto roda e, com as respostas, monta o deploy seguro: preview por PR, produção em etapas e rollback automático.

| | |
| --- | --- |
| Bloco | 7 · Entrega |
| Como chamar | `/deploy [instalar \| status \| voltar]` (só quando você chama) |
| Onde roda | Na conversa, para entrevistar e instalar; depois, no GitHub Actions |
| Usa IA no CI? | Não |
| Arquivos | [`skills/deploy/`](../../skills/deploy/) |

## Para que serve

A `release` cria a versão; o `deploy` leva essa versão até o usuário sem susto. Cada PR ganha um
ambiente para testar, a produção recebe a versão aos poucos, e se ela quebrar, a anterior volta
sozinha em segundos, sem build e sem ninguém acordar de madrugada.

## Quando usar

- O projeto já tem (ou vai ter) servidor, e hoje o deploy é à mão ou "cada push publica".
- Você quer voltar uma versão ruim sem pensar em como.

**Quando não usar:** só para gerar versão e CHANGELOG, use a [`release`](release.md). Para
investigar um erro em produção, a [`observabilidade`](observabilidade.md) (agente de incidente).

## Como funciona

```text
entrevista (estilo grill) → instala workflows + deploy/provedor.sh da hospedagem → PR
PR aberto  → preview com a URL comentada no PR (some quando fecha)
tag nova   → homologação → aprovação (opcional) → produção 10% → 50% → 100%
falhou?    → volta para a última versão boa   ·   alerta do Grafana logo depois → rollback
flag suspeita? → desliga e mede de novo antes de voltar a versão (se usar feature flags)
voltou?    → issue com os PRs suspeitos + PR de revert em rascunho → produção bloqueada até resolver
```

1. **Entrevista.** Rodada 1: onde roda (VPS, Vercel, Fly.io, Cloud Run, AWS...), como sobe hoje,
   quais ambientes, o que começa o deploy, se há dado sensível. Rodada 2: etapas, aprovação, rota de
   saúde, migrações, quando voltar sozinho. Nada é instalado antes do "é isso".
2. **Instalação.** Os workflows são iguais para qualquer hospedagem; só `deploy/provedor.sh` muda.
   Prontos: VPS com Docker Compose, Vercel, Fly.io e Cloud Run. Outras: a IA escreve pelo modelo.
3. **Cada etapa** confere a rota de saúde e, se houver Prometheus, as métricas da
   lista `metricas.consultas` (erro 5xx e P99 já vêm prontos), cada uma com o seu limite e, se quiser, a
   comparação com a versão anterior. Uma passou do limite, volta. Sem o secret `PROMETHEUS_URL`, avisa
   no resumo que não conferiu.
4. **Histórico** na aba Deployments do GitHub: cada versão por ambiente, com URL. A versão que
   precisou de rollback fica marcada e nunca é escolhida de novo.

5. **Depois do rollback.** Voltar a produção não tira o código ruim da principal. A issue `rollback`
   lista os PRs entre a versão boa e a ruim e marca o provável culpado; um PR `revert: ...` sai em
   rascunho. Até a issue fechar, nenhum deploy vai para produção (dá para forçar à mão).

6. **Feature flags (opcional).** A funcionalidade nova vai para produção desligada, e você liga pelo Actions, até do
   celular. No alerta, a flag citada nele ou ligada há pouco é desligada primeiro; se as métricas melhorarem, a
   versão não volta. Ferramentas: um arquivo no próprio repositório, OpenFeature (flagd, Unleash,
   GrowthBook) ou a da hospedagem. Toda segunda, uma issue cobra as que passaram da data de sair do código.

## Exemplo

```text
Você: /deploy
IA:   Vi Dockerfile e docker-compose.yml, e um workflow que faz ssh + git pull. A release está instalada.
      P1 · Onde roda? VPS com Docker, certo? ➡️ sim.
      P3 · Ambientes? ➡️ preview + produção (homologação só se alguém valida antes).
      P5 · Dado de saúde? ➡️ preview só com dados fictícios e secrets próprios.
      ... resumo do acordo ... "é isso?"
Você: sim
IA:   PR #41 na branch ci/deploy. Falta: cadastrar VPS_* no ambiente producao, criar a pasta
      /srv/app com o compose e desligar o workflow antigo de ssh.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/deploy.yml` | Versão → construir → homologação → aprovação → produção em etapas |
| `.github/workflows/deploy-preview.yml` | Preview por PR, com comentário que se atualiza |
| `.github/workflows/deploy-rollback.yml` | Rollback pelo alerta do Grafana ou à mão |
| `deploy/provedor.sh` | O adaptador da hospedagem |
| `deploy/config.json` | Ambientes, URLs, etapas, espera, saúde, métricas e regras do rollback |
| `flags/flags.json`, `deploy/flags.mjs`, `.github/workflows/flags.yml` | Cadastro das flags (dono e data), liga e desliga, aviso das vencidas |
| `deploy/*.sh` | Etapas, rollback, registro e revert, saúde e histórico de versões |

## O que precisa de você

- Cadastrar os secrets da hospedagem nos ambientes `preview`, `homologacao` e `producao` do GitHub.
- O preparo de uma vez na hospedagem (pasta e `docker login` na VPS, Workload Identity no Google,
  desligar o deploy automático da Vercel). O `/deploy` mostra os passos.
- Revisores no ambiente `producao-aprovacao`, se quiser aprovar antes da produção.

Com feature flags: ligar cada uma quando estiver pronta, e tirar do código as vencidas.

## Conversa com outras skills

- [`release`](release.md): o job `publicar` dela dispara o deploy de cada tag nova.
- [`grill`](grill.md): a entrevista segue o formato dela.
- [`observabilidade`](observabilidade.md): o alerta `alerta-grafana` que acorda o agente de incidente
  também decide o rollback, e as métricas dela (erro 5xx e P99) viram a conferência das etapas.

## Para saber mais

- [`SKILL.md`](../../skills/deploy/SKILL.md): o roteiro completo que a IA segue.
- [`references/entrevista.md`](../../skills/deploy/references/entrevista.md): as perguntas e onde cutucar.
- [`references/provedores.md`](../../skills/deploy/references/provedores.md): preparo por hospedagem e como escrever um adaptador.
