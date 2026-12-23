# testes

> Instala no repositório um workflow que cobra, em todo PR, que o código novo chegue testado, e que abre issue para teste instável.

| | |
| --- | --- |
| Bloco | 1 · Quality gate (funciona sozinha também) |
| Como chamar | "configura os testes no CI", ou pela `setup-quality-gate` |
| Onde roda | Na conversa, para instalar; depois, no GitHub Actions |
| Usa IA no CI? | Não |
| Arquivos | [`skills/testes/`](../../skills/testes/) |

## Para que serve

Rodar os testes é o workflow; escrever os testes é o agente. A skill garante que o PR não entra se
o código novo não tem teste, se o teste não confere nada de verdade, se o bug corrigido não ganhou
teste de regressão ou se o fluxo principal quebrou.

## Quando usar

- **Sozinha:** projeto sem quality gate que só quer cobrar testes no PR.
- **Dentro do gate:** a `setup-quality-gate` chama esta skill e o workflow vira uma peça do gate.

## Como funciona

| Regra | O que força | Ferramenta (Node) |
| --- | --- | --- |
| Testes com cobertura | A suíte passa e gera relatório | Jest ou Vitest |
| Cobertura das linhas novas ≥ 80% | Código novo sem teste reprova | diff-cover |
| PR com label `bug` traz teste em `regression/` | Todo bug corrigido vira teste | `git diff` |
| Mutação nos arquivos alterados ≥ 60% | Teste que não confere nada reprova | Stryker |
| Fluxos principais de ponta a ponta | Quebra do que importa reprova | Playwright |
| P99 até 20% pior (opcional, vem desligado) | PR que deixa o código lento reprova | vitest bench, JMH ou k6 |

**Teste tautológico** (passaria sem o código: só confere mock, ou o valor que ele mesmo pôs) é proibido
nas regras do agente e barrado pela mutação.

Todas as checagens rodam mesmo quando uma falha, para quem corrige ver tudo de uma vez.

**Testes instáveis** (falham e passam sem mudança no código) não barram o PR:

```text
cada execução grava o JUnit → workflow diário junta por commit → mesmo commit com falha e acerto = episódio
→ episódios em 2+ commits em 14 dias → issue "teste-instavel" (atualiza ou reabre se já existir)
```

**Desempenho** (opcional). P50 é o tempo de que metade das chamadas não passa; P99, o que só 1% ultrapassa:

```text
mesmo runner, mesmos dados → mede principal e PR, 5 vezes alternadas → compara as medianas
→ comentário no PR com P50, P90 e P99 dos dois → P99 pior que o limite? reprova e não há merge automático
```

Liga em `desempenho.ativo`, no `quality/gate.config.json`; o limite é `limiteP99Pct`, e cada benchmark pode ter o
seu. Benchmark apagado também reprova. Só vale a pena onde a velocidade importa:
[como ligar](../../skills/testes/references/desempenho.md).

Passos da instalação: analisar os testes do projeto, perguntar o que o código não diz (mínimos,
fluxos de ponta a ponta), propor (sozinha), instalar, validar localmente e abrir o PR.

## Exemplo

```text
PR #51 "fix: total errado no carrinho" com label bug
  ✗ regressao: nenhum teste novo em tests/regression/
  ✓ cobertura das linhas novas: 92%
  ✗ mutacao: 41% dos mutantes mortos em src/carrinho.ts (mínimo 60%)
→ o agente adiciona o teste de regressão e fortalece as asserções; o PR fica verde.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/testes.yml` | Testes, cobertura nova, regressão, mutação, ponta a ponta |
| `.github/workflows/testes-instaveis.yml` + `.github/scripts/testes-instaveis.mjs` | Detecção diária de teste instável |
| `.github/scripts/desempenho.mjs` | Compara o tempo do PR com o da principal (desligado até você ligar) |
| `stryker.config.mjs` | Configuração dos testes de mutação |
| `tests/regression/README.md` | Onde ficam os testes de bug |
| `CLAUDE.md` (bloco anexado) | Regras de teste para o agente |

## O que precisa de você

Aprovar as dependências de desenvolvimento novas (diff-cover, Stryker, Playwright) e revisar o PR.

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): chama o `testes.yml` por `workflow_call` e decide.
- [`seguranca`](seguranca.md): o teste de autorização (toda rota exige login) é dela.
- [`observabilidade`](observabilidade.md): sem o gate, o painel pode ler os workflows `testes` e `seguranca` direto.

## Para saber mais

- [`SKILL.md`](../../skills/testes/SKILL.md)
- [Relatório do gate, seção 6](../quality-gate/RELATORIO.md#6-skill-testes-regras-de-teste)
