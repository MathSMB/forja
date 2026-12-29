# Mapa de um projeto que já existe

É a documentação do sistema **como ele é hoje**. Não é RFC: a RFC propõe uma mudança, e aqui nada muda. Serve para quem
chega (pessoa ou IA) entender o projeto em dez minutos. Não precisa de aprovação, mas precisa de prova.

## Regras

- Só leitura no código. Defeito que aparecer vai para o pente fino, não é corrigido no caminho.
- Cada afirmação cita o arquivo. O que você deduziu entra como "parece que", e o que não achou, em "Riscos e dúvidas".
- Não invente o motivo de uma decisão antiga. "Não sei por que" é resposta boa.
- Nada de senha, dado de cliente ou valor de `.env`: só o nome da variável.
- Já existe README ou documento de arquitetura? Confira contra o código, cite e complete. Não copie.

## 1. Levantar

Leia o manifesto de pacotes, a entrada do sistema, rotas, banco e migrações, workflows, testes e o histórico recente do git.
Escreva `docs/mapa-do-projeto.md`, com estes títulos (o script confere):

```markdown
# Mapa do projeto
Levantado em <data>, no commit <hash curto>.

## O que o sistema faz
Em linguagem simples: para quem, e as funções que existem hoje.

## Tecnologias
| Parte | O que usa | Versão | Onde | Trocar é |
| --- | --- | --- | --- | --- |

## Como está organizado
Diagrama Mermaid das partes e uma linha por pasta importante. O caminho de um pedido, do clique ao banco.

## Dados
O que guarda, onde, e o que é pessoal ou sensível.

## Integrações
Serviços de fora, o que passa por eles e o que acontece quando caem. Variáveis de ambiente, só os nomes.

## Como rodar e testar
Comandos que você **rodou**, e o que aconteceu.

## Riscos e dúvidas
O que é frágil, o que ninguém explica e o que perguntar ao time.
```

Confira: `node <pasta da skill>/scripts/trilho.mjs mapa`. Regra do negócio que aparecer no código vai para o registro, com
`../../regras-de-negocio/SKILL.md`, se existir.

## 2. Rodar os testes que existem

Sem tocar em serviço externo nem em banco de verdade. Conte quantos passam, falham e são pulados, e o que nenhum teste
cobre: comece por dinheiro, login e dado pessoal. Não roda? Escreva por quê.

## 3. Propor

Mostre o resumo do mapa em até uma tela e proponha, nesta ordem, para ele escolher:

1. **Testes do jeito da Forja** no que é mais arriscado e está sem nenhum. Eles registram o que o sistema faz **hoje**, certo
   ou errado, para uma mudança futura não quebrar sem ninguém ver. Teste que revela defeito vira issue, não é ajustado para
   passar. É trabalho de risco baixo.
2. **Pente fino:** `../../analise/SKILL.md`, se instalada: problemas com prova e o que a Forja teria barrado.
3. **Conferência em todo PR:** `testes` e `seguranca` no CI.

O mapa vai num PR só de documentação. Ele envelhece: mudou tecnologia, banco ou integração, atualize no mesmo PR.
