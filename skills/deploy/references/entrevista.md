# Entrevista do /deploy

Formato da skill `grill`: rodadas, cada pergunta com a recomendação e o motivo, "sim" aceita a
recomendação, resposta por número. O que o reconhecimento já descobriu entra como confirmação, não
como pergunta aberta. Se o usuário não souber, recomende e anote como pendente.

## Rodada 1: o que decide o resto

**P1 · Onde roda.** Opções: VPS ou servidor próprio com Docker · Vercel · Fly.io · Google Cloud Run ·
AWS (ECS, App Runner, Lambda, Elastic Beanstalk) · Render · Railway · Netlify · Cloudflare ·
Azure · Kubernetes · ainda não decidiu.
- Recomendação: o que as pistas do repositório mostram. Se ainda não decidiu, para app web com
  banco e dados sensíveis, um serviço de container com região no Brasil (Cloud Run em
  `southamerica-east1`, ou uma VPS no Brasil com Docker) e banco gerenciado.
- Cutucar: front e back em lugares diferentes (front na Vercel, API na VPS)? Aí são dois
  `provedor.sh` e duas instalações, uma por pasta/app. Monorepo? Pergunte qual app primeiro.

**P2 · Como sobe hoje.** Opções: à mão (SSH, painel, `git pull` no servidor) · integração Git da
hospedagem (cada push publica) · workflow próprio · ainda não está no ar.
- Recomendação: o fluxo novo substitui o atual; o atual é desligado no fim.
- Cutucar: integração Git ligada + este fluxo = dois deploys a cada merge. Deploy por `git pull` no
  servidor não tem versão para voltar: é o motivo para passar a imagem com tag.

**P3 · Ambientes.** Preview por PR · homologação · produção.
- Recomendação: preview + produção. Homologação só se alguém (cliente, time de negócio) valida
  antes, ou se o projeto tem integração externa que precisa de teste (pagamento, nota fiscal, TISS).
- Cutucar: homologação que ninguém olha só atrasa. Preview com banco compartilhado entre PRs vira
  bagunça; cada preview usa banco próprio descartável ou um banco de teste com dados fictícios.

**P4 · O que começa o deploy.** Tag da release (skill `release`) · cada merge na principal.
- Recomendação: tag da release. Cada versão tem número, CHANGELOG e um ponto exato para voltar.
- Cutucar: sem a `release`, o `--gatilho main` cria tags `deploy-...` mesmo assim, porque o
  rollback precisa de um nome para cada versão.

**P5 · Dados sensíveis.** O projeto guarda dado pessoal, de saúde ou financeiro?
- Recomendação (se sim): preview e homologação com dados fictícios e secrets próprios; produção
  com secrets só no ambiente `producao`; nada de dump da produção fora dela.
- Cutucar: "só para testar" com dado real de paciente é vazamento pela LGPD (dado de saúde é dado
  sensível, art. 11). Se ele insistir, registre a decisão e sugira anonimizar.

## Rodada 2: depende da rodada 1

**P6 · Etapas e espera.**
- Hospedagem que divide tráfego (Cloud Run, Vercel com Rolling Releases, Kubernetes com Argo
  Rollouts, AWS com CodeDeploy): recomende 10% -> 50% -> 100%, 5 minutos em cada.
- Sem divisão (VPS, Fly, Render, Railway): uma etapa só (100%), com a saúde conferida antes de
  trocar (`--wait` do compose, canary do Fly) e as métricas olhadas por 5 minutos depois.
- Cutucar: pouco tráfego (sistema interno, poucas clínicas) faz 10% ser meia dúzia de requisições;
  aí a espera maior (10 a 15 min) vale mais que a porcentagem.

**P6b · Métricas entre as etapas.** Só se houver Prometheus que o GitHub Actions alcance (com a skill
`observabilidade`, um Grafana Cloud ou servidor publicado; o da sua máquina não serve).
- Recomendação: as duas consultas abaixo, já preenchidas. A etapa que passar do limite volta a versão.
  Troque os nomes das métricas pelos da stack (`observabilidade/references/metricas-por-stack.md`, ou
  copie de `observabilidade/stack/grafana/provisioning/alerting/alertas.yml`, que já está preenchido):
  ```json
  "metricas": {
    "sem_dados": "avisar",
    "consultas": [
      { "nome": "erro 5xx", "limite": 0.02,
        "consulta": "(sum(rate(http_request_duration_seconds_count{status_code=~\"5..\"}[5m])) or vector(0)) / clamp_min(sum(rate(http_request_duration_seconds_count[5m])), 1e-9)" },
      { "nome": "P99 (s)", "limite": 1, "piora_max": 1.5,
        "consulta": "histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))" }
    ]
  }
  ```
  Pergunte o limite do P99: quanto o usuário aceita esperar? Se ele não souber, use o dobro do valor
  de hoje e anote como pendente.
- Cutucar: o app põe a versão nas métricas (label `versao`)? Sem ela, a conta mistura a versão nova
  com a velha: na etapa de 10%, um erro de 10% na nova aparece como 1% no total e passa. Com a label,
  ponha `versao=\"{{versao}}\"` nas consultas e só a nova é medida.
- Cutucar: a janela `[5m]` precisa caber na espera da etapa, senão mede tráfego de antes.
- Pouco tráfego de madrugada: `sem_dados: "avisar"`. Sistema crítico com tráfego o dia todo: `"falhar"`.

**P7 · Aprovação humana antes da produção.**
- Recomendação: sim no começo, enquanto o fluxo ganha confiança; tirar depois. Fica no ambiente
  `producao-aprovacao`, nunca no `producao` (o rollback não pode esperar).
- Cutucar: repositório privado em plano gratuito não tem revisores em ambiente; aí a aprovação é
  o merge do PR de release (modo `pr` da skill `release`).

**P8 · Rota de saúde.** Qual URL responde 200 quando o app está bem?
- Recomendação: a que o código já tem; se não tiver, criar `/saude` que confere o banco.
- Cutucar: a página inicial como saúde passa mesmo com o banco fora do ar.

**P9 · Banco e migrações.** Como e quando as migrações rodam hoje?
- Recomendação: rodar antes da produção e manter a regra "a migração funciona com a versão
  anterior do código" (expandir e contrair), para o rollback de código ser seguro.
- Cutucar: migração que apaga ou renomeia coluna junto com o código que para de usá-la quebra o
  rollback. Pergunte se já aconteceu.

**P10 · Rollback automático.**
- Recomendação: ligado, para alertas de severidade `alta` e `critica`, até 60 min depois do deploy.
  Depois disso, o alerta vai para o agente de incidente (skill `observabilidade`), não para o rollback.
- Depois do rollback, um PR de revert do provável culpado é aberto em rascunho na principal, e a
  produção fica bloqueada até a issue `rollback` fechar. Recomende deixar ligado
  (`rollback.preparar_revert`): sem isso, a próxima release leva o código ruim de volta.
- Cutucar: sem Grafana, o automático vale só durante as etapas; o resto é `deploy-rollback` à mão.

**P10b · Feature flags.** Quer poder ligar uma funcionalidade depois do deploy, e desligar na hora se der
problema? Com qual ferramenta? (`flags.md` compara)
- Recomendação: sim, com `arquivo`, se há usuários de verdade em produção. OpenFeature com flagd, Unleash ou
  GrowthBook quando precisar ligar só para parte deles. A da hospedagem, se já usa.
- Com flags, funcionalidade de risco médio ou alto entra desligada, e o alerta desliga a flag antes de voltar a
  versão. Cada flag tem dono e data para sair do código.
- Cutucar: app sem servidor próprio (só arquivos estáticos) e repositório privado não tem onde guardar o
  token de leitura; aí a flag precisa de uma ferramenta com chave pública de cliente.
- Cutucar: quem vai tirar as flags velhas? Sem dono, em seis meses ninguém sabe o que está ligado.

**P11 · Quem cadastra o quê.** Liste os secrets e a configuração de uma vez na hospedagem
(`references/provedores.md`) e confirme quem faz cada um. Você nunca vê nem digita valor de secret.

## Resumo do acordo

Tabela da `grill` (# · Decisão · Motivo · Alternativa descartada · Vira ADR?). Costumam virar ADR:
a hospedagem escolhida, "rollback volta só o código; migrações são compatíveis com a versão
anterior" e "preview e homologação sem dado real". Depois: **Fora de escopo** e **Pendentes**.
