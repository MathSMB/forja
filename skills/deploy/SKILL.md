---
name: deploy
description: Monta o deploy seguro (CD) do repositório atual depois de entrevistar o usuário sobre onde o projeto roda (VPS, Vercel, Fly.io, Cloud Run, AWS e outras), os ambientes e como ele sobe hoje. Gera preview por PR, deploy em etapas com saúde e métricas e rollback automático quando o Grafana alerta. Use só quando o usuário chamar /deploy.
disable-model-invocation: true
argument-hint: "[instalar | status | voltar]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" *), Read, Glob, Grep, Edit, Write
---

# /deploy

Monta, no repositório em que a sessão está, o caminho da versão até o usuário final:

```text
PR aberto  -->  preview do PR (URL comentada no PR, some quando fecha)
merge      -->  release cria a tag v1.5.0  -->  deploy: homologação -> aprovação (opcional)
           -->  produção em etapas (10% -> 50% -> 100%, conferindo saúde e métricas em cada uma)
           -->  não aguentou? volta sozinho para a última versão boa
alerta do Grafana até 60 min depois do deploy  -->  rollback automático
flag suspeita (se usar feature flags)  -->  desliga antes de pensar em rollback
depois de qualquer rollback  -->  issue "rollback" + PR de revert em rascunho; produção bloqueada até fechar
```

`${CLAUDE_SKILL_DIR}` é a pasta deste arquivo. O Claude Code preenche sozinho; em outra IA (Codex,
Gemini, Copilot), troque pelo caminho real, por exemplo `.agents/skills/deploy`.

Argumento recebido: `$ARGUMENTS`. Vazio = `instalar`. `status` = só diga o que já está instalado e o
que falta. `voltar` = explique como voltar a produção agora (seção 7) e pare.

Fale em português, de forma simples. Trabalhe numa branch `ci/deploy`; nunca na principal.

**A ideia central:** tudo o que é da hospedagem fica num arquivo só, `deploy/provedor.sh`. Os
workflows, a saúde, as etapas e o rollback são iguais para qualquer hospedagem. Trocar de VPS para
Cloud Run é trocar esse arquivo e o `deploy/config.json`.

## 0. Reconhecer (sem perguntar nada ainda)

Fato se descobre; só decisão vira pergunta.

- `git remote get-url origin`, `gh repo view --json nameWithOwner,defaultBranchRef,visibility`.
  Sem repo no github.com: pare e explique.
- **Pistas da hospedagem:** `vercel.json`/`.vercel/`, `fly.toml`, `render.yaml`, `railway.json`,
  `netlify.toml`, `wrangler.toml`, `app.yaml`/`service.yaml` (Cloud Run), `serverless.yml`,
  `template.yaml` (SAM), `cdk.json`, `*.tf`, `k8s/`/`helm/`/`Chart.yaml`, `Procfile`,
  `docker-compose*.yml` com `image:` de registry, `Dockerfile`.
- **Como sobe hoje:** workflows com `deploy`, `ssh`, `scp`, `rsync`, `vercel`, `flyctl`, `gcloud`,
  `aws`, `kubectl` no nome ou no conteúdo; scripts `deploy*` no `package.json` ou na raiz; README.
- **Saúde:** rota `/health`, `/healthz`, `/saude`, `/status` no código; `HEALTHCHECK` no Dockerfile.
- **Banco:** pasta de migrações (`migrations/`, `prisma/`, `alembic/`, `db/migrate/`...) e como roda.
- **O resto da Forja:** `.github/workflows/release.yml` (skill release), `observabilidade/` e
  `observabilidade-incidente.yml` (Grafana e alertas), quality gate (`quality-gate.yml`).
- Guard do gate ativo (`.claude/hooks/guard.mjs`)? Ele bloqueia escrita em `.github/`. Peça para o
  usuário rodar a instalação com o Claude Code iniciado sem os hooks, ou aplicar à mão. Não contorne.
- Já existe deploy automático? Se sim, ele precisa ser desligado no fim (dois deploys brigam).
- Ambientes e secrets que já existem: `gh api repos/{owner}/{repo}/environments --jq '.environments[].name'`,
  `gh secret list`, `gh variable list`.
- Se o argumento for `status`, responda com isso e pare.

## 1. Entrevista (estilo grill)

Siga o formato da skill `grill` (rodadas, uma recomendação em cada pergunta, "sim" aceita a
recomendação). A árvore completa, com o que perguntar para cada hospedagem e onde cutucar, está em
`${CLAUDE_SKILL_DIR}/references/entrevista.md`. Leia antes de começar.

- **Rodada 1, o que decide o resto:** onde roda, como sobe hoje, quais ambientes (preview,
  homologação, produção), o que começa o deploy (tag da release ou cada merge) e se há dado sensível.
- **Rodada 2, depende da primeira:** etapas e espera, aprovação humana antes da produção, rota de
  saúde, migrações de banco, quando o rollback é automático, quem cadastra os secrets, feature flags.

Comece a rodada 1 já com o que o reconhecimento achou ("vi `fly.toml` e um workflow com `flyctl`:
é Fly.io mesmo?"). Termine com o **resumo do acordo** da `grill` (tabela de decisões, fora de
escopo, pendentes) e espere o "é isso". Não instale nada antes.

**Dados de saúde, financeiros ou pessoais (LGPD):** o preview e a homologação nunca recebem secrets
nem banco da produção; usam dados fictícios. Se o usuário quiser homologar com dado real, registre
como decisão dele, com o motivo, e sugira anonimizar.

## 2. Instalar os arquivos

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" --provedor vps-docker              # gatilho detectado
bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh" --provedor cloud-run --gatilho main
```

Quis feature flags? Acrescente `--flags arquivo` (ou `flagd`, `unleash`, `growthbook`, `outra`). Leia
`${CLAUDE_SKILL_DIR}/references/flags.md` antes: ele diz como o app lê as flags, e essa leitura no código
quem escreve é você, num commit separado. O script grava a escolha em `deploy/config.json`.

Provedores prontos: `vps-docker`, `vercel`, `fly`, `cloud-run`. Outra hospedagem: `--provedor modelo`
e escreva o `deploy/provedor.sh` seguindo o contrato do próprio arquivo e as dicas de
`${CLAUDE_SKILL_DIR}/references/provedores.md` (Render, Railway, Netlify, Cloudflare, AWS, Azure,
Kubernetes). O script não sobrescreve nada e não mexe no GitHub nem na hospedagem.

| Caminho | O que é |
| --- | --- |
| `.github/workflows/deploy.yml` | Versão (tag) -> construir -> homologação -> aprovação -> produção em etapas |
| `.github/workflows/deploy-preview.yml` | Preview por PR, com a URL num comentário que se atualiza |
| `.github/workflows/deploy-rollback.yml` | Rollback pelo alerta do Grafana (`alerta-grafana`) ou à mão |
| `deploy/config.json` | Ambientes, URLs, etapas, espera, saúde, métricas e regras do rollback |
| `deploy/provedor.sh` | O adaptador da hospedagem (o único arquivo que muda de projeto para projeto) |
| `deploy/registrar-rollback.sh` | Depois do rollback: issue com os PRs entre as duas versões e PR de revert em rascunho |
| `deploy/flags.mjs`, `flags/flags.json`, `.github/workflows/flags.yml` | Feature flags: liga e desliga, cadastro com dono e data, aviso das vencidas (só com `--flags`) |
| `deploy/etapas.sh`, `voltar.sh`, `saude.sh`, `versoes.sh` | O fluxo, igual para todos |

Com a skill `release` instalada, o instalador troca o job `publicar` (comentado) do `release.yml` por
um que dispara o deploy da tag nova. Sem ela, recomende `/release` (mesmo bloco da Forja); se o
usuário não quiser, `--gatilho main` cria uma tag `deploy-...` a cada push na principal.

Depois do script, preencha o `deploy/config.json` com as respostas da entrevista (URLs, pastas,
apps, serviços, etapas, `saude.caminho`, `metricas.consultas`) e confira com `jq . deploy/config.json`.

## 3. Saúde, métricas e banco

- **Rota de saúde:** se não existe, proponha uma mínima (responde 200 e confere a conexão com o
  banco) num commit separado. Sem ela, as etapas só sabem se o servidor abriu, não se funciona.
- **Métricas:** com a skill `observabilidade`, preencha `metricas.consultas` com a taxa
  de erro 5xx e o P99 (modelo pronto na P6b da entrevista). Cada consulta tem o seu `limite` e, se
  quiser, `piora_max` (quantas vezes pior que a versão anterior é aceito). Rode cada uma no Prometheus
  antes de gravar: consulta que não devolve número só gera aviso e não protege nada. O workflow precisa alcançar o
  Prometheus (secret `PROMETHEUS_URL`, e `PROMETHEUS_TOKEN` se tiver senha). Sem Prometheus
  acessível, fica só a saúde: diga isso no resumo.
- **Feature flags:** sem consulta de métrica, desligar a flag não prova que resolveu, e a versão volta do
  mesmo jeito. Ponha o label `flag: <nome>` nos alertas de uma funcionalidade só.
- **Migrações:** o rollback volta o **código**, não o banco. Combine a regra "toda migração funciona
  com a versão anterior do código" (expandir agora, remover a coluna velha numa versão seguinte) e
  rode a migração antes da produção do jeito que o projeto já faz. Se não houver jeito, anote como
  pendente; não invente um passo de migração automático sem o usuário decidir.

## 4. Configurar o GitHub e a hospedagem (mostre os comandos; só rode com o ok do usuário)

```bash
# Ambientes. "producao" SEM revisores (o rollback não pode esperar ninguém).
gh api -X PUT repos/{owner}/{repo}/environments/preview --silent
gh api -X PUT repos/{owner}/{repo}/environments/homologacao --silent
# Produção: só workflows rodando na principal usam os secrets dela (deploy e rollback rodam nela).
gh api -X PUT repos/{owner}/{repo}/environments/producao \
  --input - <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
gh api -X POST repos/{owner}/{repo}/environments/producao/deployment-branch-policies \
  -f name=<principal> -f type=branch
# Aprovação humana antes da produção, se o usuário quiser (id: gh api users/<login> --jq .id).
# Em repositório privado, revisores em ambiente só existem nos planos pagos do GitHub.
gh api -X PUT repos/{owner}/{repo}/environments/producao-aprovacao \
  --input - <<< '{"reviewers":[{"type":"User","id":<ID>}]}'
```

Os secrets de cada ambiente ele cadastra (você não vê nem digita valor):
`gh secret set VPS_SSH_CHAVE --env producao`. A lista por hospedagem e o que fazer uma vez na
hospedagem (pasta e `docker login` na VPS, Workload Identity no Google, desligar o deploy automático
da Vercel) estão em `${CLAUDE_SKILL_DIR}/references/provedores.md`.

**Grafana:** se a `observabilidade` está instalada, o contact point `github-incidente` já manda o
`alerta-grafana`; nada a mudar. Confira só que os alertas que devem voltar a versão têm o label
`severidade` com um valor de `rollback.severidades`. Sem a observabilidade, o rollback funciona à
mão e pelas etapas; sugira `/observabilidade` para o automático.

## 5. Validar e abrir o PR

- `actionlint` e `zizmor .github/workflows/deploy*.yml` se tiver as ferramentas; `bash -n deploy/*.sh`;
  `shellcheck deploy/*.sh` se tiver.
- Commits pequenos em português (por exemplo `ci(deploy): adiciona deploy seguro para <hospedagem>`),
  seguindo a skill `commit` se ela estiver instalada. PR com: hospedagem e ambientes escolhidos, o
  resumo do acordo da entrevista, o que o usuário precisa cadastrar e como testar.

## 6. Primeiro deploy (diga ao usuário, depois do merge)

1. Abra um PR qualquer: o comentário do preview aparece com a URL.
2. `gh workflow run deploy.yml -f versao=<última tag>`: acompanhe em Actions e na aba
   **Deployments** do repositório (cada versão por ambiente, com a URL).
3. Teste o rollback antes de precisar: `gh workflow run deploy-rollback.yml -f motivo="teste"` volta
   para a versão anterior e abre a issue (e o PR de revert). Feche os dois sem merge e rode o deploy da
   atual de novo: com a issue aberta, o deploy fica bloqueado.
4. Desligue o deploy antigo (workflow manual, integração Git da hospedagem), senão os dois brigam.

## 7. Voltar a produção agora (`/deploy voltar`)

- Automático: já acontece pelo alerta do Grafana dentro da janela, ou quando uma etapa falha.
- À mão: `gh workflow run deploy-rollback.yml -f motivo="<o que aconteceu>"`. Volta para a última
  versão boa da aba Deployments, sem build, e abre uma issue `rollback`.
- Para uma versão específica: `gh workflow run deploy.yml -f versao=v1.4.0` (passa pelas etapas).
- **Depois, na principal:** a issue `rollback` lista os PRs entre as duas versões e marca o provável
  culpado (o que o agente de incidente apontou, ou o único que entrou). Se houver um, um PR
  `revert: ...` é aberto em rascunho; desligue com `rollback.preparar_revert: false`. Reverta por ele
  ou corrija num PR `fix: ...` com `Fixes #<issue>`: o merge fecha a issue e gera uma versão nova.
- Enquanto a issue estiver aberta, nenhum deploy vai para produção. Para forçar:
  `gh workflow run deploy.yml -f versao=<tag> -f forcar=true`.
- Para o PR de revert disparar o gate, use o GitHub App ou token da skill `release`. Sem ele, ligue
  "Allow GitHub Actions to create and approve pull requests" em Settings › Actions › General.
