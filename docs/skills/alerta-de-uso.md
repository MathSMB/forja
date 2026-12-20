# alerta-de-uso

> Quando o limite de uso da IA está acabando, salva um documento de memória da tarefa para continuar depois sem perder contexto.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | Sozinha, quando aparece o aviso de limite; ou "alerta de uso", "salva a memória da tarefa" |
| Onde roda | Na conversa; grava em `memoria-da-ultima-tarefa/` do projeto |
| Usa IA no CI? | Não |
| Arquivos | [`skills/alerta-de-uso/`](../../skills/alerta-de-uso/) |

## Para que serve

O limite semanal ou de sessão pode acabar no meio de uma tarefa. Sem registro, a próxima sessão
começa do zero. A skill deixa tudo escrito, de forma que alguém sem nenhum contexto (outra IA ou
você) consiga continuar.

## Quando usar

- Aparece o aviso de limite ("approaching usage limit", "95% used") ou você avisa que falta ~5%.
- Antes de uma pausa longa.

Ela não consegue ler o percentual de uso sozinha: age quando o aviso aparece ou quando você chama.

## Como funciona

```text
avisa → termina o passo atual (commit wip, nunca na main) → grava o documento → atualiza ULTIMA.md → diz o caminho
```

1. Avisa em uma linha que vai salvar a memória.
2. Termina o passo atual sem deixar arquivo pela metade; mudança de código vira commit
   `wip: <resumo>` na branch atual.
3. Grava `memoria-da-ultima-tarefa/AAAA-MM-DD_HHMM_<tarefa>.md` na raiz do projeto e copia para
   `ULTIMA.md`.
4. O documento tem: contexto, o que foi feito, o que estava em andamento, próximos passos em
   ordem, decisões tomadas e pendentes, comandos úteis, riscos e um prompt pronto para retomar.

## Exemplo

```text
(aparece o aviso: 95% do limite semanal usado)
IA:   Limite de uso perto do fim. Vou salvar a memória da tarefa antes de parar.
      Salvo em memoria-da-ultima-tarefa/ULTIMA.md. Próximo passo: terminar o teste do filtro.
(na semana seguinte, numa nova sessão)
Você: Leia memoria-da-ultima-tarefa/ULTIMA.md e continue a partir dos Próximos passos.
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `memoria-da-ultima-tarefa/ULTIMA.md` | A última memória: abra primeiro ao retomar |
| `memoria-da-ultima-tarefa/AAAA-MM-DD_HHMM_*.md` | Histórico (nunca é apagado) |

Nunca inclui senha, token ou conteúdo de `.env`; só diz onde ficam.

## O que precisa de você

Nada.

## Conversa com outras skills

- [`orquestrar-ias`](orquestrar-ias.md): tem o mesmo cuidado para o limite do orquestrador
  (`.orquestra/RETOMAR.md`), para outra IA continuar na hora.

## Para saber mais

- [`SKILL.md`](../../skills/alerta-de-uso/SKILL.md): o modelo completo do documento.
