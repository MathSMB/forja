# babysit-pr

> Fica de babá de um PR aberto: espera o gate, lê o que falhou e o que os revisores pediram, corrige na branch e repete até ficar verde. Nunca faz merge.

| | |
| --- | --- |
| Bloco | 1 · Quality gate |
| Como chamar | `/babysit-pr 12`, "cuida desse PR até ficar verde" |
| Onde roda | Na conversa (ou numa sessão da IA na nuvem), na branch do PR |
| Usa IA no CI? | Não: ela é a IA, rodando fora do CI |
| Arquivos | [`skills/babysit-pr/`](../../skills/babysit-pr/) |

## Para que serve

Tirar de você o vai e volta de "o CI falhou, corrige, roda de novo". Quem faz o merge continua
sendo o robô (baixo e médio risco) ou você (alto risco).

## Quando usar

- Depois de abrir um PR num projeto com o gate.
- Quando um revisor deixou comentários para tratar.

## Como funciona

```text
situação do PR → espera o gate → lê o que falhou + comentários → corrige e faz push → espera de novo
(no máximo 3 rodadas, ou `correcao.maxRodadas`; depois, label precisa-humano e um comentário explicando o que falta)
```

1. Confere o PR (aberto? já tem `precisa-humano`?) e entra na branch.
2. Espera os checks (`gh pr checks --watch`).
3. Lê só os trechos de log que falharam e os relatórios juntados pelo job `decisao`.
4. Corrige de verdade, roda testes e lint locais, faz commits pequenos e push normal, e responde
   cada comentário tratado.
5. Gate verde: se foi mergeado, avisa; se é alto risco, diz que agora é com você.

**O que ela nunca faz:** pular, apagar ou enfraquecer teste, baixar limite, mexer no gate,
adicionar dependência, fazer merge, push na principal ou force push. Se a correção pedir uma dessas
coisas, ela explica no PR e põe `precisa-humano`.

## Exemplo

```text
Você: /babysit-pr 27
IA:   Rodada 1: catraca reprovou (duplicação subiu 0,4%). Extraí a função repetida. Push.
      Rodada 2: tudo verde. O PR tem risco-alto: está esperando a sua revisão.
```

## O que ela entrega

Commits na branch do PR, respostas aos comentários e um resumo: rodadas, o que mudou e o estado
final.

## O que precisa de você

Nada, a não ser que ela pare com `precisa-humano` ou que o PR seja de alto risco.

## Conversa com outras skills

- [`setup-quality-gate`](setup-quality-gate.md): ela trabalha para o gate ficar verde.
- [`issue-para-pr`](issue-para-pr.md): nos PRs que nasceram de uma issue, faz esse papel sozinha no GitHub.
- [`commit`](commit.md): os commits seguem o mesmo padrão.

## Para saber mais

- [`SKILL.md`](../../skills/babysit-pr/SKILL.md)
- [Relatório do gate, seção 3](../quality-gate/RELATORIO.md#3-skill-babysit-pr)
