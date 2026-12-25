# analise

> Entra num projeto, com ou sem a Forja, acha o que deu errado com provas e diz, para cada problema, se a Forja barra, só orienta ou deixa passar.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | `/analise [o que incomodou]` |
| Onde roda | Na conversa, dentro do repositório do projeto; abre um PR de instalação |
| Usa IA no CI? | Não |
| Arquivos | [`skills/analise/`](../../skills/analise/) |

## Para que serve

A IA trabalhou por horas e algo não ficou bom, mas não está claro o quê. A análise olha o histórico e as conversas,
separa suspeita de fato e cruza cada problema com o que a Forja resolve. Assim você sabe se falta **instalar** uma
skill, **consertar** uma que falhou ou **criar** uma regra que ainda não existe.

## Quando usar

- Projeto feito **sem a Forja**: o que ela teria pego?
- Projeto em que você **mandou usar e não deu certo**: onde ela foi largada?
- Projeto **em andamento**: o que ligar agora, sem parar o trabalho?

**Quando não usar:** achar bug num PR específico (revisão de código), incidente em produção
([`observabilidade`](observabilidade.md)), ou saber o que falta fazer ([`features`](features.md)).

## Como funciona

![Fluxo da analise](../../skills/analise/fluxo.png)

```text
fatos do git e do GitHub (script) → conversas (script) → problemas com prova
→ cruzar com o mapa da Forja → instalar numa branch, com o diário → PR → relatório
→ você faz o merge e escolhe → issue, correção ou PR na Forja
```

1. **Fatos.** `analise.mjs fatos` mostra ritmo, testes, lint, uso da Forja, PRs, issues e CI, e lista sinais para
   investigar. Sinal é pergunta, não conclusão.
2. **Conversas.** `analise.mjs sessoes` resume o que foi pedido, as skills chamadas, os testes que falharam e o merge
   feito com a falha escondida.
3. **Problemas.** Valor, insistência, testes, defeito achado tarde, decisão sem dono e código difícil de manter.
4. **Cruzamento.** Cada problema recebe um veredito, conferido na skill:

| Veredito | O que fazer |
| --- | --- |
| Teria barrado | Instalar a skill |
| Falhou | Consertar a trava ou o jeito de chamar |
| Só orienta | Virar trava, se o caso se repete |
| Passou batido | Regra nova na Forja |

O mapa fica em [`references/cobertura.md`](../../skills/analise/references/cobertura.md) e também serve sozinho,
para saber o que a Forja cobre hoje.

5. **Instalação.** `analise.mjs preparar` põe a Forja numa branch própria, numa pasta à parte, e a IA abre o PR. Vem
   **depois** da análise, para não confundir o que já estava lá. Não muda o código do produto nem liga o gate.

Tudo numa chamada só, sem perguntas no caminho. Diga "só analisa" para não instalar.

## Exemplo

```text
Você: /analise deixei 2 horas sozinho e acho que perdeu tempo com teste
IA:   Não foi teste: 5 falhas em 45 rodadas, corrigidas em minutos. O problema foi outro:
      | Reservava 24 barras de um lote de 10 | commit abc123 | Passou batido | já corrigido | checagem de uso simultâneo |
      | 23 PRs sem revisão                   | PRs 1 a 23    | Teria barrado | instalar o gate | - |
      PR #24 instala a Forja, com 2 linhas no diário. O merge é seu. Quais viram issue?
```

## O que ela entrega

O relatório no chat, um PR com a Forja instalada e o diário preenchido e, só com o seu sim, issues, correções e a análise guardada
em `docs/forja/analises/`.

## O que precisa de você

- `gh` logado, para ler PRs, issues e CI. Sem ele, a análise segue só com o git.
- As conversas: ela lê as do computador em que roda. Na nuvem, as sessões que a sua conta mostra.
- O merge do PR que ela abre. Diário e travas só valem depois dele, numa sessão nova.

**Projeto que ainda não tem a skill?** Abra uma sessão nele e cole:

```text
Clone https://github.com/MathSMB/forja numa pasta temporária, leia skills/analise/SKILL.md e siga neste projeto.
O que me incomodou: <escreva aqui>
```

**Limite:** o script reconhece padrões de texto e pode deixar passar comando escondido dentro de outro script. Quem
conclui é a IA, lendo a prova.

## Conversa com outras skills

- [`registrar-aprendizado`](registrar-aprendizado.md): recebe as anotações e as transforma em issue e PR na Forja.
- [`setup-quality-gate`](setup-quality-gate.md), [`testes`](testes.md), [`seguranca`](seguranca.md): o que instalar quando
  o veredito é "teria barrado".
- [`features`](features.md): o quadro do que falta.

## Para saber mais

- [`SKILL.md`](../../skills/analise/SKILL.md): o roteiro completo que a IA segue.
