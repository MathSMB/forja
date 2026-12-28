# Formato da spec

É o formato do [OpenSpec](https://github.com/Fission-AI/OpenSpec) (MIT), só Markdown. A Forja escreve e
lê direto; a CLI dele é opcional (`npx @fission-ai/openspec validate <nome> --strict`). Os títulos ficam em
inglês porque é o que a CLI reconhece; o texto é em português.

```text
openspec/
  specs/<capacidade>/spec.md            como o sistema se comporta hoje (specs vivas)
  changes/<nome-da-mudanca>/
    proposal.md                         SPEC: o que e por quê
    specs/<capacidade>/spec.md          CONTRATO: requisitos e cenários que provam que ficou pronto
    design.md                           PLANO: como (pule se for simples)
    tasks.md                            PLANO: tarefas em ordem
  changes/archive/<data>-<nome>/        mudanças entregues
```

`<nome-da-mudanca>`: verbo e assunto em kebab-case, sem acento (`adiciona-cupom`). `<capacidade>`: o
comportamento, e não a tarefa (`carrinho`, `login`), porque a spec viva dura mais que a mudança.

## proposal.md

```markdown
# Cupom de desconto

## Why
O time comercial dá desconto por fora do sistema, e o financeiro ajusta à mão toda semana.

## What Changes
- O carrinho aceita um cupom por pedido.
- **Fora de escopo:** cupom por produto, cupom acumulado, tela de cadastro.

## Capabilities
### New Capabilities
- `cupom`: validação e aplicação de cupom no carrinho.
### Modified Capabilities

## Impact
`src/carrinho/`, tabela nova `cupons`. RFC/ADR: ADR-0004.

Regras: CUP-01, CUP-02
```

## specs/cupom/spec.md (o contrato)

```markdown
# Spec Delta

## Purpose
Permite que o cliente aplique um cupom válido e pague menos, sem ajuste manual do financeiro.

## ADDED Requirements

### Requirement: Aplicar cupom válido
O sistema DEVE (MUST) descontar do total a porcentagem do cupom válido, arredondando para centavos.

#### Scenario: Cupom de 10%
- **GIVEN** um carrinho de R$ 100,00 e o cupom PROMO10, de 10%, válido hoje
- **WHEN** o cliente aplica PROMO10
- **THEN** o total passa a ser R$ 90,00

#### Scenario: Cupom vencido
- **GIVEN** o cupom PROMO10 vencido ontem
- **WHEN** o cliente aplica PROMO10
- **THEN** o total não muda e aparece "Cupom vencido"
```

- Um comportamento por requisito, com `MUST` ou `SHALL`, em até 500 caracteres.
- Cada cenário vira pelo menos um teste. Número e texto exatos, não adjetivo ("rápido", "correto").
- Caminho feliz **e** bordas: vazio, limite, valor inválido, repetido, sem permissão, serviço fora do ar.
- Só o que se vê de fora. Nome de classe, biblioteca e tabela vão no `design.md`.
- Mudar um requisito que existe: `## MODIFIED Requirements`, com o bloco inteiro copiado e editado.
  Tirar: `## REMOVED Requirements`, com **Reason** e **Migration**.
  Renomear: `## RENAMED Requirements`, com `- FROM: ` e `- TO: ` e o título completo entre crases.
- Nada muda para quem usa (refatoração)? Sem `specs/`, e `skip_specs: true` no `.openspec.yaml`.

## design.md

`## Context`, `## Goals / Non-Goals`, `## Decisions` (escolha, motivo, alternativa descartada) e
`## Risks / Trade-offs`. Só quando há decisão técnica, migração, dependência nova ou risco de segurança.
Decisão estrutural não nasce aqui: vai para a `rfc`.

## tasks.md

```markdown
# Tasks

## 1. Regra do cupom
- [ ] 1.1 Validar e aplicar o cupom em `src/carrinho/cupom.ts`; testes dos cenários "Cupom de 10%" e "Cupom vencido"
```

Cada tarefa cabe numa sessão, diz como saber que acabou e já traz o seu teste (não junte os testes no fim).
