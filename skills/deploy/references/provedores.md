# Hospedagens

Os workflows só falam com `deploy/provedor.sh`. Este arquivo diz o que fazer **uma vez** em cada
hospedagem pronta e como escrever o adaptador para as outras.

| Hospedagem | Adaptador | Divide tráfego? | Voltar | Preview |
| --- | --- | --- | --- | --- |
| VPS com Docker Compose | `vps-docker` | não (troca com healthcheck) | imagem anterior do ghcr.io | `docker compose -p pr-N` numa porta |
| Vercel | `vercel` | só com Rolling Releases (Pro/Enterprise) | `vercel rollback <url>` | preview nativo |
| Fly.io | `fly` | não (estratégia canary) | imagem anterior do registry do Fly | app `<nome>-pr-N` |
| Google Cloud Run | `cloud-run` | sim, por tag de revisão | 100% para a tag anterior | revisão com tag `pr-N` |

Secrets e variáveis vão em **cada ambiente** do GitHub (`preview`, `homologacao`, `producao`), com
valores diferentes em cada um. Variável (`gh variable set --env`) para o que não é segredo.

## VPS com Docker Compose (`vps-docker`)

No servidor, uma vez por ambiente:

```yaml
# /srv/app/docker-compose.yml  (ambientes.producao.pasta)
services:
  app:
    image: ${IMAGEM:?}            # o deploy escreve IMAGEM= no .env desta pasta
    restart: unless-stopped
    env_file: app.env              # segredos do app, só neste servidor
    ports: ["127.0.0.1:3000:3000"] # atrás do Nginx/Caddy/Traefik
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/saude"]
      interval: 10s
      retries: 6
```

- `docker login ghcr.io -u <usuario>` com um token **só de leitura de pacotes** (fine-grained ou
  classic com `read:packages`). O deploy publica as imagens com o `GITHUB_TOKEN` do workflow.
- Usuário só para deploy, no grupo `docker`, com uma chave SSH nova (`ssh-keygen -t ed25519`).
- Preview (opcional): pasta `preview.pasta` com um `docker-compose.yml` que use `${IMAGEM}` e
  publique `${PORTA}`; `preview.url` monta a URL (`http://{host}:{porta}` ou um subdomínio
  `https://pr-{pr}.preview.exemplo.com` com proxy curinga). Abra só para quem testa.

Secrets: `VPS_HOST`, `VPS_USUARIO`, `VPS_SSH_CHAVE` (chave privada), `VPS_KNOWN_HOSTS` (rode
`ssh-keyscan -t ed25519 <host>` e confira a impressão digital com o painel da VPS antes de colar).
Variável opcional: `VPS_PORTA`.

Sem divisão de tráfego, existe um instante de troca de container. Para zero downtime, rode duas
réplicas atrás do proxy ou use `docker rollout`; é melhoria, não pré-requisito.

## Vercel (`vercel`)

- Desligue o deploy automático da integração Git: `"git": {"deploymentEnabled": false}` no
  `vercel.json`. Senão cada push publica duas vezes e a produção não espera as etapas.
- Token em https://vercel.com/account/tokens (escopo do time). `VERCEL_ORG_ID` e
  `VERCEL_PROJECT_ID` saem de `.vercel/project.json` depois de `vercel link`.
- Homologação: crie um Custom Environment (ex.: `staging`) e ponha o nome em
  `ambientes.homologacao.alvo`.
- Rolling Releases (opcional, Pro/Enterprise): `vercel rolling-release update --enable
  --advancement-type=manual-approval --stage=10 --stage=50`, com as mesmas etapas do config, e
  `vercel.rolling: true`.
- Deployment Protection bloqueia a URL única do deploy. Para a checagem de saúde passar, crie um
  "Protection Bypass for Automation" e cadastre o secret `DEPLOY_SAUDE_CABECALHO` com
  `x-vercel-protection-bypass: <valor>`.

Secrets: `VERCEL_TOKEN`. Variáveis: `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
Docs: https://vercel.com/docs/cli/rolling-release, https://vercel.com/docs/cli/promote.

## Fly.io (`fly`)

- Um app por ambiente (`fly apps create app`, `app-homologacao`), cada um com o seu `fly.toml` ou
  o mesmo `fly.toml` e `--app`. Os segredos do app ficam no Fly (`fly secrets set`), não no GitHub.
- Token: `fly tokens create deploy -a <app>` (um por app; para o preview, um token da organização,
  porque ele cria e apaga apps).
- `[[http_service.checks]]` no `fly.toml` apontando para a rota de saúde: é o que o canary confere.

Secrets: `FLY_API_TOKEN`. Variável opcional: `FLY_ORG`.
Docs: https://docs.fly.io/blueprints/rollback-guide.

## Google Cloud Run (`cloud-run`)

Uma vez no projeto do Google (o primeiro deploy de cada serviço é à mão, porque `--no-traffic`
não funciona num serviço sem revisão):

```bash
gcloud artifacts repositories create app --repository-format=docker --location=southamerica-east1
gcloud iam service-accounts create deploy-github
# papéis: roles/run.admin, roles/artifactregistry.writer, roles/iam.serviceAccountUser
gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github --location=global \
  --workload-identity-pool=github --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
  --attribute-condition="assertion.repository=='<dono>/<repo>'"
gcloud iam service-accounts add-iam-policy-binding deploy-github@<projeto>.iam.gserviceaccount.com \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/<numero>/locations/global/workloadIdentityPools/github/attribute.repository/<dono>/<repo>"
```

Variáveis: `GCP_PROJETO`, `GCP_REGIAO`, `GCP_WIF_PROVEDOR`
(`projects/<numero>/locations/global/workloadIdentityPools/github/providers/github`),
`GCP_CONTA_SERVICO`. Nenhum secret: o login é pelo token OIDC do GitHub.
Docs: https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration.

## Outras hospedagens (`--provedor modelo`)

Copie o contrato do `deploy/provedor.sh` e preencha com a CLI ou a API da hospedagem. Confira os
comandos na documentação oficial na hora de escrever (as CLIs mudam) e teste cada ação à mão.

| Hospedagem | subir | divide tráfego / voltar |
| --- | --- | --- |
| Cloudflare Workers | `wrangler versions upload` | `wrangler versions deploy` com porcentagens; `wrangler rollback` |
| AWS Lambda | publicar versão + alias | peso no alias (`routing-config`); alias para a versão anterior |
| AWS ECS | nova task definition + `aws ecs update-service` | CodeDeploy blue/green com canário; task definition anterior |
| AWS App Runner | `aws apprunner start-deployment` | não divide; voltar = subir a imagem anterior |
| Azure Container Apps | `az containerapp update --image` (modo múltiplas revisões) | `az containerapp ingress traffic set`; peso para a revisão anterior |
| Kubernetes | `kubectl set image` + `kubectl rollout status` | Argo Rollouts para canário; `kubectl rollout undo` |
| Render | deploy hook ou API (imagem com tag) | não divide; rollback para um deploy anterior pela API |
| Railway | `railway up` | não divide; rollback para um deploy anterior pelo painel ou API |
| Netlify | `netlify deploy --prod` | não divide; restaurar um deploy anterior pela API |

Regras do adaptador: a versão é sempre a tag; o artefato leva o nome da versão (imagem `:v1-4-0`,
revisão com tag), para voltar sem build; `subir` devolve a URL só da versão quando existir;
`voltar` nunca reconstrói se o artefato antigo ainda existe.
