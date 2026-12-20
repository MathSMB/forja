---
name: registrar-aprendizado
description: Registra o que o quality gate ensinou num projeto. Separa o que é só do projeto do que vale para todos, aplica a parte do projeto nele e abre um PR no repositório da Forja (rode `npm test` antes) com a parte geral. Use quando o gate errar, incomodar, deixar passar algo, barrar algo certo, ou quando pedirem para "registrar aprendizado", "subir para a skill" ou "levar isso para o gate".
---

# Registrar um aprendizado do quality gate

O gate melhora de dois jeitos: no projeto (lista de risco, regras, baseline) e na skill que
instala o gate em todos os projetos. Esta skill pega um acontecido num projeto e leva cada parte
para o lugar certo.

A pergunta que guia tudo: **"isso aconteceria em outro projeto?"**

Fale com o usuário em português, de forma simples.

## Regras

- Nada específico de um projeto vai para a skill: nomes de cliente, caminhos do projeto, regras de
  negócio, dados. Na skill, o aprendizado vira regra geral, e o caso real entra no máximo como
  exemplo anônimo ou já genérico.
- Nunca faça merge: nem no projeto, nem no repositório da skill. Tudo vira PR para revisão humana.
- Mudança que mexe no próprio gate do projeto (`.github/`, `quality/`, `.claude/`, `CLAUDE.md`,
  `REVIEW.md`) é bloqueada pelo guard. Nesse caso, prepare o texto da mudança e peça para o usuário
  aplicar, ou para ele rodar esta skill com o Claude Code iniciado sem os hooks.

## Passo 1. Entender o que aconteceu

Junte, com o usuário e com o que estiver à mão:

- **O que aconteceu:** o gate barrou algo que estava certo, deixou passar algo errado, uma
  ferramenta quebrou, uma pergunta da instalação faltou, o agente achou um jeito de contornar uma
  regra, ou surgiu uma regra nova que valeria ter.
- **Onde:** número do PR, passo do workflow, trecho do log (`gh run view <id> --log-failed`),
  arquivo envolvido.
- **Qual a correção que resolveu**, se já houver uma.

Resuma em 3 a 5 linhas e confirme com o usuário antes de seguir.

## Passo 2. Separar o que é do projeto e o que é geral

Para cada parte do aprendizado, responda "isso aconteceria em outro projeto?":

| Se o aprendizado é sobre... | Normalmente é | Vai para |
| --- | --- | --- |
| Qual pasta é sensível neste sistema | Do projeto | `quality/risk-paths.json` |
| Uma regra de negócio ou de estilo do time | Do projeto | `REVIEW.md` |
| Um caminho a mais para proteger do agente | Do projeto | `quality/guard.config.json` |
| Uma promessa deste produto ("nada sai do navegador") | Do projeto, com ideia geral | Checagem no projeto; na skill, um exemplo em `references/checagens-do-produto.md` |
| Uma ferramenta que quebra numa stack (pnpm, Gradle, Python) | Geral | `references/stacks.md` e os modelos da peça certa: `testes` (testes, cobertura, mutação, e2e), `seguranca` (Gitleaks, audit, Semgrep, autorização) ou `setup-quality-gate` (estática, catraca, decisão) |
| Um defeito num script ou workflow | Geral | `templates/` da skill dona do arquivo (`testes.yml` é da `testes`, `seguranca.yml` da `seguranca`, o resto da `setup-quality-gate`) |
| Uma pergunta que faltou na entrevista | Geral | `references/perguntas.md` da peça do assunto |
| Um jeito novo de o agente contornar o gate | Geral | `guard.mjs`, `testes-do-gate.md` |
| Um critério de risco que vale para qualquer sistema | Geral | `references/riscos.md` |

Mostre ao usuário a separação, item por item, e espere a confirmação.

## Passo 3. Aplicar a parte do projeto

1. Crie uma branch no projeto: `chore/gate-aprendizado-<assunto>`.
2. Faça as mudanças (lista de risco, `REVIEW.md`, `guard.config.json`, checagem própria).
3. Se o guard bloquear, prepare o conteúdo e peça para o usuário aplicar (veja as Regras).
4. Abra o PR no projeto. Ele mexe em `quality/` ou nas regras, então é alto risco: o usuário revisa.

## Passo 4. Levar a parte geral para a skill

1. Descubra o repositório da skill: o campo `skillRepo` de `quality/gate.config.json`. Se não
   existir, pergunte ao usuário (o padrão é `MathSMB/forja`, o kit onde as skills do gate moram).
2. Clone numa pasta temporária, fora do projeto:
   ```bash
   gh repo clone <skillRepo> "$TMP/forja" -- --depth 20
   cd "$TMP/forja"
   git checkout -b fix/aprendizado-<assunto>
   ```
   As skills do gate ficam em `skills/setup-quality-gate/`, `skills/testes/`, `skills/seguranca/`,
   `skills/babysit-pr/` e `skills/registrar-aprendizado/`.
3. Faça a mudança de forma **geral**: sem nomes, caminhos ou regras do projeto de origem.
   Prefira acrescentar um item a uma referência existente a criar arquivo novo.
4. Se mudou script ou workflow, teste: `node --check` nos `.mjs`, YAML válido nos workflows, e
   rode o script com um exemplo pequeno, como a seção 18 do `docs/quality-gate/RELATORIO.md` descreve.
5. Registre em `docs/quality-gate/APRENDIZADOS.md` uma entrada nova no topo da tabela: data, origem (tipo de
   projeto, sem nome de cliente), o que aconteceu e o que mudou na skill.
6. Se o comportamento mudou, atualize a seção correspondente do `docs/quality-gate/RELATORIO.md`.
7. Commits pequenos em português (Conventional Commits) e PR no repositório da Forja (rode `npm test` antes) com
   Contexto, Mudanças, Como testar e Riscos.

## Passo 5. Fechar

Diga ao usuário, em poucas linhas:

- o que foi aplicado no projeto (link do PR);
- o que foi para a skill (link do PR);
- que, depois do merge na skill, os outros projetos recebem a melhoria com `npx github:MathSMB/forja init --blocos qualidade --forcar`
  e `/setup-quality-gate` (modo atualização).

Se nada for geral, diga isso e pare no passo 3. Nem todo aprendizado precisa subir.
