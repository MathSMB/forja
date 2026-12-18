# Perguntas sobre segurança

Use só as que a análise do projeto não respondeu. Em cada uma, traga uma proposta pronta e o motivo
em uma frase. Dentro do gate, elas entram na entrevista dele.

1. **Quais rotas da API são públicas de propósito?**
   Proponha a lista a partir do código (login, cadastro, health check). Todo o resto vai exigir
   login no teste de autorização.
2. **Os achados que já existem (audit, Semgrep, Gitleaks) ficam para depois?**
   Padrão: o Semgrep só cobra achado novo, então o antigo não trava. Vulnerabilidade crítica de
   dependência e segredo no código precisam ser resolvidos antes, senão todo PR é barrado.
3. **Quer ligar a revisão de segurança por IA no CI?**
   Ela usa a chave de API da Anthropic do usuário e tem custo por PR. Padrão: deixar desligada e
   ligar depois.
4. **Estes pacotes com script de instalação são esperados?**
   Mostre os que o projeto já usa (`hasInstallScript` no lockfile). Os confirmados vão para
   `.github/seguranca/pacotes-permitidos.json`; o resto reprova quando entrar.
5. **Três dias de espera para versão nova de pacote serve?**
   Padrão: 3 dias no CI e no Dependabot. Projeto que precisa de correção urgente pode baixar para 1.
6. **O repositório é de uma organização?**
   Se sim, o Gitleaks pede uma licença gratuita (secret `GITLEAKS_LICENSE`).

## Quando o usuário não souber responder

Escolha o lado mais seguro e registre no relatório final: rota em dúvida fica protegida; revisão por
IA fica desligada.
