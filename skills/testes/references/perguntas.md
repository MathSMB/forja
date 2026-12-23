# Perguntas sobre testes

Use só as que a análise do projeto não respondeu. Em cada uma, traga uma proposta pronta e o motivo
em uma frase. Dentro do gate, elas entram na rodada de testes da entrevista dele.

1. **Quais são os fluxos principais que não podem quebrar?**
   Até 5. Viram os primeiros testes de ponta a ponta. Proponha a partir das rotas e telas encontradas.
2. **O mínimo de 80% de cobertura nas linhas novas serve?**
   Projeto muito no começo ou cheio de código de tela pode começar com 70%.
3. **O mínimo de 60% de mutantes mortos serve?**
   Barra teste que não verifica nada sem travar o começo. Suba depois que o time se acostumar.
4. **Quer começar os testes de ponta a ponta agora ou depois?**
   Eles pedem mais trabalho e atenção humana. Se for depois, o job `e2e` fica instalado só avisando.
5. **Prefere instalar as ferramentas de teste (Stryker, provedor de cobertura) no projeto ou só no CI?**
   Padrão: no projeto, para o agente rodar localmente. Só no CI quando o usuário não quer mexer no
   `package.json` ou no lockfile.

6. **Abrir issue de teste instável a partir de quantas repetições?**
   Padrão: quando o mesmo teste falhar e passar sem mudança no código em 2 commits nos últimos 14
   dias. Uma vez só pode ser acaso; duas já pedem atenção.

7. **Existe algo que não pode ficar mais lento (uma conta pesada, uma busca, uma rota de API)?**
   Padrão: deixar a comparação de desempenho desligada. Se existir, proponha de 1 a 5 benchmarks do que já
   pesa e o limite de 20% no P99. Como ligar: `desempenho.md`.

## Quando o usuário não souber responder

Use os valores padrão (80%, 60% e 2 repetições em 14 dias), deixe o e2e só avisando e o desempenho desligado, e registre no relatório final.
