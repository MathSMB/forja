# Como montar a lista de risco

A lista (`quality/risk-paths.json`) diz o nível de cada pasta. O robô de merge usa essa lista para
decidir: baixo e médio risco entram sozinhos, alto risco espera um humano. Ninguém lê o código para
decidir o risco: é a lista que decide, sempre do mesmo jeito.

## A pergunta para cada pasta

"Se um código errado entrar aqui, o que acontece?"

| Se a resposta envolve... | Nível |
| --- | --- |
| Dinheiro (pagamento, cobrança, preço, saldo, comissão) | Alto |
| Dado pessoal ou senha (CPF, e-mail, telefone, endereço, saúde) | Alto |
| Quem pode acessar o quê (login, permissões, papéis) | Alto |
| Algo difícil de desfazer (migração de banco, infraestrutura, deploy) | Alto |
| As regras que julgam o código (o gate, testes protegidos, dependências) | Alto |
| Regra de negócio ou contrato de API usado por outros | Médio |
| Só fica feio ou se resolve com um revert simples (tela, texto, documentação) | Baixo |

## Regras do robô

1. O PR fica com o nível do arquivo mais arriscado. Noventa e nove arquivos de baixo risco e um de
   alto: o PR é alto.
2. Pasta que não está na lista conta como médio. Na dúvida, sobe.
3. PR de baixo risco com mais linhas que `limiteLinhas` sobe para médio.
4. Pastas em `apenasAdicao` (como `tests/regression/`): criar arquivo novo é baixo risco;
   alterar ou apagar um existente é alto.

5. `excecoes`: arquivo que pode ser **alterado** como baixo risco dentro de uma pasta de nível maior.
   Já vem com `openspec/changes/*/tasks.md`: marcar uma tarefa pronta não muda o contrato. O resto de
   `openspec/` é alto, porque o contrato só muda com você aprovando.

6. `precisaHumano`: tira o PR do merge automático, seja qual for o risco, com a label `precisa-humano`.
   `arquivoNovo` são as pastas em que **criar** arquivo pede o seu olho (os componentes do design system);
   `qualquerMudanca`, as que pedem em qualquer mudança (`design/referencia/`, a imagem aprovada das telas).

7. **Telas comparadas** (skill `gravar-demo`): tela diferente da referência acima do limite deixa o check
   `comparar-telas` vermelho, e o robô não faz o merge. Trocar a referência em `design/referencia/` cai na
   regra 6. O merge feito por você é a aprovação.

## Cuidados

- **Código compartilhado fica no nível do mais sensível que o usa.** Se o financeiro importa
  `src/utils/calculos.ts`, essa pasta é alto. Para descobrir, procure quem importa cada pasta
  sensível (`git grep -l "from '.*utils/calculos"`).
- **Item que termina com `/` casa com a pasta inteira**; os outros casam com o caminho exato.
- **A ordem é por nível, não por especificidade.** O classificador testa alto, depois médio, depois
  baixo. Se `src/app/` está em médio, `src/app/globals.css` em baixo nunca vai casar. Para um
  arquivo ficar abaixo da pasta dele, a pasta não pode estar num nível mais alto.
- **Seja específico.** `src/` inteiro como médio esconde as áreas realmente sensíveis.
- **Os caminhos do próprio gate ficam sempre em alto**: `.github/`, `.claude/`, `quality/`,
  testes protegidos, arquivos de dependência, configs de lint e de mutação, `CLAUDE.md`,
  `REVIEW.md`. Eles já estão no modelo; não remova.

## Exemplo (ERP)

| Pasta | Nível | Motivo |
| --- | --- | --- |
| `src/auth/` | Alto | Login e permissões |
| `src/financeiro/` | Alto | Dinheiro |
| `src/pacientes/` | Alto | Dados pessoais e de saúde |
| `src/utils/calculos.ts` | Alto | Usado pelo financeiro |
| `migrations/` | Alto | Banco de dados, difícil de desfazer |
| `src/api/` | Médio | Contrato com quem consome a API |
| `src/regras/` | Médio | Regra de negócio |
| `src/components/` | Baixo | Visual |
| `src/components/ui/` (design system) | Baixo para mudar; componente novo espera você | Evita componente repetido |
| `design/tokens.json` | Médio | Muda a cara de todas as telas |
| `docs/` | Baixo | Documentação |

## Como a lista evolui

- Toda segunda, a amostragem sorteia PRs de médio risco para revisão humana. Se aparecer
  problema, a pasta sobe de nível.
- Depois de um incidente com um PR auto-mergeado, a pasta sobe de nível e o bug ganha teste em
  `tests/regression/`.
- Depois de algumas semanas sem problema na amostragem, uma área pode descer de médio para baixo.
- Toda mudança na lista é um PR que mexe em `quality/`, então passa por revisão humana.
