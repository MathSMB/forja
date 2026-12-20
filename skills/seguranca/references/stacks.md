# Ferramentas de segurança por stack

Os modelos são para Node/TypeScript. Em outra stack, mantenha o mesmo job (`seguranca`) e os mesmos
nomes de passo. Troque só os comandos.

Antes de usar qualquer ferramenta abaixo, confira na documentação dela o comando atual: versões
mudam. Rode localmente antes de colocar no workflow.

## Node / TypeScript (modelo padrão)

| Camada | Ferramenta | Comando típico |
| --- | --- | --- |
| Segredos | Gitleaks | `gitleaks/gitleaks-action@v2` |
| Dependências | npm audit | `npm audit --audit-level=critical` (alta só avisa) |
| Análise estática | Semgrep | `--config p/typescript --config p/javascript --config p/nodejs` |
| Autorização | Jest ou Vitest + supertest | `npx jest tests/authz` |

Com pnpm: `pnpm audit --audit-level critical`. Com yarn: `yarn npm audit --severity critical`.

## Java (Maven ou Gradle)

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Dependências | OWASP Dependency-Check | Falhar a partir de nota alta (por exemplo CVSS 9) |
| Análise estática | Semgrep | `--config p/java` (e `p/spring` se usar Spring) |
| Autorização | Teste com MockMvc ou WebTestClient | Liste os endpoints pelo `RequestMappingHandlerMapping` |

## Python

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Dependências | pip-audit | |
| Análise estática | Semgrep e Bandit | `--config p/python` |
| Autorização | Teste com o cliente de teste do framework | FastAPI: `app.routes`; Django: `get_resolver()` |

O Gitleaks é o mesmo em qualquer stack.

## Outras stacks

Para cada camada, uma ferramenta que gere relatório legível por máquina. Se uma camada não tiver
ferramenta boa na stack, deixe o passo avisando e registre no relatório final.
