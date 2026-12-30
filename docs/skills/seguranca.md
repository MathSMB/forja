# seguranca

> Instala no repositório um workflow que reprova o PR com segredo, `.env` no git, pacote malicioso, dependência crítica, padrão perigoso novo, workflow do GitHub inseguro ou rota sem login.

| | |
| --- | --- |
| Bloco | 1 · Quality gate (funciona sozinha também) |
| Como chamar | "configura a segurança no CI", ou pela `setup-quality-gate` |
| Onde roda | Na conversa, para instalar; depois, no GitHub Actions |
| Usa IA no CI? | Só na revisão de segurança por IA, opcional e desligada por padrão |
| Arquivos | [`skills/seguranca/`](../../skills/seguranca/) |

## Para que serve

A maior parte dos problemas de segurança entra sem ninguém perceber: uma chave colada no código,
um pacote adulterado, uma rota nova esquecida sem login. A skill põe uma checagem automática para
cada um, olhando só o que o PR mudou, para não travar projeto antigo.

## Quando usar

- **Sozinha:** projeto sem quality gate que quer cobrar segurança no PR.
- **Dentro do gate:** chamada pela `setup-quality-gate`.

## Como funciona

| Grupo | Verificações | Reprova quando |
| --- | --- | --- |
| 1. Segredos | `.env` fora do git, Gitleaks | Achar `.env` (o `.env.exemplo` pode) ou um segredo |
| 2. Cadeia de pacotes (npm, Maven e Gradle, em qualquer pasta) | `npm ci --ignore-scripts`, lockfile-lint, `npm audit signatures`, OSV-Scanner, `pacotes-novos.mjs`, `npm audit`, Dependabot | Lockfile divergente ou fora do registro, pacote adulterado ou malicioso, pacote novo com script de instalação ou publicado há menos de 3 dias, vulnerabilidade crítica |
| 3. Código | Semgrep | Achado **novo** em relação à principal |
| 4. Workflows do GitHub | zizmor | Achado alto num workflow que o PR criou ou mudou |
| Workflows com IA | Revisão contra prompt injection, na instalação | Não reprova: a skill mostra o que corrigir |
| 5. Acesso | Teste de autorização | Rota responde sem token |

Os próprios workflows instalados seguem as regras: actions fixadas por SHA, permissões mínimas
por job e `persist-credentials: false`. A skill também diz o que fazer quando o Gitleaks acha um
segredo (trocar a chave antes de limpar o histórico) e quando aparece pacote malicioso.

## Exemplo

```text
PR #63 "feat: upload de avatar"
  ✗ pacotes-novos: "img-reszie" tem script de postinstall e foi publicado há 1 dia
    (aviso: nome a uma letra de "img-resize", que o projeto já usa)
  ✗ autorizacao: POST /api/avatar respondeu 200 sem token
→ o agente troca o pacote e protege a rota; o PR fica verde.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/seguranca.yml` | Todas as verificações acima |
| `.github/seguranca/pacotes-novos.mjs`, `pacotes-permitidos.json` | Checagem de pacote novo e a lista de quem pode ter script de instalação |
| `.github/dependabot.yml` | Atualiza actions e pacotes, esperando alguns dias depois de cada versão |
| `tests/authz/rotas-protegidas.test.ts` | Teste de que toda rota exige login |
| `CLAUDE.md` (bloco anexado) | Regras de segurança para o agente |

## O que precisa de você

Dizer quais rotas são públicas de propósito. Se o dono do repo for uma organização, criar o secret
`GITLEAKS_LICENSE` (gratuito).

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): chama o `seguranca.yml` por `workflow_call` e decide.
- [`testes`](testes.md): a outra verificação do gate.

## Para saber mais

- [`SKILL.md`](../../skills/seguranca/SKILL.md)
- [Relatório do gate, seção 7](../quality-gate/RELATORIO.md#7-skill-seguranca-camada-de-segurança)
