---
name: "alerta-de-uso"
description: "Use quando o limite de uso (semanal ou de sessão) estiver perto do fim (~5% restante ou aviso de limite) ou quando pedirem 'alerta de uso': salva memória da tarefa em memoria-da-ultima-tarefa/."
---

# Alerta de uso

Objetivo: quando o limite de uso estiver acabando, avisar o usuário e salvar um documento de memória detalhado para retomar o trabalho depois da renovação, sem perder contexto.

## Quando disparar
- Aparece um aviso de limite de uso (ex.: "approaching usage limit", "95% used", "resets in…") ou o usuário informa que falta ~5% do limite semanal.
- O usuário pede "alerta de uso" / "salvar memória da tarefa".
- Antes de uma pausa longa ou interrupção conhecida.

Observação: a skill não consegue ler sozinha o percentual de uso da conta. Ela age quando o aviso aparece na sessão ou quando o usuário a chama.

## Passos
1. **Avisar** o usuário em uma linha: "Limite de uso perto do fim. Vou salvar a memória da tarefa antes de parar."
2. **Terminar o passo atômico atual** (não deixar arquivo pela metade). Se houver alterações de código não commitadas, fazer commit WIP na branch atual com mensagem `wip: <resumo>` (nunca na main, nunca push forçado).
3. **Descobrir a pasta do projeto atual**: a raiz do repositório git (`git rev-parse --show-toplevel`) ou, sem git, o diretório de trabalho atual. Criar `memoria-da-ultima-tarefa/` dentro dela se não existir. Cada projeto tem a sua própria pasta; nunca salvar em um lugar global.
4. **Escrever o documento** `memoria-da-ultima-tarefa/AAAA-MM-DD_HHMM_<slug-da-tarefa>.md` e atualizar `memoria-da-ultima-tarefa/ULTIMA.md` com o mesmo conteúdo (é o arquivo a abrir primeiro ao retomar).
5. **Confirmar** ao usuário o caminho do arquivo e o próximo passo em uma frase.

## Modelo do documento
```markdown
# Memória da última tarefa — <título>
Data/hora: <data hora fuso>
Projeto: <nome / caminho>
Branch: <branch> · último commit: <hash> <mensagem>

## Contexto resumido
O que é o projeto e o objetivo desta tarefa (3–6 linhas).

## O que já foi feito
- Itens concluídos, com arquivos, commits, PRs e issues (links).

## Em andamento no momento da pausa
- O que estava sendo feito, até onde chegou, o que ficou pela metade.

## Próximos passos (em ordem)
1. Passo detalhado: o quê, onde (arquivos), como, e como saber que terminou.
2. ...

## Decisões tomadas e pendentes
- Decisões já tomadas (com o porquê) e onde estão registradas.
- Perguntas pendentes ao usuário.

## Comandos úteis para retomar
- Como subir o ambiente, rodar testes, etc.

## Riscos e cuidados
- Coisas fáceis de esquecer ou quebrar.

## Prompt para retomar
Texto pronto para colar numa nova sessão: "Leia memoria-da-ultima-tarefa/ULTIMA.md e continue a partir dos Próximos passos."
```

## Regras
- Escrever em PT-BR, detalhado e autoexplicativo: quem ler sem nenhum contexto deve conseguir continuar.
- Não incluir senhas, tokens ou conteúdo de `.env`; citar apenas onde ficam.
- Não apagar memórias antigas; só sobrescrever `ULTIMA.md`.
- Ao retomar uma sessão no projeto, se existir `memoria-da-ultima-tarefa/ULTIMA.md`, ler antes de começar.
