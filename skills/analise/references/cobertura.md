# O que a Forja barra, orienta ou deixa passar

Mapa para cruzar cada problema achado com o que a Forja já resolve. Conferido em 25/12/2026. Ele pode ficar
velho: antes de dizer "a Forja barra" ou "passa batido", abra a skill citada e confirme.

- **Barra:** um script, o CI ou o guard impede, se a skill estiver instalada no projeto.
- **Orienta:** está escrito, e a IA pode não seguir. O diário anota alguns casos, mas não impede.
- **Passa:** nenhuma skill trata.

## Processo

| Problema | Forja | Onde |
| --- | --- | --- |
| Merge com teste falhando | Barra | `setup-quality-gate`: só o robô faz merge, com o gate verde |
| Merge de área sensível sem revisão | Barra | `setup-quality-gate`: risco alto espera uma pessoa |
| Push direto ou forçado na principal | Barra | `setup-quality-gate` (guard). A proteção no próprio GitHub depende do plano |
| Comando que apaga dado ou trabalho sem volta | Barra em parte | `registrar-aprendizado` (`trava.mjs`), ligada na instalação: `rm -rf`, SQL, reset de banco, git, nuvem. Um programa que apaga por dentro passa |
| Tecnologia escolhida sem perguntar ao usuário | Barra | `forja` e `tempo`: sem resposta registrada, a RFC e o turno não passam (com os ganchos; a `forja` também no Antigravity) |
| Regra de negócio espalhada ou inventada pela IA | Orienta | `regras-de-negocio`: registro com origem, aviso no PR e confirmação do usuário |
| Mudança de arquitetura sem RFC | Barra em parte | `forja` exige RFC no risco alto, mas quem diz o risco é a IA. O gate confere o PR contra a RFC **citada**; `n/a` passa |
| Código que fura uma decisão de camadas da ADR | Barra em parte | `setup-quality-gate` (`arquitetura.mjs`), se a `rfc` escreveu a regra |
| Funcionalidade sem spec | Barra | `forja` não deixa mexer no código sem spec aprovada, ou pulada com o sim do usuário. Sem ela, só orienta. O gate exige o campo `Spec:`, mas aceita `n/a` |
| Código que não cumpre a spec citada | Barra | `setup-quality-gate` (job `avaliador`), com a chave da IA cadastrada |
| Commit fora do padrão ou com atribuição de IA | Orienta | `commit`; o diário anota |
| PR aberto e largado vermelho | Barra em parte | `tempo` não encerra sem conferir o CI; fora do turno, `babysit-pr` só se pedirem |
| Etapa pulada sem avisar | Barra | `forja`: pular pede a fala do usuário |
| Skill usada no começo e largada depois | Barra em parte | `forja` devolve a etapa a cada mensagem; `registrar-aprendizado`: a conferência por PR mostra |
| Insistência no mesmo erro | Orienta | `babysit-pr`: 3 rodadas por PR. No turno, `tempo` estaciona sozinho |
| Funcionalidade de pouco valor, criada para preencher tempo | Orienta | `tempo`: item precisa servir ao objetivo aprovado. Fora do turno, passa |
| Trabalho longo sozinho, sem plano por bloco nem hora de parar | Barra | `tempo`, com os ganchos ligados no Claude Code |
| Construiu o que o PRD pôs fora de escopo | Orienta | `tempo`, `rfc`. O gate só confere a RFC/ADR citada, não o PRD |
| O que mais importa ficou parado | Orienta | `tempo` pede ordem de valor; `features` mostra o quadro |
| Contexto perdido no meio | Orienta | `alerta-de-uso`, no limite de uso; `tempo` devolve o passo depois do resumo de contexto |

## Testes

| Problema | Forja | Onde |
| --- | --- | --- |
| Código novo sem teste | Barra | `testes`: cobertura das linhas novas |
| Bug corrigido sem teste de regressão | Barra | `testes`, em PR com a label `bug` |
| Teste que não verifica nada | Barra | `testes`: mutação |
| Teste protegido alterado ou apagado | Barra | `setup-quality-gate` (guard): `regression`, `contract`, `authz`, `e2e` |
| Outro teste apagado ou pulado | Orienta | `testes`; a cobertura pega parte, o diário anota |
| Teste que às vezes falha | Barra em parte | `testes`: acha e abre issue |

## Segurança e dados

| Problema | Forja | Onde |
| --- | --- | --- |
| Segredo no código, `.env` no git | Barra | `seguranca` |
| Rota sem login | Barra | `seguranca`: teste de autorização, com a lista de rotas públicas protegida pelo gate |
| Dependência vulnerável ou maliciosa | Barra | `seguranca`: npm, Maven, Gradle com lockfile, Python e Go, em qualquer pasta |
| Dependência nova sem aprovação | Barra em parte | `seguranca` confere só npm; o guard barra a instalação pelo agente |
| Dado de uma empresa ou perfil visível a outro | Orienta | Revisão da `tempo`. Fora do turno, só se o cenário estiver na spec |
| Migração de banco arriscada | Barra em parte | `setup-quality-gate` (`migracoes.mjs`): SQL reprova sem justificativa; em código, só avisa |
| Cópia de segurança e restauração | Passa | |

## Qualidade do que foi feito

| Problema | Forja | Onde |
| --- | --- | --- |
| Lint, tipos, duplicação e arquivo grande piorando | Barra | `setup-quality-gate`: catraca. Só não deixa piorar: o que já estava ruim fica |
| Lento em relação à versão anterior | Barra em parte | `testes`: P99, desligado por padrão |
| Lento com muito dado | Orienta | Revisão da `tempo`. Fora do turno, passa |
| Duas pessoas ao mesmo tempo no mesmo registro | Orienta | Revisão da `tempo`. Fora do turno, passa |
| Tela quebrada ou diferente da aprovada | Barra em parte | `gravar-demo`: compara as telas listadas |
| Direção visual longe da referência do usuário, ou documento do cliente sem protótipo | Barra em parte | `design`: o script confere que foi perguntado e usado, não se ficou bom |
| Tela fora do design system | Barra em parte | `design`, `setup-quality-gate` |
| Acessibilidade da tela pronta | Passa | `design` confere só o contraste da direção visual |
| Defeito em produção | Orienta | `observabilidade`: alerta, incidente e postmortem |

Achou aqui uma linha errada, ou um problema que não está na lista? Isso também é achado: anote no diário e
proponha a mudança neste arquivo.
