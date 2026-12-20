# Testes de regressão

Cada bug corrigido ganha um teste aqui, que falharia sem a correção.
Assim o mesmo bug nunca volta, mesmo que o código seja reescrito.

Regras:
- Um arquivo por bug, com o nome do problema: `desconto-negativo.test.ts`, `login-sem-email.test.ts`.
- No topo do arquivo, um comentário com o que acontecia e o número do PR ou issue.
- O agente pode criar arquivo novo nesta pasta, mas não pode alterar nem apagar os que já existem.
- PR com a label `bug` sem arquivo novo aqui é reprovado pelo workflow `testes`.
