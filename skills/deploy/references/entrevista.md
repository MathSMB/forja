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
- Cutucar: sem Grafana, o automático vale só durante as etapas; o resto é `deploy-rollback` à mão.

**P11 · Quem cadastra o quê.** Liste os secrets e a configuração de uma vez na hospedagem
(`references/provedores.md`) e confirme quem faz cada um. Você nunca vê nem digita valor de secret.

## Resumo do acordo

Tabela da `grill` (# · Decisão · Motivo · Alternativa descartada · Vira ADR?). Costumam virar ADR:
a hospedagem escolhida, "rollback volta só o código; migrações são compatíveis com a versão
anterior" e "preview e homologação sem dado real". Depois: **Fora de escopo** e **Pendentes**.
