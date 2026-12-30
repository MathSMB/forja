---
name: registrar-aprendizado
description: Mantém o diário da Forja no projeto (docs/forja/diario.md), que anota quando uma skill não cobriu, atrapalhou, foi pulada ou o usuário precisou corrigir, confere cada PR contra o combinado e transforma as anotações em relatório, issues e PRs na Forja. Use quando algo fugir do que a skill manda, quando o gate errar, ou quando pedirem "diário da forja", "relatório do diário", "atualiza a Forja", "registrar aprendizado", "subir para a skill" ou "levar isso para o gate".
argument-hint: "[relatorio | conferir | ligar | atualizar | <o que aconteceu>]"
---

# Diário e aprendizado da Forja

As skills melhoram de dois jeitos: no projeto (regras, lista de risco) e no kit que vai para todos os
projetos. Esta skill anota o que acontece durante o trabalho e, quando o usuário pede, leva cada parte
para o lugar certo. Vale para **qualquer** skill da Forja, com o usuário junto ou com a IA sozinha.

A pergunta que guia tudo: **"isso aconteceria em outro projeto?"**

Fale com o usuário em português, de forma simples. `${CLAUDE_SKILL_DIR}` é a pasta deste arquivo; em
outra IA, troque pelo caminho real, por exemplo `.agents/skills/registrar-aprendizado`.

Argumento: `$ARGUMENTS`. `ligar` = seção 1. `conferir` = seção 3. `atualizar` = "Atualizar a Forja", no fim. `relatorio`, ou nada = seção 4.
Um acontecido descrito pelo usuário = passo 1 da seção 5.

## Regras

- **Anotar não é autorização.** Durante o trabalho você só anota; não muda a skill nem pula a regra que
  atrapalhou. Quem decide a mudança é o usuário, depois.
- Nada específico de um projeto vai para a Forja, que é pública: nomes de cliente, caminhos do projeto,
  regras de negócio, dados. O caso real entra no máximo como exemplo genérico.
- Nunca faça merge: nem no projeto, nem no repositório da Forja. Tudo vira PR para revisão humana.
- Mudança que mexe no próprio gate do projeto (`.github/`, `quality/`, `.claude/`, `CLAUDE.md`,
  `REVIEW.md`) é bloqueada pelo guard. Nesse caso, prepare o texto da mudança e peça para o usuário
  aplicar, ou para ele rodar esta skill com o Claude Code iniciado sem os hooks.

## 1. Ligar no projeto

O `forja init` já liga. Para ligar à mão, num projeto com a skill instalada:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/diario.mjs" instalar
```

Ele cria `docs/forja/diario.md`, põe a regra no `CLAUDE.md` (e no `AGENTS.md`, se a skill estiver em
`.agents`) e liga um gancho em `.claude/settings.json`. Se o projeto tem o quality gate, esses arquivos são
protegidos: peça para o usuário rodar o comando. O gancho vale a partir da próxima sessão.

**Trava contra comando que apaga sem volta:** o `init` liga junto (`scripts/trava.mjs`). Barrou? Procure um jeito que tenha volta
(commit, `git stash`, backup, apagar só o necessário). Se for mesmo preciso apagar, diga ao usuário o que será perdido, peça
"libera apagar" e espere; não reescreva o comando para passar. Barrou algo que tinha volta? Anote como `atrapalhou`.

## 2. Anotar durante o trabalho

Na hora em que acontecer, uma linha:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/diario.mjs" anotar --skill design --tipo correcao \
  --o-que "Usuário pediu para refazer a tela três vezes" --feito "Faltou perguntar o estilo antes"
```

| Tipo | Quando |
| --- | --- |
| `nao-cobre` | A skill não previa o caso |
| `ausente` | A Forja resolveria, mas a skill não estava instalada no projeto |
| `atrapalhou` | A skill pediu algo que não servia ali |
| `pulada` | A skill devia ter sido usada e não foi |
| `falhou` | A regra existia e não foi seguida |
| `correcao` | O usuário precisou corrigir ou pedir de novo |
| `travou` | Uma trava barrou a ação |
| `funcionou` | Deu certo de um jeito que vale repetir |
| `aceito` | O usuário viu a fuga e escolheu seguir assim |

- Escreva o mesmo problema com as mesmas palavras: é assim que o relatório junta os repetidos.
- Não copie conversa, código, caminho, nome de pessoa ou de cliente. O script recusa e-mail, CPF, CNPJ,
  telefone e chave, mas **não reconhece nomes**: isso é com você.
- **Regra de negócio não entra aqui**, em nenhum caso: é da skill `regras-de-negocio`.
- Erro comum de código não entra. Só entra o que diz algo sobre as skills.
- Vale anotar contra você: skill que você pulou, regra que esqueceu.

## 3. Conferir

```bash
node "${CLAUDE_SKILL_DIR}/scripts/diario.mjs" conferir            # ou --base <branch>
```

O script compara a branch com a principal, só com fatos do git: código sem teste, teste que sumiu ou foi
pulado, funcionalidade sem spec, segurança fora do CI, título fora do padrão, atribuição de IA. O que fugiu
vai para o diário, uma vez por branch. No Claude Code isso roda sozinho quando um PR é aberto.

**Fuga repetida é pergunta, não anotação.** Se a conferência disser que já tinha acontecido antes, pare e pergunte ao
usuário antes do próximo PR: o que é, o risco e se quer resolver já. Escolheu seguir assim? Anote com `--tipo aceito` e o
mesmo texto da fuga, e a pergunta não volta.

Conserte o que der na própria branch. Com o usuário junto, conte em **uma linha** e só se algo fugiu.
Conferência verde diz que os passos aconteceram, não que foram bem feitos.

## 4. Relatório

```bash
node "${CLAUDE_SKILL_DIR}/scripts/diario.mjs" relatorio [pasta-de-outro-projeto ...]
```

Ele junta os repetidos e põe em cima o que aparece em mais projetos. Para cada linha de "Para melhorar",
acrescente a sua leitura: é do projeto ou da Forja, e qual mudança você sugere. Mostre a tabela e pergunte
quais valem. Desconfie de caso único: pode ser só daquele dia.

**Issues na Forja**, só das linhas que o usuário escolher:

1. Procure uma issue igual: `gh api "repos/MathSMB/forja/issues?state=all&per_page=100" --jq '.[]|[.number,.state,.title]|@tsv'`.
2. Escreva título (`<skill>: <o que muda>`) e corpo com **O que aconteceu**, **Quantas vezes**, **Sugestão**
   e **Pronto quando**. Releia procurando nome, caminho ou regra do projeto.
3. **Mostre o texto exato e espere o sim.** A Forja é pública, e apagar depois não desfaz.
4. Crie com `gh api repos/MathSMB/forja/issues -f title=... -F body=@arquivo`. Sem acesso ao
   repositório, entregue o texto pronto para o usuário abrir.

Se o usuário já quiser a mudança, siga para a seção 5.

## 5. Levar para o lugar certo

### Passo 1. Entender o que aconteceu

Junte, com o usuário e com o que estiver à mão:

- **O que aconteceu:** uma skill não cobriu o caso ou atrapalhou, o gate barrou algo que estava certo, deixou passar algo errado, uma
  ferramenta quebrou, uma pergunta da instalação faltou, o agente achou um jeito de contornar uma
  regra, ou surgiu uma regra nova que valeria ter.
- **Onde:** número do PR, passo do workflow, trecho do log (`gh run view <id> --log-failed`),
  arquivo envolvido.
- **Qual a correção que resolveu**, se já houver uma.

Resuma em 3 a 5 linhas e confirme com o usuário antes de seguir.

### Passo 2. Separar o que é do projeto e o que é geral

Para cada parte do aprendizado, responda "isso aconteceria em outro projeto?":

| Se o aprendizado é sobre... | Normalmente é | Vai para |
| --- | --- | --- |
| Qual pasta é sensível neste sistema | Do projeto | `quality/risk-paths.json` |
| Uma regra de estilo do time | Do projeto | `REVIEW.md` |
| Um caminho a mais para proteger do agente | Do projeto | `quality/guard.config.json` |
| Uma promessa deste produto ("nada sai do navegador") | Do projeto, com ideia geral | Checagem no projeto; na skill, um exemplo em `references/checagens-do-produto.md` |
| Uma ferramenta que quebra numa stack (pnpm, Gradle, Python) | Geral | `references/stacks.md` e os modelos da peça certa: `testes` (testes, cobertura, mutação, e2e), `seguranca` (Gitleaks, audit, Semgrep, autorização) ou `setup-quality-gate` (estática, catraca, decisão) |
| Um defeito num script ou workflow | Geral | `templates/` da skill dona do arquivo (`testes.yml` é da `testes`, `seguranca.yml` da `seguranca`, o resto da `setup-quality-gate`) |
| Uma pergunta que faltou na entrevista | Geral | `references/perguntas.md` da peça do assunto |
| Uma skill que não previa um caso, ou pedia algo que não servia | Geral | O `SKILL.md` dela, na etapa em que falhou |
| Um jeito novo de o agente contornar o gate | Geral | `guard.mjs`, `testes-do-gate.md` |
| Um critério de risco que vale para qualquer sistema | Geral | `references/riscos.md` |

Mostre ao usuário a separação, item por item, e espere a confirmação.

### Passo 3. Aplicar a parte do projeto

1. Crie uma branch no projeto: `chore/gate-aprendizado-<assunto>`.
2. Faça as mudanças (lista de risco, `REVIEW.md`, `guard.config.json`, checagem própria).
3. Se o guard bloquear, prepare o conteúdo e peça para o usuário aplicar (veja as Regras).
4. Abra o PR no projeto. Ele mexe em `quality/` ou nas regras, então é alto risco: o usuário revisa.

### Passo 4. Levar a parte geral para a Forja

1. Descubra o repositório da skill: o campo `skillRepo` de `quality/gate.config.json`. Se não
   existir, pergunte ao usuário (o padrão é `MathSMB/forja`, o kit onde as skills do gate moram).
2. Clone numa pasta temporária, fora do projeto:
   ```bash
   gh repo clone <skillRepo> "$TMP/forja" -- --depth 20
   cd "$TMP/forja"
   git checkout -b fix/aprendizado-<assunto>
   ```
   Cada skill fica em `skills/<nome>/`, e a página dela em `docs/skills/<nome>.md`.
3. Faça a mudança de forma **geral**: sem nomes, caminhos ou regras do projeto de origem.
   Prefira acrescentar um item a uma referência existente a criar arquivo novo.
4. Se mudou script ou workflow, teste: `node --check` nos `.mjs`, YAML válido nos workflows, e
   rode o script com um exemplo pequeno, como a seção 18 do `docs/quality-gate/RELATORIO.md` descreve.
5. Registre em `docs/quality-gate/APRENDIZADOS.md` uma entrada nova no topo da tabela: data, origem (tipo de
   projeto, sem nome de cliente), o que aconteceu e o que mudou na skill.
6. Se o comportamento mudou, atualize a página da skill e, se for do gate, a seção correspondente do `docs/quality-gate/RELATORIO.md`.
7. Commits pequenos em português (Conventional Commits) e PR no repositório da Forja (rode `npm test` antes) com
   Contexto, Mudanças, Como testar e Riscos.

8. Se algo passou a ser barrado, ou deixou de ser, atualize `skills/analise/references/cobertura.md`.

### Passo 5. Fechar

Diga ao usuário, em poucas linhas:

- o que foi aplicado no projeto (link do PR);
- o que foi para a skill (link do PR);
- que, depois do merge na skill, os outros projetos recebem a melhoria com `npx github:MathSMB/forja init --blocos <bloco> --forcar`
  e, se for do gate, `/setup-quality-gate` (modo atualização).

Se nada for geral, diga isso e pare no passo 3. Nem todo aprendizado precisa subir.

## Atualizar a Forja

Cada projeto tem uma **cópia** das skills. Um mês depois de instalada, ao abrir uma sessão, um gancho consulta a Forja e
manda você perguntar se o usuário quer a versão nova. Ele também pode pedir a qualquer hora.

- **Não quer agora:** `node "${CLAUDE_SKILL_DIR}/scripts/atualizar.mjs" adiar`, e a pergunta volta em 30 dias.
- **Quer:** saia da principal (branch `chore/forja-atualiza`) e rode
  `node "${CLAUDE_SKILL_DIR}/scripts/atualizar.mjs" aplicar`. Ele troca **tudo**, inclusive skill da Forja que tenha sido
  mudada neste projeto. Veja o `git diff`: se alguma mudança era do projeto, mostre ao usuário antes do commit.
- Diga em poucas linhas o que mudou, faça commit (`chore: atualiza a Forja`) e abra o PR. Vale na sessão seguinte.
- O que as skills já montaram no projeto (quality gate, CI, deploy) **não** muda junto: sugira o modo atualização da skill
  dona. Com o quality gate, quem roda o comando é o usuário.
