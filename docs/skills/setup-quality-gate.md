# setup-quality-gate

> Instala o quality gate num repositório: junta as verificações do PR, decide se ele passa, e um robô faz o merge conforme o risco. Só o alto risco espera você.

| | |
| --- | --- |
| Bloco | 1 · Quality gate |
| Como chamar | `/setup-quality-gate` (também para atualizar um gate já instalado) |
| Onde roda | Na conversa, para instalar; depois, tudo roda no GitHub Actions |
| Usa IA no CI? | Na conferência de intenção (PR que cita RFC/ADR) e no avaliador do contrato (PR que cita uma spec) |
| Arquivos | [`skills/setup-quality-gate/`](../../skills/setup-quality-gate/) |

## Para que serve

Quando a IA escreve muito código, ninguém consegue ler tudo. Em vez de ler linha por linha, o gate
cria um ambiente onde código ruim não entra, e você só lê o que é arriscado. A regra de ouro:
**a IA só escreve; quem julga e quem decide o merge são scripts**, que respondem sempre igual e não
podem ser convencidos.

## Quando usar

- Num projeto novo ou existente, no GitHub, em que a IA abre PRs.
- Para atualizar um gate antigo para os modelos novos (modo atualização).

**Quando não usar:** você só quer cobrar testes ou só segurança, sem merge automático. Use
[`testes`](testes.md) ou [`seguranca`](seguranca.md) sozinhas.

## Como funciona

O fluxo de um PR depois de instalado:

```text
Agente abre o PR (o guard impede que ele mexa nas regras)
      ▼
Verificações: estática + testes (skill testes) + segurança (skill seguranca) + intenção (RFC/ADR, regra de arquitetura e migração de banco)
              + contrato (outra IA, só leitura, confere cada cenário da spec)
      ▼
Job decisao: junta tudo e roda a catraca (nenhuma métrica pode piorar)
      ├── vermelho → babysit-pr corrige, até 3 rodadas → senão, label precisa-humano
      ▼ verde
Robô de merge (script, sem IA) consulta a lista de risco
      ├── baixo → merge
      ├── médio → merge + label risco-medio (entra no sorteio de segunda)
      ├── componente novo no design system → label precisa-humano e espera você
      └── alto  → comenta "aguardando revisão humana" e espera você
      (com mergeSempreHumano: true, espera você em todos)
```

A instalação, em 9 passos:

1. **Pré-condições:** git, GitHub, `gh` logado, Node 18+, árvore limpa, plano do GitHub.
2. **Análise** sem perguntar: stack, comandos, testes, pastas, áreas sensíveis prováveis (auth,
   pagamento, CPF, migrações), rotas da API, CI existente.
3. **Entrevista**, só do que o código não diz, sempre com proposta pronta, até 3 rodadas. Inclui
   a pergunta "qual promessa o produto nunca pode quebrar?", que vira checagem automática.
4. **Proposta:** lista de risco (pasta, nível, motivo), parâmetros (padrão: 400 linhas por arquivo,
   80% de cobertura nas linhas novas, 60% de mutantes mortos, PR de baixo risco até 300 linhas) e
   o plano de arquivos. Espera a sua aprovação.
5. **Instalação** na branch `chore/quality-gate`, junto com `testes` e `seguranca`.
6. **Validação local:** cria o baseline da catraca e testa o classificador de risco, o guard e o
   leitor do campo `RFC/ADR:`.
7. **Labels e PR.** O PR de instalação é alto risco: você revisa e faz o merge.
8. **Checklist** do que é com você depois do merge.
9. **Relatório** e a pergunta do hábito: "algo aqui aconteceria em outro projeto?"

**O avaliador do contrato** não escreveu o código e não pode mudar nada: marca cada cenário da spec como
cumprido, faltando ou contrariado, com o arquivo e o teste que provam. Quem reprova é um script, e
cenário sem parecer reprova. O `babysit-pr` corrige e o avaliador confere de novo, até o limite de rodadas.

**Regra de arquitetura:** a ADR diz "a tela não acessa o banco direto"; com a regra em `docs/adr/regras.json`, o PR que faz isso
reprova e aponta a ADR. O que já furava antes não trava, só o que é novo. Lê JavaScript, TypeScript, Java, Kotlin, Python e Go (em C# e
PHP, só pacote). Ele vê o import escrito no arquivo, não o caminho indireto. Quem escreve a regra com você é a [`rfc`](rfc.md).

**Migração de banco:** um script lê as migrações novas do PR, sem IA. Em SQL, reprova o que apaga ou renomeia tabela e coluna, troca
tipo, cria coluna obrigatória sem valor padrão, ou apaga e muda todas as linhas; e também quem mexe em migração que já está na
principal. Em código (Rails, Django, Alembic, Laravel, Knex), só avisa. É de propósito? A linha `Migração: <por que é seguro>` na
descrição do PR libera, e o merge é seu: migração é sempre risco alto. Ele não abre o banco: não sabe se a coluna está vazia.

**Contra prompt injection:** a descrição do PR entra para a IA cercada como dado não confiável, os
jobs de IA não têm escrita no código nem rede, e o `CLAUDE.md` ganha uma régua de autonomia (faz
sozinho, para e chama, proibido). O guard lê o comando como texto: barra o caso comum, não quem
programa a fuga. Por isso a trava forte é a IA do CI rodar sem segredo ao alcance e sem escrita.

## Exemplo

```text
Você: /setup-quality-gate
IA:   Achei: Node 22 + pnpm, Vitest com 212 testes, rotas em src/api, pastas sensíveis
      prováveis src/auth e src/pagamentos.
      P1 · Alguma rota é pública de propósito? ➡️ Proponho só /health e /login...
      (...)
      Lista de risco: alto = src/auth, src/pagamentos, migrations/; médio = src/api; baixo = o resto.
      Aprova?
Você: aprova
IA:   PR #18 aberto (alto risco, é seu). Baseline: cobertura 71%, 0 duplicação nova...
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/quality-gate.yml` | Estática, intenção e o job `decisao`; chama `testes.yml` e `seguranca.yml` |
| `.github/workflows/auto-merge.yml` | Robô de merge por risco |
| `.github/workflows/amostragem-semanal.yml` | Toda segunda sorteia PRs de médio risco para você revisar |
| `.github/workflows/resumo-rfc-adr.yml` | Resume em uma tela um RFC/ADR novo ou alterado |
| `.github/pull_request_template.md` | Primeira linha `RFC/ADR:`, segunda `Spec:` |
| `quality/` | Config, lista de risco, classificador, catraca, coletor de métricas, baseline |
| `.claude/hooks/guard.mjs` + `.claude/settings.json` | Trava o agente: não mexe nas regras, não faz merge, não lê `.env`, não manda dado para domínio fora da lista. A trava contra comando que apaga sem volta vem na instalação da Forja ([registrar-aprendizado](registrar-aprendizado.md)) |
| `.claude/skills/conferir-adr/`, `avaliar-contrato/`, `resumo-adr/` | Skills que rodam no CI (veja o [índice](../README.md#skills-que-vão-para-o-projeto)) |
| `CLAUDE.md` (bloco anexado), `REVIEW.md` | Regras para o agente e para o revisor |

## O que precisa de você

1. Revisar e fazer o merge do PR de instalação.
2. Ligar "Automatically delete head branches" e reiniciar o Claude Code aprovando os hooks (`/hooks`).
3. Rodar os PRs de teste de `references/testes-do-gate.md` e ver cada um ser barrado.
4. Toda segunda, revisar a amostra sorteada.
5. Para a intenção: secret `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN` e a Claude GitHub App.
6. Em plano pago do GitHub: deixar o check `decisao` obrigatório e criar o `CODEOWNERS`.

## Conversa com outras skills

- [`testes`](testes.md) e [`seguranca`](seguranca.md): as verificações que o gate chama.
- [`babysit-pr`](babysit-pr.md): corrige o PR até ficar verde.
- [`registrar-aprendizado`](registrar-aprendizado.md): leva o que o gate errou para o projeto ou para a Forja.
- [`design`](design.md): cria os tokens. Com um design system no projeto, o gate cobra o uso dos componentes e tokens, e componente novo espera você.
- [`issue-para-pr`](issue-para-pr.md): abre os PRs a partir de issues; quem julga e decide continua sendo o gate.
- [`rfc`](rfc.md): o PR que cita `RFC-NNNN` é conferido contra o documento.
- [`spec`](spec.md): o PR cita a spec no campo `Spec:`; o gate confere se ela existe e está completa.
- [`observabilidade`](observabilidade.md): só lê os rastros do gate (labels, execuções, merges) e mostra no painel.
- [`release`](release.md): o PR de release passa pelo gate como qualquer PR.

## Para saber mais

- [`SKILL.md`](../../skills/setup-quality-gate/SKILL.md): o roteiro completo de instalação.
- [`docs/quality-gate/RELATORIO.md`](../quality-gate/RELATORIO.md): cada peça do gate explicada a fundo (catraca, robô, guard, custos, o que pega e o que não pega).
