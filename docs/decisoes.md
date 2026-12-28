# Registro de decisões

| Data | Decisão | Quem decidiu | Motivo | Link | Status |
| --- | --- | --- | --- | --- | --- |
| 23/12/2026 | Spec por funcionalidade no formato do OpenSpec, sem depender da CLI | Delegada à IA pelo dono | Formato conhecido sem dependência nova no gate | [ADR-0001](adr/ADR-0001-formato-da-spec.md) | Aceita |
| 25/12/2026 | Atualização da Forja nos projetos: pergunta ao abrir a sessão, 30 dias depois da instalação, e troca tudo | Dono | Sem robô nem configuração no GitHub; o usuário decide na hora | [registrar-aprendizado](skills/registrar-aprendizado.md) | Aceita |
| 25/12/2026 | Skill `tempo`: blocos de 2 horas até 10, uma aprovação no começo, merge só do usuário, travas por gancho | Dono | Só o texto não segurou a IA em períodos longos | [tempo](skills/tempo.md) | Aceita |
| 25/12/2026 | Skill `analise` para qualquer projeto, com ou sem a Forja, pronto ou em andamento, com mapa do que a Forja barra | Dono | Aprender com o que já rodou, sem depender de o diário estar ligado | [analise](skills/analise.md) | Aceita |
| 25/12/2026 | Diário da Forja em todo projeto, na `registrar-aprendizado`, valendo com o usuário junto ou com a IA sozinha | Dono | Registrar onde as skills falham sem depender de alguém chamar; a publicação continua com aprovação | [registrar-aprendizado](skills/registrar-aprendizado.md) | Aceita |
| 26/12/2026 | Tecnologia difícil de trocar só entra na RFC com resposta do usuário ou delegação dita por ele | Usuário | Escolhas da IA apareceram no registro como se fossem dele | [#26](https://github.com/MathSMB/forja/issues/26) | Aceita |
| 26/12/2026 | Registro de regras de negócio em skill própria, `regras-de-negocio`, fora da `registrar-aprendizado` | Usuário | Uma cuida do projeto; a outra, só do que a Forja aprende sobre si | [#28](https://github.com/MathSMB/forja/issues/28) | Aceita |
| 26/12/2026 | A `tempo` recusa RFC em vigor sem escolhas técnicas respondidas; as antigas podem ser confirmadas de uma vez | Usuário | Só avisar repetiria o erro | [#27](https://github.com/MathSMB/forja/issues/27) | Aceita |
| 26/12/2026 | Regra de negócio fora do documento gera aviso no PR, não bloqueio | Usuário | Bloquear cedo leva a registro feito só para passar | [#30](https://github.com/MathSMB/forja/issues/30) | Aceita |
| 26/12/2026 | O usuário confirma as regras criadas pela IA no fim de cada bloco da `tempo` e, fora dela, ao abrir o PR | Usuário | Regra da IA não pode valer sem ele saber | [#31](https://github.com/MathSMB/forja/issues/31) | Aceita |
