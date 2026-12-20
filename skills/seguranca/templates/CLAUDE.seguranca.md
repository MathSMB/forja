## Segurança deste projeto

Este bloco foi adicionado pela skill seguranca. Siga estas regras em toda tarefa.

- Nunca escreva senha, chave de API ou token no código. Use variável de ambiente. O Gitleaks reprova.
- Rota nova da API exige login por padrão. Se ela precisar ser pública, diga no PR: só um humano pode incluí-la na lista de rotas públicas (`tests/authz/`).
- Nenhuma entrada do usuário vai direto para SQL, HTML, comando de sistema ou caminho de arquivo. O Semgrep reprova os padrões comuns.
- Não adicione nem atualize dependência sem explicar no PR. Vulnerabilidade crítica em dependência reprova.
- Se o CI achar um segredo, não basta tirar do código: avise o usuário para trocar a credencial.
