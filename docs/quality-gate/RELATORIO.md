# Relatório: funcionalidades do quality gate (bloco 1 da Forja)

> Este relatório veio do antigo repositório `quality-gate-skill`, que agora mora dentro da Forja.
> Os caminhos `skills/...` citados aqui são os da Forja.

Este relatório explica cada peça do sistema: o que faz, como faz, onde fica e o que fazer quando
ela barra um PR. Foi escrito para ser lido por alguém júnior, sem precisar abrir o código.

## Sumário

1. [A ideia em uma página](#1-a-ideia-em-uma-página)
2. [Skill setup-quality-gate](#2-skill-setup-quality-gate)
3. [Skill babysit-pr](#3-skill-babysit-pr)
4. [O quality gate (workflow quality-gate)](#4-o-quality-gate-workflow-quality-gate)
5. [A catraca](#5-a-catraca)
6. [Skill testes: regras de teste](#6-skill-testes-regras-de-teste)
7. [Skill seguranca: camada de segurança](#7-skill-seguranca-camada-de-segurança)
8. [Lista de risco e classificador](#8-lista-de-risco-e-classificador)
9. [Robô de merge](#9-robô-de-merge)
10. [Amostragem semanal](#10-amostragem-semanal)
11. [Guard: a trava do agente](#11-guard-a-trava-do-agente)
12. [Regras para o agente e para o revisor](#12-regras-para-o-agente-e-para-o-revisor)
13. [Plano gratuito e plano pago do GitHub](#13-plano-gratuito-e-plano-pago-do-github)
14. [Custos](#14-custos)
15. [O que o gate pega e o que não pega](#15-o-que-o-gate-pega-e-o-que-não-pega)
16. [Manutenção e o hábito de aprender](#16-manutenção-e-o-hábito-de-aprender)
17. [Glossário](#17-glossário)
18. [O que foi testado e o que falta testar](#18-o-que-foi-testado-e-o-que-falta-testar)
19. [Camada de intenção: o PR seguiu o RFC/ADR?](#19-camada-de-intenção-o-pr-seguiu-o-rfcadr)

---

## 1. A ideia em uma página

Quando a IA escreve muito código, ninguém consegue ler tudo. Em vez de ler linha por linha, a gente
cria um ambiente onde código ruim não consegue entrar, e só lê o que é arriscado.

O fluxo de um PR:

```text
Você pede a tarefa
      │
      ▼
Agente (Claude Code, na sua máquina) escreve código + testes e abre o PR
      │   (o guard impede o agente de mexer nas regras)
      ▼
Verificações no GitHub: estática, testes (skill testes), segurança (skill seguranca)
                       + intenção (a IA confere o PR contra o RFC/ADR citado)
      │
      ▼
Quality gate junta os resultados, roda a catraca e decide (job decisao)
      │
      ├── vermelho ──► agente corrige (babysit-pr), até 3 rodadas ──► senão: precisa-humano
      │
      ▼ verde
Robô de merge consulta a lista de risco
      ├── baixo ──► merge
      ├── médio ──► merge + label risco-medio (entra no sorteio de segunda)
      └── alto ───► comenta "aguardando revisão humana" e espera você
```

A divisão de trabalho:

| Quem | Faz | Usa IA? |
| --- | --- | --- |
| Agente | Escreve código e testes, corrige o que o gate apontar | Sim |
| Verificações (`testes`, `seguranca`, estática) | Olham o código, cada uma no seu workflow ou job | Só na revisão de segurança por IA, opcional |
| Quality gate | Junta as verificações, roda a catraca e diz se o PR passa e se seguiu o RFC/ADR | Só na conferência de intenção (quando o PR cita documento) |
| Robô de merge | Decide o merge pelo risco | Não |
| Você | Revisa alto risco e a amostra semanal | — |

**Quem verifica e quem decide são peças separadas.** As skills `testes` e `seguranca` instalam
cada uma o seu workflow e funcionam sozinhas, em projeto sem gate. A `setup-quality-gate` instala o
gate, que chama esses dois workflows, junta o resultado com a estática e a intenção, e decide. Para
mudar como um teste é cobrado, mexe-se na skill `testes`; uma regra de segurança, na `seguranca`; o
que barra e o que faz merge, na `setup-quality-gate`.

A regra de ouro: **a IA só escreve; quem julga e quem decide o merge são scripts**. Script responde
sempre igual para a mesma situação e não pode ser convencido.

---

## 2. Skill setup-quality-gate

**Onde fica:** `skills/setup-quality-gate/SKILL.md`, com `references/` e `templates/` ao lado.

**O que faz:** instala o sistema inteiro num projeto, adaptado a ele. É chamada com
`/setup-quality-gate` no Claude Code, depois de `npx github:MathSMB/forja init --blocos qualidade`.

**Como faz, em 9 passos:**

| Passo | O que acontece | Muda algo no projeto? |
| --- | --- | --- |
| 1. Pré-condições | Confere git, remoto no GitHub, `gh` logado, Node, árvore limpa, plano do GitHub | Não |
| 2. Análise | Descobre stack, comandos de teste e lint, pastas, áreas sensíveis prováveis, rotas da API, CI existente | Não |
| 3. Entrevista | Pergunta o que o código não diz, sempre com uma proposta pronta (estilo "grill me") | Não |
| 4. Proposta | Mostra a lista de risco, os parâmetros e o plano de arquivos e dependências; espera sua aprovação | Não |
| 5. Instalação | Cria a branch `chore/quality-gate`, copia os modelos e troca os placeholders; roda a instalação das skills `testes` e `seguranca` na mesma branch | Sim, na branch |
| 6. Validação local | Roda lint, testes, coletor, cria o baseline, testa o classificador de risco e o guard | Gera o baseline |
| 7. Labels e PR | Cria as labels e abre o PR de instalação | Sim, no GitHub |
| 8. Checklist | Entrega o que você precisa fazer depois do merge | Não |
| 9. Relatório | Resume o que foi instalado e as decisões tomadas | Não |

**Por que tem entrevista:** cada projeto tem áreas sensíveis diferentes. A skill descobre o que der
lendo o código (por exemplo, pastas com `auth`, `payment`, `cpf`) e só pergunta o resto: quais áreas
mexem com dinheiro ou dado pessoal, quais rotas são públicas de propósito, quais fluxos não podem
quebrar. As perguntas estão em `references/perguntas.md`. No máximo 3 rodadas; o que ficar sem
resposta é decidido pelo lado mais seguro e registrado.

**Placeholders:** os modelos têm marcações como `__DEFAULT_BRANCH__` e `__TEST_COVERAGE_CMD__`.
A skill troca todas pelo valor do projeto e confere que nenhuma sobrou.

**Outras stacks:** os modelos são Node/TypeScript. Para Java e Python, `references/stacks.md` diz
qual ferramenta usar em cada camada (JaCoCo, PIT, Checkstyle, pytest-cov, mutmut, Ruff etc.). A
skill reescreve o coletor de métricas para ler os relatórios dessas ferramentas, mantendo o mesmo
formato de saída, então a catraca e o robô funcionam igual.

**Modo atualização:** se o projeto já tem o gate (`quality/gate.config.json` existe), a skill
compara os arquivos instalados com os modelos novos, mostra o que mudou e só aplica o que você
aprovar. Ela nunca sobrescreve sem perguntar o baseline, a lista de risco, o `REVIEW.md` e o bloco
do `CLAUDE.md`, porque eles guardam decisões do projeto.

**Por que o PR de instalação não é mergeado sozinho:** ele mexe em `.github/` e `quality/`, que são
alto risco. Além disso, na primeira instalação o robô de merge ainda não existe na branch principal.

---

## 3. Skill babysit-pr

**Onde fica:** `skills/babysit-pr/SKILL.md`. A setup copia para `.claude/skills/babysit-pr/`.

**O que faz:** fica de babá de um PR até ele ficar verde. Chamada com `/babysit-pr 12`.

**Como faz:**

1. Confere o estado do PR e entra na branch dele.
2. Espera o gate com `gh pr checks 12 --watch`.
3. Se falhou, lê só os logs que falharam (`gh run view --log-failed`), baixa os relatórios
   (`gh run download --name quality-reports`) e lê os comentários dos revisores.
4. Corrige, roda os testes localmente, faz commit e push na branch do PR.
5. Repete. No máximo 3 rodadas; depois disso aplica a label `precisa-humano`, comenta o que tentou
   e para.
6. Quando fica verde, diz o que o robô fez: mergeou, ou marcou `risco-alto` e está esperando você.

A skill tem uma tabela de "falha → como corrigir" para cada tipo de reprovação do gate.

**Problema do código ou do gate:** antes de corrigir, ela separa os dois. Se a falha não tem a ver
com a mudança (ferramenta quebrada, regra barrando algo correto), ela não contorna: comenta no PR,
aplica `precisa-humano` e sugere `/registrar-aprendizado` (seção 16).

**O que ela nunca faz:** merge, push na branch principal, push forçado, pular ou enfraquecer teste,
abaixar limite, adicionar dependência. Se a correção exigir uma dessas coisas, ela explica no PR e
aplica `precisa-humano`.

**Por que roda na sua máquina:** o push sai com o seu login, então o gate roda de novo sem nenhum
token especial, e o guard (seção 11) vale. A desvantagem é que só trabalha com o computador ligado.

---

## 4. O quality gate (workflow quality-gate)

**Onde fica:** `.github/workflows/quality-gate.yml` no projeto.

**Quando roda:** em todo PR para a branch principal: quando abre, quando recebe commit novo,
quando é reaberto, quando sai de rascunho e quando recebe uma label (por causa da regra do `bug`).
Se chegar um commit novo enquanto o gate roda, a execução antiga é cancelada.

**Os jobs:**

| Job | O que roda | De onde vem |
| --- | --- | --- |
| `estatica` | Tipagem, lint (relatório), duplicação (relatório), audit da ONP se houver `.spec/` | Do gate |
| `testes` | Chama `.github/workflows/testes.yml`: testes com cobertura, linhas novas, regressão, mutação, e2e | Skill `testes` (seção 6) |
| `seguranca` | Chama `.github/workflows/seguranca.yml`: Gitleaks, auditoria de pacotes, Semgrep, teste de autorização | Skill `seguranca` (seção 7) |
| `intencao` | Confere o PR contra o RFC/ADR citado | Do gate (seção 19) |
| `decisao` | Junta os relatórios de todos, roda o coletor e a catraca e diz se o PR passa | Do gate |

As verificações rodam em paralelo. O `decisao` espera todas, roda mesmo quando alguma falhou (para
mostrar tudo de uma vez) e só fica verde se todas passaram e a catraca não acusou piora. O workflow
inteiro só fica verde assim, e é esse resultado que o robô de merge olha.

`testes.yml` e `seguranca.yml` são chamados pelo gate (`workflow_call`). Quando a skill é instalada
sozinha, o mesmo arquivo tem também o gatilho `pull_request`; a instalação do gate apaga esse
gatilho, para nada rodar duas vezes.

**O que ele publica:**
- um comentário fixo no PR com a tabela de cada verificação (passou ou falhou) e a tabela da
  catraca, atualizado a cada execução;
- o mesmo resumo na página da execução (aba Actions);
- um pacote `quality-reports` com os relatórios de todas as verificações, que a skill babysit-pr
  baixa para saber o que corrigir.

**Passo a passo do job `estatica`:**

| Passo | Reprova quando | Como corrigir |
| --- | --- | --- |
| Tipagem | Erro de tipo | Corrija o tipo |
| Lint (relatório) | Nunca sozinho: só gera o relatório para a catraca | — |
| Duplicação | Nunca sozinho: gera relatório para a catraca | — |

**Passo a passo do job `decisao`:**

| Passo | Reprova quando | Como corrigir |
| --- | --- | --- |
| Catraca | Alguma métrica piorou (seção 5) | Veja a tabela no comentário do PR |
| Decidir | Alguma verificação falhou | Veja qual está com ❌ e a seção dela |

---

## 5. A catraca

**Ideia (do Lucas Montano):** congela as métricas de hoje num **baseline**. Nenhum PR pode piorar
nenhuma delas, nem por uma linha. Como uma catraca, só gira para um lado. Projeto legado com 500
erros de lint não trava: o gate só exige que não vire 501.

**Onde fica:**

| Arquivo | Papel |
| --- | --- |
| `quality/gate.config.json` | Configuração: branch principal, pastas de código, extensões, limite de linhas por arquivo, quais métricas são "quanto maior, melhor" e onde estão os relatórios (em monorepo, um por pacote) |
| `quality/collect-metrics.mjs` | Lê os relatórios das ferramentas e gera `reports/metrics.json` |
| `quality/ratchet.mjs` | Compara as métricas com o baseline e falha se algo piorou |
| `quality/baseline.json` | Os valores congelados |

**Métricas do modelo Node:**

| Métrica | De onde vem | Melhor quando |
| --- | --- | --- |
| `lintViolations` | Relatório JSON do ESLint (erros + avisos) | Menor |
| `coveragePct` | `coverage/coverage-summary.json` do Jest ou Vitest (linhas) | Maior |
| `duplicationPct` | Relatório JSON do jscpd | Menor |
| `bigFiles` | Arquivos de código acima do limite de linhas (padrão 400) | Menor |

**Os três modos do `ratchet.mjs`:**

| Comando | O que faz | Quando usar |
| --- | --- | --- |
| `node quality/ratchet.mjs --init` | Cria o baseline com as métricas atuais | Só na instalação |
| `node quality/ratchet.mjs` | Compara e falha se piorou | No CI, em todo PR |
| `node quality/ratchet.mjs --update` | Aperta o baseline com as métricas que melhoraram; as que pioraram ficam como estavam | Depois de uma refatoração que melhorou o projeto |

**Proteção importante:** no CI, o baseline é lido da branch principal (`git show origin/main:...`),
não do PR. Se o agente editar o `baseline.json` no PR para afrouxar a regra, isso não tem efeito
sobre aquele PR. Só na primeira instalação, quando o baseline ainda não existe na branch principal,
ele usa o arquivo do próprio PR, e avisa isso no resumo.

**Detalhes:**
- Tolerância de 0,01 para não falhar por arredondamento de porcentagem.
- Em monorepo, o coletor soma as violações de lint de todos os relatórios e junta a cobertura de
  todos os pacotes (linhas cobertas sobre linhas totais).
- Sem baseline em lugar nenhum, a catraca reprova e mostra as métricas medidas, no comentário do
  PR, para virarem o baseline. Foi assim que o baseline do PDF Aberto foi criado: a partir do
  primeiro CI.
- Métrica que deveria existir e não foi coletada conta como piora. Isso evita que um relatório
  quebrado deixe o PR passar sem checagem.

---

## 6. Skill testes: regras de teste

**Onde fica:** `skills/testes/`. No projeto, `.github/workflows/testes.yml` (jobs `testes` e `e2e`).
Chamada com `/testes` para instalar sozinha, ou pela `setup-quality-gate`. O pacote
`relatorios-testes` leva a cobertura para a catraca do gate.

O gate não só roda os testes que existem: ele **cobra** que o código novo chegue testado. Rodar é o
gate; escrever é o agente (e você, nos testes de ponta a ponta).

| Regra | O que força | Ferramenta | Onde está |
| --- | --- | --- | --- |
| Cobertura das linhas novas ≥ 80% | Código novo sem teste reprova | diff-cover | Passo no `testes.yml` |
| PR com label `bug` precisa de teste novo em `tests/regression/` | Todo bug corrigido vira teste | `git diff` | Passo no `testes.yml` |
| Mutação nos arquivos alterados | Teste que não confere nada reprova | Stryker (`stryker.config.mjs`) | Passo no `testes.yml` |
| Toda rota exige login | Rota esquecida sem proteção reprova | Teste em `tests/authz/` | Skill `seguranca` (seção 7); roda também com os testes |
| Fluxos principais de ponta a ponta | Quebra do que importa para o usuário reprova | Playwright | Job `e2e` |

**Cobertura das linhas novas:** a cobertura total de um projeto antigo pode ser 7%. Exigir 80% do
projeto inteiro travaria tudo. Exigir 80% só das linhas que o PR alterou faz todo código novo
chegar testado, e a cobertura total sobe sozinha com o tempo.

**Todas as checagens rodam, mesmo quando uma falha.** O job continua vermelho, mas quem corrige
(o agente ou você) vê todos os problemas na mesma rodada, em vez de descobrir um por vez.

**Teste de mutação, explicado:** a ferramenta faz pequenas mudanças no seu código (troca `>` por
`>=`, `+` por `-`, apaga uma linha) e roda os testes. Se os testes continuam passando com o código
estragado, eles não estavam verificando nada. Esse "mutante sobrevivente" vira reprovação. Para não
deixar o CI lento, roda só nos arquivos alterados no PR. O mínimo padrão é 60% de mutantes mortos.
A configuração é um `stryker.config.mjs` que aponta o caminho do plugin do test runner: com pnpm,
o Stryker não encontra o plugin sozinho.

**Teste de autorização:** o modelo (`tests/authz/rotas-protegidas.test.ts`) lista todas as rotas da
API e chama cada uma sem token, esperando 401 ou 403. A única forma de uma rota ficar aberta é estar
na lista `ROTAS_PUBLICAS`, e esse arquivo é protegido. Isso transforma "esqueci de proteger a rota"
em reprovação. O modelo é para Express 4; a skill adapta para o framework do projeto. Ele também
tem um teste que confere se encontrou alguma rota, para não passar "vazio".

**Testes de regressão:** `tests/regression/` é uma pasta de "só adição". O agente pode criar
arquivo novo ali, mas não pode alterar nem apagar os existentes (o guard impede, e o robô de merge
trata alteração ali como alto risco). Assim um bug corrigido nunca volta.

**Testes de ponta a ponta:** são os únicos que pedem atenção sua, porque definem o que "funcionando"
significa. Se o projeto ainda não tem, o job só avisa e passa.

---

## 7. Skill seguranca: camada de segurança

**Onde fica:** `skills/seguranca/`. No projeto, `.github/workflows/seguranca.yml` (job `seguranca`),
`.github/seguranca/` (script de pacotes novos e lista permitida), `.github/dependabot.yml` e o teste
`tests/authz/rotas-protegidas.test.ts`. Chamada com `/seguranca` para instalar sozinha, ou pela
`setup-quality-gate`.

| Grupo | Ferramenta | O que pega | Reprova quando | Custo |
| --- | --- | --- | --- | --- |
| Segredos | Checagem do `.env` | `.env` commitado ou fora do `.gitignore` | Achar um `.env` no git (o `.env.exemplo` pode) | Grátis |
| Segredos | Gitleaks | Senha, chave de API ou token no código | Encontrar um segredo | Grátis em conta pessoal; organização pede licença gratuita |
| Pacotes | `npm ci --ignore-scripts` | Lockfile divergente; nenhum script de pacote roda no CI | Lockfile não bate com o `package.json` | Grátis |
| Pacotes | lockfile-lint | Pacote baixado de outro servidor, sem HTTPS ou sem hash | Qualquer um | Grátis |
| Pacotes | `npm audit signatures` | Pacote adulterado entre o autor e o registro | Assinatura inválida | Grátis |
| Pacotes | OSV-Scanner | Pacote malicioso conhecido (base da OpenSSF) | Encontrar um | Grátis |
| Pacotes | `pacotes-novos.mjs` | Pacote novo com script de instalação, versão de menos de 3 dias, nome imitado | Script fora da lista ou versão recente (nome parecido avisa) | Grátis |
| Pacotes | `npm audit` | Vulnerabilidade conhecida | Crítica (alta só avisa) | Grátis |
| Pacotes | Dependabot | Atualiza actions e pacotes com espera de alguns dias | Não reprova: abre PR | Grátis |
| Código | Semgrep | SQL injection, XSS, `eval`, criptografia fraca, entrada sem validação | Achado **novo** em relação à branch principal | Grátis (versão comunitária) |
| Workflows | zizmor | Action sem SHA, permissão demais, `pull_request_target`, texto do PR virando comando | Achado alto num workflow que o PR mexeu | Grátis |
| Acesso | Teste de autorização | Rota sem proteção | Rota responde sem token | Grátis |
| Acesso | Revisão de segurança por IA (opcional) | Falha de lógica que regra fixa não vê | Configurável | Usa a sua chave de API |

**Por que tanta atenção aos pacotes:** hoje o jeito mais comum de código malicioso entrar num projeto
não é alguém escrever, é um pacote: um nome com uma letra trocada, uma versão nova publicada por
quem roubou a conta do autor, ou um script que roda sozinho no `npm install` e rouba os tokens da
máquina. Por isso o CI instala sem scripts, confere de onde cada pacote veio, procura pacotes
maliciosos conhecidos e barra versão recém-publicada (as sequestradas costumam ser retiradas em
poucos dias). Pacote com script legítimo (`sharp`, `esbuild`) entra numa lista que só um humano muda.

**Os workflows do próprio gate:** todas as actions são fixadas por SHA (uma tag pode ser movida
para um código malicioso; um SHA não), cada job pede só as permissões que usa e o checkout não deixa
o token salvo no runner. O Dependabot atualiza os SHAs.

**Semgrep só com achados novos:** a opção `--baseline-commit` compara com a branch principal. Num
projeto antigo cheio de achados, o PR só reprova pelo que ele introduziu. É a mesma ideia da catraca.

**Se o Gitleaks achar um segredo:** tirar do código não basta, porque ele continua no histórico do
git. Troque a credencial vazada (gere uma chave nova) e só depois corrija o PR.

**Checagem da promessa do produto:** é do gate, não desta skill. Quando o produto tem uma regra que
o código nunca pode quebrar, a `setup-quality-gate` cria uma checagem própria em `quality/`, que roda
no job `estatica`. No PDF Aberto, que promete que nenhum
arquivo sai do navegador, o `check-privacy.mjs` reprova qualquer `fetch`, `XMLHttpRequest`,
`WebSocket` ou `sendBeacon` no código de produção. Como montar outras está em
`skills/setup-quality-gate/references/checagens-do-produto.md`.

**Revisão de segurança por IA:** vem comentada no `seguranca.yml`. Para ligar, crie o secret
`ANTHROPIC_API_KEY` no repositório e tire os comentários. Comece só comentando no PR e, quando
confiar nos resultados, faça o job falhar em achado grave.

---

## 8. Lista de risco e classificador

**Onde fica:** `quality/risk-paths.json` (a lista) e `quality/risk.mjs` (o classificador).

**O que faz:** diz se um PR é de baixo, médio ou alto risco, olhando só **quais arquivos** ele
alterou. Ninguém lê o código para decidir: a lista decide, sempre igual.

**Como a lista é montada:** para cada pasta, a pergunta é "se um código errado entrar aqui, o que
acontece?". Dinheiro, dado pessoal, controle de acesso, algo difícil de desfazer ou as regras do
próprio gate: alto. Regra de negócio ou contrato de API: médio. Só visual ou documentação: baixo.
Os critérios completos e um exemplo de ERP estão em `skills/setup-quality-gate/references/riscos.md`.

**Formato:**

```json
{
  "alto": ["src/auth/", "src/financeiro/", "migrations/", ".github/", "quality/"],
  "medio": ["src/api/", "src/regras/"],
  "baixo": ["src/components/", "docs/", "tests/"],
  "apenasAdicao": ["tests/regression/"],
  "limiteLinhas": 300
}
```

Item terminado em `/` vale para a pasta inteira; os outros valem para o caminho exato.

**Regras do classificador:**

1. Cada arquivo recebe o nível da primeira lista que casar: alto, depois médio, depois baixo.
2. Arquivo fora de todas as listas conta como **médio**. Na dúvida, sobe.
3. O PR fica com o nível do **arquivo mais arriscado**.
4. PR de baixo risco com mais linhas que `limiteLinhas` sobe para médio.
5. Em `apenasAdicao`, arquivo novo é baixo; arquivo alterado ou apagado é alto.

**Como testar à mão:**

```bash
printf 'modified\tsrc/auth/login.ts\n' | node quality/risk.mjs 10          # alto
printf 'modified\tsrc/components/Botao.tsx\n' | node quality/risk.mjs 10   # baixo
printf 'added\ttests/regression/x.test.ts\n' | node quality/risk.mjs 10    # baixo
printf 'modified\ttests/regression/x.test.ts\n' | node quality/risk.mjs 10 # alto
```

Com `QG_RISK_DEBUG=1`, ele mostra o nível de cada arquivo.

**Ponto fraco e como compensar:** o classificador olha onde o código está, não o que ele faz. Um
componente de tela pode chamar uma função de pagamento. Por isso: código compartilhado usado por
área sensível entra como alto na lista, a amostragem semanal pega classificação errada, e pasta que
deu problema sobe de nível.

---

## 9. Robô de merge

**Onde fica:** `.github/workflows/auto-merge.yml`.

**O que faz:** acorda sempre que o `quality-gate` termina e decide o merge. É um script de terminal
(bash, `gh` e o `risk.mjs`), sem IA. Roda nos servidores do GitHub, mesmo com o seu computador
desligado.

**O que ele confere, em ordem:**

| # | Pergunta | Se a resposta for ruim |
| --- | --- | --- |
| 1 | O gate terminou verde, num PR deste repositório (não de fork)? | Não faz nada |
| 2 | Existe PR aberto para essa branch? | Não faz nada |
| 3 | O PR é rascunho ou tem `precisa-humano`? | Não faz nada |
| 4 | O gate verde é do último commit do PR? | Não faz nada (espera o gate do commit novo) |
| 5 | Qual o risco, pela lista de arquivos alterados? | Alto: label `risco-alto` + comentário, e para |
| 6 | É médio? | Põe a label `risco-medio` e segue |
| 7 | — | Merge com squash, apaga a branch |

**Detalhes que importam:**
- **O risco é calculado pela lista de arquivos, nunca pela label.** O agente conseguiria remover uma
  label; não consegue mudar quais arquivos o PR alterou.
- **A lista de risco vem da branch principal.** O evento `workflow_run` roda o workflow como ele
  está na branch principal, e o checkout também. Um PR que altera `risk-paths.json` não muda a
  decisão sobre ele mesmo (e, por mexer em `quality/`, já é alto risco).
- **O merge confere o commit** (`--match-head-commit`). Se chegar um commit novo entre o gate e o
  merge, o merge não acontece.
- **O comentário de alto risco não se repete:** ele tem uma marca escondida e só é publicado uma vez.
- **Merge feito pelo robô não dispara outros workflows.** É uma regra do GitHub para merges feitos
  com o token automático. Se o projeto tem deploy automático no push da branch principal, dispare o
  deploy também pelo `workflow_run` do `auto-merge`.

---

## 10. Amostragem semanal

**Onde fica:** `.github/workflows/amostragem-semanal.yml`.

**O que faz:** toda segunda às 9h (horário de Brasília), pega os PRs com `risco-medio` mergeados
nos últimos 7 dias, sorteia 1 em cada 5 (no mínimo 1) e abre uma issue com a lista para você revisar.
Também dá para rodar à mão pela aba Actions.

**Por que existe:** os PRs de médio risco entram sem ninguém ler. A amostragem é como você descobre
se a lista de risco está classificando certo e se o gate está deixando passar algo.

**Como revisar:** olhe primeiro os testes do PR (eles dizem o que o código deveria fazer). Se achar
problema, abra uma correção, e se a pasta estava mal classificada, suba o nível dela no
`risk-paths.json`.

---

## 11. Guard: a trava do agente

**Onde fica:** `.claude/hooks/guard.mjs` e `.claude/settings.json`.

**O que é um hook:** um script que o Claude Code roda **antes de cada ação do agente**. Se o script
sair com código 2, a ação é bloqueada e a mensagem volta para o agente. O bloqueio não depende de o
agente obedecer instruções.

**O que o guard bloqueia:**

| Ação | Exemplo |
| --- | --- |
| Editar arquivo protegido | `.github/`, `.claude/`, `quality/`, `tests/contract/`, `tests/authz/`, `tests/e2e/`, `package.json`, lockfile, configs de lint e mutação, `CLAUDE.md`, `REVIEW.md` |
| Alterar teste de regressão existente | Criar arquivo novo em `tests/regression/` pode |
| Fazer merge | `gh pr merge`, merge pela API |
| Furar proteção | `--admin` |
| Push forçado ou direto na principal | `git push --force`, `git push origin main` |
| Instalar pacote | `npm install lodash` (o `npm install` sem pacote, que só instala o que já existe, é liberado) |
| Mexer nas labels do gate | Apagar labels, remover `precisa-humano` ou `risco-alto` |
| Escrever em caminho protegido pelo terminal | `echo ... > .github/x`, `sed -i`, `mv`, `cp`, `rm` em caminho protegido |

O `settings.json` também tem regras `permissions.deny` com o mesmo objetivo, como segunda camada.

Também bloqueia ler `.env` e as variáveis de ambiente, e usar `curl`, `wget` e afins para domínio fora
da lista `dominiosPermitidos` (localhost já pode). Ele lê o comando como texto, então barra o caso
comum, não um script escrito para fugir.

Se o projeto tem o diário da Forja (`docs/forja/diario.md`), o guard anota ali o motivo de cada bloqueio, sem o
comando.

**Ajustes por projeto:** ficam em `quality/guard.config.json`, com `dominiosPermitidos` e mais duas listas: `protegidosExtras`
(caminhos a mais que o agente não pode editar, como configs do projeto e a pasta de e2e) e
`apenasAdicao` (pastas onde o agente só pode criar arquivo novo, como as de regressão de cada
pacote). O guard soma essas listas às padrão.

**Windows:** o guard normaliza caminhos do Windows (`C:\...`) e do Git Bash (`/c/...`) antes de
comparar.

**Limites honestos:**
- Ele vale só para o agente dentro do Claude Code configurado. Um agente rodando fora disso, ou você
  mesmo, não passa pelo guard.
- A checagem de comandos de terminal não é à prova de tudo: um comando bem disfarçado pode escrever
  num arquivo protegido. Por isso a segunda barreira é o robô de merge, que trata qualquer PR que
  toque nesses caminhos como alto risco.
- Depois de instalar, é preciso reiniciar o Claude Code e aprovar os hooks (`/hooks`) para o guard
  ficar ativo.

---

## 12. Regras para o agente e para o revisor

**`CLAUDE.md` (bloco `CLAUDE.quality.md`):** a skill anexa ao `CLAUDE.md` do projeto as regras que o
agente segue em toda tarefa: teste junto com o código, teste de regressão para todo bug com a label
`bug`, rota nova protegida por padrão, o que ele não pode tocar, não fazer merge, PRs pequenos, e
chamar `/babysit-pr` depois de abrir o PR. O guard garante as proibições; o `CLAUDE.md` evita que o
agente perca tempo tentando.

**`REVIEW.md`:** o que um revisor, humano ou IA, deve cobrar em todo PR: testes que conferem
resultado, rotas com autorização, entrada do usuário nunca direto em SQL ou HTML, nada de dado
pessoal em log, nomes claros, regra de negócio fora da tela. Tem uma seção para as regras
específicas do projeto, preenchida a partir da entrevista. Escreva ali, em frases curtas, o que você
reprovaria lendo o código.

---

## 13. Plano gratuito e plano pago do GitHub

No plano gratuito, as regras de proteção de branch (ruleset, revisão obrigatória de CODEOWNERS) não
são aplicadas em repositório privado. Por isso este sistema não depende delas:

| | Plano gratuito (padrão desta skill) | Plano pago |
| --- | --- | --- |
| Quem impede o agente de mexer no gate | Guard, na sua máquina | Guard e CODEOWNERS no GitHub |
| Quem impede merge de PR vermelho | O robô (só ele faz merge) e a sua disciplina | O próprio GitHub |
| Identidade do agente | O seu login | Uma conta bot, sem permissão de admin |

O que fica aberto no gratuito: você consegue fazer merge à mão de um PR vermelho, e um agente fora do
Claude Code configurado não passa pelo guard. Para fechar isso, no plano pago: crie uma conta bot
para o agente, ligue o ruleset da branch principal com o check `quality-gate` obrigatório e crie o
`.github/CODEOWNERS` com os caminhos de alto risco. A estrutura instalada é a mesma.

---

## 14. Custos

| Parte | Custo |
| --- | --- |
| Este repositório de skills | Grátis |
| Instalador da Forja (`npx github:MathSMB/forja`) | Grátis, sem dependências e sem telemetria |
| Rodar `/setup-quality-gate` e `/babysit-pr` | Seu plano do Claude |
| Gate, robô e amostragem | Minutos do GitHub Actions (há cota gratuita mensal; o gate completo em todo PR é o que mais gasta) |
| Revisão de segurança por IA no CI (opcional) | Sua chave de API da Anthropic |

Para economizar minutos: mutação só nos arquivos alterados (já é assim), cancelamento de execuções
antigas (já é assim) e e2e só quando o projeto tiver os testes.

---

## 15. O que o gate pega e o que não pega

Estimativa, não medição: numa escala em que 0% é um gate muito ruim e 100% é impenetrável, deixando
regra de negócio de fora da conta:

| Momento | Gate sozinho |
| --- | --- |
| Logo depois de instalar, com poucos testes | ~35% |
| Com testes maduros, sem a camada de segurança | ~68% |
| Com testes maduros e a camada de segurança | ~75–80% |

**Pega bem:** erro de tipo e lint, bug que já aconteceu (regressão), pacote vulnerável, segredo no
código, padrões perigosos conhecidos, código piorando aos poucos, rota sem proteção, teste que não
verifica nada.

**Não pega:** regra de negócio errada na especificação, falha de segurança que depende de entender o
negócio ("este relatório deveria ser só do gerente"), vulnerabilidade nova que nenhuma ferramenta
conhece, bug novo em código sem teste.

O que escapa tende a cair nas pastas de alto risco, que você revisa. Para saber o número real, meça
por um mês quantos PRs auto-mergeados precisaram ser revertidos e quantos problemas a amostragem
encontrou.

---

## 16. Manutenção e o hábito de aprender

### Como o gate aprende

A skill não aprende sozinha. Cada projeto começa com o que estiver no repositório
da Forja naquele momento, e o que o projeto ensina só chega aos outros se alguém levar.
Por isso o próprio gate carrega o hábito, com uma pergunta: **isso aconteceria em outro projeto?**

| Tipo de aprendizado | Exemplo | Onde fica |
| --- | --- | --- |
| Do projeto | Lista de risco, baseline, regras do `REVIEW.md`, uma checagem própria | No projeto |
| Geral | Ferramenta que quebra numa stack, defeito num script, pergunta que faltou na entrevista | Na Forja, por PR |

**Onde a pergunta aparece:**

| Momento | Quem pergunta |
| --- | --- |
| Fim da instalação | `setup-quality-gate`, no relatório final, lista o que pode ser geral |
| Falha do gate que não é culpa do código | `babysit-pr` separa "problema do código" de "problema do gate"; no segundo caso, comenta no PR, aplica `precisa-humano` e sugere `/registrar-aprendizado` |
| Qualquer tarefa do agente | O bloco do `CLAUDE.md` manda não contornar o gate e fazer a pergunta |
| Revisão semanal | A issue da amostragem lembra a pergunta quando o gate deixou passar algo |

### Skill registrar-aprendizado

**Onde fica:** `skills/registrar-aprendizado/SKILL.md`. Chamada com `/registrar-aprendizado`.

**O que faz:** pega o que aconteceu num projeto e leva cada parte para o lugar certo.

1. Junta o que aconteceu (PR, log, correção) e confirma o resumo com você.
2. Separa, item por item, o que é do projeto e o que é geral, com uma tabela de critérios.
3. Aplica a parte do projeto num PR no próprio projeto (alto risco: você revisa).
4. Leva a parte geral para a skill: clona o repositório indicado em `skillRepo` no
   `quality/gate.config.json`, escreve a mudança sem nada específico do projeto, testa,
   registra em `docs/quality-gate/APRENDIZADOS.md` e abre um PR.
5. Lembra que os outros projetos recebem com `npx github:MathSMB/forja init --blocos qualidade --forcar` e
   `/setup-quality-gate`.

Ela nunca faz merge. Se a mudança no projeto mexer no próprio gate, o guard bloqueia, e ela
prepara o texto para você aplicar.

**Cuidados:** nada de nomes de cliente, caminhos ou regras de negócio na skill; o caso real entra,
no máximo, como exemplo genérico. E toda mudança na skill afeta todos os projetos que atualizarem,
por isso passa por PR e por teste.

### Tarefas de manutenção

| Quero... | Faço |
| --- | --- |
| Mudar o nível de uma pasta | PR alterando `quality/risk-paths.json` (alto risco: você aprova) |
| Registrar uma melhoria nas métricas | `node quality/ratchet.mjs --update` num PR depois da refatoração |
| Proteger mais um caminho do agente | `protegidosExtras` em `quality/guard.config.json` e a mesma pasta em `alto` no `risk-paths.json` |
| Tornar uma rota pública | Editar `ROTAS_PUBLICAS` no teste de autorização, você mesmo |
| Trazer melhorias desta skill | `npx github:MathSMB/forja init --blocos qualidade --forcar` e `/setup-quality-gate` (modo atualização) |
| Melhorar a skill para todos os projetos | `/registrar-aprendizado` no projeto onde o problema apareceu |

---

## 17. Glossário

| Termo | Significado |
| --- | --- |
| Quality gate | Conjunto de checagens que um PR precisa passar para entrar |
| Baseline | Os valores congelados das métricas, ponto de partida da catraca |
| Catraca | Regra de que nenhuma métrica pode piorar em relação ao baseline |
| Cobertura | Porcentagem das linhas de código executadas pelos testes |
| Teste de mutação | Estraga o código de propósito para ver se os testes percebem |
| Teste de regressão | Teste que garante que um bug já corrigido não volta |
| Teste end-to-end | Teste que usa o sistema como o usuário, do começo ao fim de um fluxo |
| Hook | Script que o Claude Code roda antes de cada ação do agente |
| Guard | O hook desta skill, que bloqueia ações proibidas |
| `workflow_run` | Evento do GitHub Actions que dispara um workflow quando outro termina |
| Squash | Juntar todos os commits do PR em um só na hora do merge |
| CODEOWNERS | Arquivo do GitHub que diz quem precisa aprovar cada caminho (só aplicado no plano pago em repo privado) |
| Ruleset | Regras de proteção de uma branch no GitHub |
| `npx` | Roda um programa do npm sem instalar; aqui, o instalador de skills |

---

## 18. O que foi testado e o que falta testar

**Testado neste repositório, com dados de exemplo:**
- `risk.mjs`: os quatro níveis, arquivo fora da lista, limite de linhas e pasta de "só adição".
- `ratchet.mjs`: `--init`, comparação sem piora, comparação com piora (sai com erro), métrica não
  coletada e `--update` que só registra melhorias.
- `collect-metrics.mjs`: leitura dos relatórios de ESLint, cobertura e jscpd de exemplo.
- `guard.mjs`: bloqueio de edição protegida, liberação de arquivo novo em `tests/regression/`,
  bloqueio de alteração de regressão existente, bloqueio de `gh pr merge`, `--admin`, push forçado,
  instalação de pacote e escrita por terminal em caminho protegido; liberação de comandos comuns.
- Guard com caminhos do Windows (`C:\...`, `/c/...`, maiúsculas e minúsculas) e caminhos fora do
  projeto.
- Robô de merge, com um `gh` simulado: baixo (merge), médio (label e merge), alto (label e
  comentário, sem merge), comentário de alto risco não repetido, rascunho, `precisa-humano`, gate de
  commit antigo, branch sem PR e PR grande subindo para médio.
- Amostragem semanal, com um `gh` simulado: sorteio de 1 em cada 5 e semana sem PRs.
- Sintaxe dos scripts e dos três workflows (YAML válido).

**Testado num projeto real (PDF Aberto, monorepo pnpm com Next.js e Vitest), no GitHub Actions:**

| PR | Esperado | Resultado |
| --- | --- | --- |
| Instalação do gate | Verde | Verde nos três jobs, depois de duas correções (abaixo) |
| Chamada de rede no código | Barrado | Barrado pela checagem de privacidade |
| Função nova sem teste | Barrado | Barrado pela catraca (cobertura 91,78% → 89,73%) e pela cobertura das linhas novas (0%) |
| Correção com label `bug` sem teste de regressão | Barrado | Barrado pela regra de regressão |
| Texto de tela alterado | Verde | Verde nos três jobs; classificado como baixo risco |

O teste real achou e corrigiu: o Stryker não encontrava o plugin do Vitest com pnpm (agora a config
aponta o caminho); a exportação anônima na config do Stryker gerava aviso de lint (a própria catraca
barrou); a regra de regressão aceitava qualquer arquivo na pasta, até um README (agora exige arquivo
de teste); e as checagens paravam na primeira falha (agora rodam todas). Também entraram: relatórios
configuráveis para monorepo, baseline a partir do primeiro CI e o `guard.config.json`.

**Camada de intenção (17/12/2026):** `intencao.mjs` testado com campo preenchido, `n/a`, campo
com só o comentário do template e campo obrigatório ausente; YAML dos workflows validado. O job
`intencao` e o `resumo-rfc-adr` ainda não rodaram no GitHub Actions.

**Separação em peças (18/12/2026):** testes e segurança saíram do `quality-gate.yml` para os
workflows `testes.yml` e `seguranca.yml` (skills `testes` e `seguranca`), chamados pelo gate, que
ganhou os jobs `estatica` e `decisao`. Testado: os workflows passam no actionlint nos dois modos
(sozinho e dentro do gate) e o passo "Decidir" foi simulado com tudo verde e com uma verificação
vermelha. Ainda não rodou no GitHub Actions: o primeiro projeto que atualizar deve conferir que a
catraca recebe a cobertura do pacote `relatorios-testes`.

**Segurança reforçada (18/12/2026):** zizmor sem achados médios ou altos em todos os workflows
dos modelos; actionlint com shellcheck sem erros; checagem do `.env` testada com `.env`
commitado, `.env.exemplo`, `.gitignore` sem `.env` e `.env` em subpasta; `pacotes-novos.mjs` testado
com pacote de script de instalação, nome a uma letra de outro e versão recente; filtro `MAL-` do
OSV testado com um relatório de exemplo. A consulta real ao OSV e o `npm audit signatures` só
rodam no GitHub Actions (precisam de rede).

**Ainda não testado de ponta a ponta:**
- O robô de merge e a amostragem rodando de verdade (só passam a existir depois do merge da
  instalação na branch principal).
- O guard dentro do Claude Code no Windows.
- O teste de autorização num app real com API (o PDF Aberto não tem API).
- O fluxo completo da skill pelo instalador (a instalação no PDF Aberto foi feita seguindo o
  roteiro da skill, sem o instalador).

Recomendação: depois do merge da instalação num projeto, rode os PRs de
`skills/setup-quality-gate/references/testes-do-gate.md`, incluindo um que deve passar, antes de
confiar no merge automático.

---

## 19. Camada de intenção: o PR seguiu o RFC/ADR?

**Onde fica:** job `intencao` em `.github/workflows/quality-gate.yml`, `quality/intencao.mjs`, as
skills `.claude/skills/conferir-adr/` e `.claude/skills/resumo-adr/`, o workflow
`.github/workflows/resumo-rfc-adr.yml` e o template `.github/pull_request_template.md`.
Detalhes para a instalação em `skills/setup-quality-gate/references/intencao.md`.

**O que faz:** o gate diz se o código está bom; esta camada diz se ele fez o que foi decidido.
A primeira linha do PR é `RFC/ADR: <caminho do documento>` (ou `n/a`). Quando há documento, a IA
lê o documento e a diff, monta a lista de decisões, critérios de aceite e não objetivos, e diz para
cada um se o código segue, fugiu ou se não dá para saber. Deixa um comentário fixo no PR com a
tabela e um comentário inline em cada fuga. Só `segue` deixa o job verde.

**Por que fica dentro do quality-gate:** o robô de merge acorda quando o workflow `quality-gate`
termina. Com a conferência dentro dele, o robô só age depois dela, e um PR que fugiu do
documento nunca entra sozinho.

**Resumo de uma tela:** todo PR que cria ou altera um RFC/ADR recebe um comentário com o que muda,
o que está em jogo, os não objetivos, se o critério de aceite é testável e onde há dúvida. Você lê
o resumo e só abre o documento inteiro se algo chamar atenção. As pastas de RFC/ADR são alto risco:
documento de decisão só entra com você aprovando.

**Quando barra:** o agente corrige o código. Se o documento é que ficou velho, ele aplica
`precisa-humano`, porque mudar uma decisão é com você.

**Custo:** uma execução de IA por PR que cita documento (máximo de 30 turnos, 15 minutos). PR com
`n/a` ou sem o campo não gasta nada. Funciona com a chave da API ou com o token da assinatura.

**O que não é desta camada:** métricas do fluxo de PR, painel, alertas de produção e agente de
incidente ficam na skill de observabilidade, que só lê o que o gate produz (labels, execuções,
merges) e não mexe no fluxo do PR.
