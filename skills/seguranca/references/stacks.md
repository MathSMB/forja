# Ferramentas de segurança por stack

O workflow serve para npm e Java, na raiz ou em várias pastas, e para os dois juntos: `pacotes.mjs` acha as pastas, e
passo sem o que conferir é pulado. Em outra stack, mantenha o job (`seguranca`) e os nomes de passo, e troque os comandos.

Antes de usar qualquer ferramenta abaixo, confira na documentação dela o comando atual: versões
mudam. Rode localmente antes de colocar no workflow.

## Node / TypeScript (modelo padrão)

| Camada | Ferramenta | Comando típico |
| --- | --- | --- |
| `.env` | `git ls-files` + `git check-ignore` | Passo próprio no workflow |
| Segredos | Gitleaks | `gitleaks/gitleaks-action` fixada por SHA |
| Instalação | npm | `npm ci --ignore-scripts` |
| Lockfile | lockfile-lint | `npx lockfile-lint --path package-lock.json --type npm --allowed-hosts npm --validate-https --validate-integrity` |
| Procedência | npm | `npm audit signatures` |
| Pacote malicioso | OSV-Scanner | `osv-scanner scan source --lockfile package-lock.json --format json` e filtrar ids `MAL-` |
| Pacotes novos | `pacotes-novos.mjs` | Lê o `package-lock.json` (v2 ou v3) |
| Dependências | npm audit | `npm audit --audit-level=critical` (alta só avisa) |
| Workflows | zizmor | `pipx run zizmor --min-severity high <arquivos>` |
| Análise estática | Semgrep | `--config p/typescript --config p/javascript --config p/nodejs` |
| Autorização | Jest ou Vitest + supertest | `npx jest tests/authz` |

Com pnpm: `pnpm audit --audit-level critical`; `pnpm install --frozen-lockfile --ignore-scripts`;
lockfile-lint não lê `pnpm-lock.yaml`, mas o OSV-Scanner lê. No pnpm 10, os scripts de instalação
já vêm bloqueados e só rodam os pacotes de `onlyBuiltDependencies`, e `minimumReleaseAge` faz a
espera de versão nova no próprio pnpm: use os dois e adapte o `pacotes-novos.mjs` para ler o
lockfile do pnpm ou deixe o passo só avisando.

Com yarn: `yarn npm audit --severity critical`; `lockfile-lint --type yarn`.

## Java (Maven ou Gradle)

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Dependências | OSV-Scanner, já no workflow | Lê `pom.xml` e `gradle.lockfile`. Nota 9 ou mais reprova; 7 ou mais avisa |
| Gradle | Dependency locking | `dependencyLocking { lockAllConfigurations() }` e `./gradlew dependencies --write-locks`. Sem o `gradle.lockfile`, nada é conferido, e o CI avisa |
| Pacotes novos no PR | Ainda não há | Maven Central não tem script de instalação; confira o nome do pacote na revisão |
| Análise estática | Semgrep | `--config p/java` (e `p/spring` se usar Spring) |
| Autorização | Teste com MockMvc ou WebTestClient | Liste os endpoints pelo `RequestMappingHandlerMapping` |

## Python

| Camada | Ferramenta | Observação |
| --- | --- | --- |
| Dependências | pip-audit | |
| Análise estática | Semgrep e Bandit | `--config p/python` |
| Autorização | Teste com o cliente de teste do framework | FastAPI: `app.routes`; Django: `get_resolver()` |

O Gitleaks, a checagem do `.env`, o zizmor e o OSV-Scanner (lê `pom.xml`, `gradle.lockfile`,
`requirements.txt`, `poetry.lock`, `uv.lock`) são os mesmos em qualquer stack.

## Outras stacks

Para cada camada, uma ferramenta que gere relatório legível por máquina. Se uma camada não tiver
ferramenta boa na stack, deixe o passo avisando e registre no relatório final.
