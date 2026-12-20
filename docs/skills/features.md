# features

> Mostra num quadro só onde está o código do projeto, o que já foi feito, o que está em andamento e o que falta, fase por fase.

| | |
| --- | --- |
| Bloco | 4 · Documentação e decisão |
| Como chamar | `/features`, "o que foi feito e o que falta", "em que fase estamos" |
| Onde roda | Na conversa (lê o git, o código e os docs; não muda nada) |
| Usa IA no CI? | Não |
| Arquivos | [`skills/features/`](../../skills/features/) |

## Para que serve

Bater o olho e saber o estado do projeto sem abrir nada: em que pasta e branch ele está, se tem
coisa sem commit, o que já funciona, o que vem agora e o que ficou de fora de propósito.

## Quando usar

- Ao voltar para um projeto depois de um tempo.
- Para decidir a próxima fase.

**Quando não usar:** você quer métricas de PR (tempo até o merge, quanto o gate barra). Isso é o
painel da [`observabilidade`](observabilidade.md).

## Como funciona

```text
git e código (o que existe) → docs e roteiro (o que foi planejado) → memória → quadro em formato fixo
```

1. **Descobrir o projeto** e ler, nesta ordem de confiança: o código e o git, os documentos, a
   memória da IA.
2. **Conferir cada ✅ no código.** Documento dizendo "pronto" não basta. Se os testes rodam em
   menos de 2 minutos, roda e cita o resultado.
3. **Montar o quadro**: "Onde está o código", depois uma tabela por fase (MVP, V2, V3...) com a
   legenda ✅ feito · 🚧 em andamento · ⏳ falta. A fase atual tem a coluna "O que fica de fora
   por enquanto".
4. **Fechar** com uma linha de resumo e, só se houver decisão sua, uma pergunta.

Se o projeto não tem roteiro em fases, ela propõe um e avisa que as fases futuras são proposta.

## Exemplo

```text
Você: /features
IA:   ## Onde está o código
      | Pasta | C:\...\app-pdf |  | Branch | main | ...
      ### MVP, parte 1 (feita)
      | Juntar | ✅ | Vários PDFs, ordem por arrastar |
      ### MVP, parte 2 (próxima, tudo no navegador)
      | Comprimir | ⏳ | Reduzir imagens | Compressão forte (V2) |
      Resumo: 6 de 9 features do MVP prontas; a partir da V2 entra o servidor.
```

## O que ela entrega

O quadro na conversa. Nada é gravado.

## O que precisa de você

Nada.

## Conversa com outras skills

- [`brainstorm`](brainstorm.md) e [`rfc`](rfc.md) produzem o roteiro em fases que ela lê.

## Para saber mais

- [`SKILL.md`](../../skills/features/SKILL.md): o formato exato e o checklist.
