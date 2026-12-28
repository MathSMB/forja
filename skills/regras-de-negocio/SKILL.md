---
name: regras-de-negocio
description: Mantém em cada projeto um registro único das regras de negócio (docs/regras-de-negocio.md), com código, origem e situação de cada uma, e monta esse registro a partir de um projeto que já tem código. Use quando o usuário disser uma regra do negócio, pedir "regras de negócio", "que regras o sistema segue?", "registra essa regra", ou quando outra skill da Forja mandar registrar.
argument-hint: "[montar | confirmar | conferir | <a regra>]"
---

# /regras-de-negocio

O usuário precisa de **um lugar só** para ver como o negócio dele funciona, e a IA, de um lugar para consultar antes de
decidir. A skill guarda o formato; **o conteúdo fica no projeto e nunca vai para a Forja**, nem para o diário dela.

Fale em português simples. `R` é `node "${CLAUDE_SKILL_DIR}/scripts/regras.mjs"`; em outra IA, use o caminho real.

Argumento: `$ARGUMENTS`. Uma regra = seções 1 e 2. `montar` = seção 3. `confirmar` = seção 4. `conferir` = `R conferir`.
Sem argumento: mostre o que o documento tem, em poucas linhas, e o que espera o usuário.

## 1. É regra de negócio?

**Se o sistema fosse trocado por papel e caneta, a regra continuaria valendo?**

| Tipo | Exemplo | Onde |
| --- | --- | --- |
| **Regra do negócio** | Desconto acima de 10% precisa do gerente | O documento |
| **Norma externa** | Lei, agência reguladora, contrato com fornecedor | O documento, em "Normas externas", com fonte |
| **Regra do sistema que o usuário percebe** | A lista mostra 200 itens | O documento, na seção dela |
| **Regra só técnica** | Tentar de novo 3 vezes se a rede cair | Na spec |
| **Decisão técnica** | Banco PostgreSQL | RFC, ADR e `docs/decisoes.md` |

Na dúvida, registre como regra do negócio e pergunte.

## 2. Registrar

`R criar` cria o documento, ou diz qual o projeto já tem: **use o que existe**, sem criar outro nem mudar o formato dele.

| Código | Regra | Origem | Situação |
| --- | --- | --- | --- |
| PED-01 | Desconto acima de 10% precisa da aprovação do gerente | usuário (26/12/2026) | o sistema faz |
| PED-02 | Pedido parado há 30 dias é cancelado | IA, a confirmar | o sistema faz |

- **Código:** 2 a 8 letras do assunto e um número. É fixo. Regra retirada vai para "Códigos retirados", e o número não volta.
- **Regra:** uma frase, com número e unidade. Duas condições independentes são duas regras.
- **Origem:** `usuário (data)`, `norma: [nome](link) (data)`, `fornecedor: documento`, `IA, a confirmar` ou `não confirmada`.
- **Situação:** `o sistema faz`, `faz diferente ou em parte` (e uma linha em "Diferenças a corrigir") ou `só consulta`.
- Regra que muda: altere a linha, anote no histórico e mude o código do sistema **no mesmo commit**.
- Regra nova que contradiz outra: não escolha. Mostre as duas ao usuário.

**Cuidados**

- Nunca invente regra, preço, prazo ou alíquota. Sem fonte, é `não confirmada`.
- Norma externa: leia a fonte oficial e ponha a data da leitura. Resumo de busca não basta: é `não confirmada`.
- Nada de dado pessoal nem segredo. Contrato confidencial fica fora: entra só a regra, se o usuário permitir.
- Repositório **público**? Avise antes de escrever a primeira regra: qualquer um vai poder ler.

## 3. Montar num projeto que já existe

1. `R criar`. Leia PRD, RFCs, `docs/decisoes.md`, specs, pedidos em `docs/prompts/` e os testes.
2. Leia o código onde as regras moram: validações, cálculos, prazos, limites, permissões, mudanças de situação.
3. **A origem diz de onde veio de verdade:**

   | O que você achou | Origem |
   | --- | --- |
   | O usuário disse, e está escrito num documento | `usuário (data)` |
   | Norma, com link que você abriu | `norma: ...` |
   | Só no código ou numa spec escrita pela IA | `IA, a confirmar` |
   | Ninguém sabe | `não confirmada` |

   Estar no código não prova que o usuário pediu.
4. Documento e código dizem coisas diferentes? Vai para "Diferenças a corrigir". Não corrija agora.
5. Mostre um resumo: quantas regras por assunto, as diferenças e as que esperam confirmação, das mais arriscadas
   (dinheiro, prazo legal, permissão) para as menos.

## 4. Confirmar as regras da IA

`R pendentes` lista. Mostre no máximo 10 por vez, em linguagem simples, com um exemplo. O usuário:

- **confirmou:** a origem vira `usuário (data)`;
- **corrigiu:** mude a regra, anote no histórico e, se o sistema faz diferente, em "Diferenças a corrigir";
- **não sabe:** `não confirmada`, e uma linha em "O que falta receber".

Nunca confirme por ele. "Ok" sobre outra coisa não confirma regra.

## Quem mais registra

`brainstorm` (normas do setor), `grill` e `rfc` (o que o usuário responde), `spec` (cita os códigos na linha `Regras:`) e
`tempo` (mostra as regras novas da IA no fim de cada bloco). Ao abrir um PR, um gancho avisa o que não bate.
