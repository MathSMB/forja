## Testes deste projeto

Este bloco foi adicionado pela skill testes. Siga estas regras em toda tarefa.

- Todo código novo vem com teste no mesmo PR. O workflow `testes` reprova se menos de __DIFF_COVERAGE_MIN__% das linhas novas estiverem cobertas.
- Teste precisa verificar resultado. Teste que só chama a função é reprovado pelos testes de mutação.
- Toda correção de bug ganha um teste novo numa pasta `regression/` que falharia sem a correção. Marque o PR com a label `bug`.
- Não altere nem apague testes de regressão existentes. Criar teste novo pode.
- Nunca pule, desligue ou enfraqueça teste (`.skip`, `.only`, asserção removida) para o CI passar.
- Rode os testes localmente antes de abrir o PR.
- Issue com a label `teste-instavel` é um teste que falha e passa sem mudança no código. Corrija a causa (horário, ordem, estado compartilhado, rede, espera fixa); não pule o teste nem aumente o retry para esconder a falha.
