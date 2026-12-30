# tempo

> Deixa a IA desenvolvendo sozinha por horas, em blocos de 2, com um plano que você aprova uma vez, um trilho passo a passo e travas por script.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | `/tempo 4h [objetivo]`, ou "desenvolve por 4 horas" |
| Onde roda | Na conversa, com ganchos do Claude Code no projeto |
| Usa IA no CI? | Não |
| Arquivos | [`skills/tempo/`](../../skills/tempo/) |

## Para que serve

Quando a IA recebe "2 horas, pode fazer tudo", ela tende a inventar funcionalidade pequena, largar o processo e achar
o defeito grave no fim. A `tempo` combina com você o que vale a pena, em ordem, e segura a IA nesse trilho.

## Quando usar

- Deixar a IA trabalhando enquanto você faz outra coisa, de 1 a 10 horas.
- Comece com 2 horas num projeto; depois de dar certo, aumente.

**Quando não usar:** uma funcionalidade só ([`spec`](spec.md)), uma issue só
([`issue-para-pr`](issue-para-pr.md)), ou decisão de arquitetura em aberto ([`rfc`](rfc.md)).

## Como funciona

![Fluxo da tempo](../../skills/tempo/fluxo.png)

```text
perguntas (1 rodada) → plano em blocos → você responde "aprovado"
→ cada item: spec → teste falhando → código passando → segurança → tela → commit
→ revisão a cada 3 itens → fecha o bloco com todos os testes → PR + regras da IA para você confirmar → próximo bloco → relatório
```

**O que o script trava, com os ganchos ligados:**

| Regra | Como |
| --- | --- |
| Só começa com a sua aprovação | O gancho lê a **sua** mensagem; a IA não registra por você |
| Só começa com a sua resposta em cada tecnologia difícil de trocar | Lê as RFCs em vigor ao planejar e ao começar; sem RFC, o plano declara. Tudo aparece na tabela que você aprova |
| Só começa com as travas vivas | O próprio gancho marca presença na hora de começar |
| Spec e teste antes do código | Barra a edição de código antes da hora |
| Teste falhando não passa | O script roda o comando ele mesmo |
| Teste não some nem é pulado | Conta antes e depois |
| Não insiste no mesmo erro | 3 tentativas ou 15 minutos: estaciona o item |
| Máquina cheia não vira defeito | Tempo esgotado é contado à parte; o item pode voltar para a fila uma vez |
| Código que já veio pronto também prova o teste | O script tira o código, vê o teste falhar e devolve, mesmo se for interrompido |
| PR não fica largado vermelho | Lê o CI ele mesmo; o turno não encerra sem conferir, e desiste depois de 3 envios vermelhos |
| Nada novo no fim do bloco | Últimos 20% são só para fechar |
| Merge e push na principal são seus | Barra o comando |
| Não se perde quando o contexto é resumido | Devolve objetivo e passo atual |
| Não para no meio, nem gira em falso | Lembra até 3 vezes sem avanço; depois deixa parar |

**O que depende de você ou da IA:** se a lista é boa, se a spec é boa e se a revisão foi séria. O script confere que há resposta para cada
tecnologia, não que ela é sua: leia a lista antes de aprovar. As travas leem comando
como texto: barram esquecimento e descuido, não um script feito para fugir.

## Exemplo

```text
Você: /tempo 4h
IA:   (uma rodada de perguntas, com recomendação)
      | Bloco | O que vou fazer | Pronto quando |
      | 1 | Cancelar obra; Desfazer pagamento; revisão | todo erro comum se desfaz pela tela |
      | 2 | Importar extrato; revisão | um extrato de exemplo fecha com as contas |
      Fica fora: feriados, logotipo. Depende de você: vidraceiro validar as folgas.
Você: aprovado
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `docs/forja/tempo/<data>.json` | Plano, andamento e o que foi barrado |
| `docs/forja/tempo/<data>.md` | O relatório |
| `.claude/settings.json` | Os ganchos, quietos quando não há turno |

## O que precisa de você

- Instalar no projeto com `npx github:MathSMB/forja init --blocos rotina` e **abrir uma sessão nova** do Claude Code.
- Uns 10 minutos no começo, para responder e aprovar.
- Revisar e fazer o merge de cada PR. Diga "pare" para pausar.
- O limite do seu plano pode acabar antes do tempo. O andamento fica salvo: abra outra sessão e chame `/tempo`.

## Conversa com outras skills

- [`grill`](grill.md), [`spec`](spec.md), [`testes`](testes.md), [`seguranca`](seguranca.md), [`gravar-demo`](gravar-demo.md) e
  [`commit`](commit.md): são os passos do trilho. Instale os blocos 1 e 4 junto.
- [`babysit-pr`](babysit-pr.md): como ler e consertar o CI vermelho do PR do bloco.
- [`registrar-aprendizado`](registrar-aprendizado.md): o que as travas barram vai para o diário.
- [`analise`](analise.md): para olhar um turno que não saiu como o esperado.
- [`setup-quality-gate`](setup-quality-gate.md): com ele, o robô continua fazendo o merge por risco.

## Para saber mais

- [`SKILL.md`](../../skills/tempo/SKILL.md): o roteiro completo que a IA segue.
