---
name: features
description: Quadro do histórico de features de um projeto, dividido por fase (MVP, V2, V3, V4…). Mostra onde está o código (pasta, branch, último commit, remoto), o que já foi feito (✅), o que está em andamento (🚧) e o que falta (⏳), com o que cada feature faz e o que fica de fora por enquanto. Use quando o usuário chamar "features", "/features", "ativar features", ou pedir "o quadro de features", "o que foi feito e o que falta", "histórico de features", "em que fase estamos" de um projeto.
---

# features

Gera, para o projeto atual (ou o que o usuário nomear), um **quadro de acompanhamento de features por fase**, sempre no mesmo formato. O objetivo é o usuário bater o olho e saber: onde está o código, o que já funciona, o que vem a seguir e o que ficou de fora de propósito.

Tudo em **português do Brasil**, frases curtas, sem jargão desnecessário.

## Passo 1: descobrir o projeto

- Use a pasta de trabalho atual. Se o usuário nomear outro projeto, procure a pasta (memória, `MEMORY.md`, a pasta do usuário). Se houver dúvida real entre dois projetos, pergunte qual.
- Fontes, nesta ordem de confiança:
  1. **O código e o git** (o que existe de fato): `git log --oneline --decorate`, `git status --short`, `git remote -v`, branches; rotas, telas, módulos, scripts e testes.
  2. **Documentos do projeto**: README (seção de roteiro), docs, planos, relatórios de brainstorm.
  3. **Memória** do Claude sobre o projeto e o que foi decidido nesta conversa.
- Nunca marque ✅ só porque um documento diz que está pronto: confirme que o código existe. Se der para rodar os testes rápido (menos de ~2 minutos), rode e cite o resultado; se não rodar, diga que não rodou.
- Se o projeto **não tem roteiro em fases** escrito, monte um a partir do que existe e do objetivo do produto, e avise que as fases futuras são proposta sua.

## Passo 2: montar a resposta (formato fixo)

### Seção 1: `## Onde está o código`

Tabela de duas colunas sem título (`| | |`):

| | |
|---|---|
| Pasta | caminho completo |
| Branch | branch atual |
| Último commit | hash curto + mensagem |
| Remoto (GitHub etc.) | URL, ou "Nenhum: só no seu computador" |
| Pendências | arquivos não commitados, ou "Nenhuma" |

### Seção 2: `## O que já existe e o que falta, por fase`

Comece com a legenda: `Legenda: ✅ feito · 🚧 em andamento · ⏳ falta`

Uma subseção `###` por fase, na ordem (ex.: **MVP parte 1**, **MVP parte 2**, **V2**, **V3**, **V4**; use os nomes de fase que o projeto já usa). No título da fase, entre parênteses, uma pista curta do que a caracteriza: "(feita)", "(próxima, tudo no navegador)", "(servidor, contas e pagamento)", "(mais tarde)".

Colunas das tabelas:

- **Fase concluída:** `Feature | Situação | O que faz / observações`
- **Fase atual ou a próxima:** `Feature | Situação | O que fará | O que fica de fora por enquanto`
- **Fases futuras:** `Feature | Situação | O que fará`

Regras das linhas:
- Uma linha por feature que o usuário reconheceria (uma tela, uma ferramenta, uma capacidade), não por arquivo.
- Inclua também a base do projeto quando existir (estrutura, motor/núcleo, testes), na fase em que foi feita.
- "O que faz" em linguagem de uso: o que a pessoa consegue fazer. Detalhes técnicos só quando explicam uma escolha (por exemplo "via LibreOffice", "no servidor").
- "O que fica de fora" deixa claro o corte consciente, e para qual fase foi empurrado quando se sabe.
- Números concretos quando houver (quantidade de testes, de páginas, de rotas).

### Seção 3: fechamento

- Uma linha **Resumo:** quantas features da fase atual estão prontas de quantas, e o que muda na próxima fase (ex.: "a partir da V2 entra o servidor").
- Se houver algo que só o usuário decide (subir para o GitHub, escolher a próxima fase), feche com **uma** pergunta curta. Se não houver, não invente pergunta.

## Checklist antes de responder

- [ ] Os dados de git vieram de comando rodado agora, não da memória.
- [ ] Todo ✅ foi conferido no código.
- [ ] Toda fase tem a legenda aplicada e a coluna certa para seu tipo (concluída, atual/próxima, futura).
- [ ] A fase atual/próxima tem a coluna "O que fica de fora por enquanto".
- [ ] Tem a linha de resumo.
- [ ] Texto em pt-BR, com acentos.

## Exemplo de trecho (formato)

```markdown
### MVP, parte 1 (feita)
| Feature | Situação | O que faz / observações |
|---|---|---|
| Juntar | ✅ | Vários PDFs, ordem por arrastar ou pelas setas, recusa o que não é PDF |

### MVP, parte 2 (próxima, tudo no navegador)
| Feature | Situação | O que fará | O que fica de fora por enquanto |
|---|---|---|---|
| Comprimir (simples) | ⏳ | Reduzir resolução das imagens e limpar o arquivo | Compressão forte por níveis (V2, no servidor) |

### V2 (servidor, contas e pagamento)
| Feature | Situação | O que fará |
|---|---|---|
| OCR | ⏳ | Escaneado vira pesquisável, com português |
```
