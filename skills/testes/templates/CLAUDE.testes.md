## Testes deste projeto

Este bloco foi adicionado pela skill testes. Siga estas regras em toda tarefa.

- Todo código novo vem com teste no mesmo PR. O workflow `testes` reprova se menos de __DIFF_COVERAGE_MIN__% das linhas novas estiverem cobertas.
- Teste precisa verificar resultado. Teste que só chama a função é reprovado pelos testes de mutação.
- **Teste tautológico é proibido.** É o que passaria sem o código. Exemplos: conferir só que um mock foi chamado; conferir o valor que o próprio teste acabou de pôr; repetir no teste a conta do código; `expect(true)`; `toBeDefined()` como única conferência. Escreva o teste, veja falhar pelo motivo certo, e só então o código.
- Mock só na borda do sistema (rede, relógio, pagamento). O que está sendo testado roda de verdade.
- Se há spec, cada cenário vira um teste com o nome do cenário, que confere o `THEN` com os valores do contrato.
- Toda correção de bug ganha um teste novo numa pasta `regression/` que falharia sem a correção. Marque o PR com a label `bug`.
- Não altere nem apague testes de regressão existentes. Criar teste novo pode.
- Nunca pule, desligue ou enfraqueça teste (`.skip`, `.only`, asserção removida) para o CI passar.
- Rode os testes localmente antes de abrir o PR.
- Issue com a label `teste-instavel` é um teste que falha e passa sem mudança no código. Corrija a causa (horário, ordem, estado compartilhado, rede, espera fixa); não pule o teste nem aumente o retry para esconder a falha.
