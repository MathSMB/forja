# Banco de perguntas da entrevista

Use só as perguntas que a análise do projeto não respondeu. Em cada uma, traga uma proposta
pronta e o motivo em uma frase. O objetivo é adaptar o gate ao projeto, não preencher formulário.

## Rodada 1: o projeto e o risco

1. **Do que se trata o projeto e quem usa?**
   Ajuda a calibrar o risco. Um sistema de clínica tem dado sensível; um app pessoal de tarefas,
   quase nada.
2. **Quais áreas lidam com dinheiro, dados pessoais ou acesso?**
   Mostre as pastas que a análise marcou como sensíveis e pergunte se falta alguma ou se alguma
   foi marcada por engano.
3. **Existe código compartilhado usado por essas áreas sensíveis?**
   Exemplo: `src/utils/calculos.ts` usado pelo financeiro. Esse código sobe para alto risco.
4. **Existe uma promessa do produto que o código nunca pode quebrar?**
   Exemplo: "nenhum arquivo do usuário sai do navegador". Vira uma checagem automática do gate
   (veja `checagens-do-produto.md`). Procure pistas no README antes de perguntar.
5. **O projeto vai ser entregue a um cliente ou mantido por outras pessoas?**
   Se sim, a regra de PR pequeno e a revisão do alto risco ficam mais importantes.

## Rodada 2: testes e segurança

Faça aqui as perguntas de `../testes/references/perguntas.md` e de
`../seguranca/references/perguntas.md` que a análise não respondeu (fluxos principais, mínimos de
cobertura e mutação, e2e agora ou depois, rotas públicas, revisão de segurança por IA).

## Rodada 3: operação

6. **Quem revisa os PRs de alto risco e a amostragem semanal?**
   Normalmente o próprio usuário. Se houver mais alguém, anote para o CODEOWNERS futuro.
7. **Tem deploy automático quando algo entra na branch principal?**
    Se sim, avise: merge feito pelo robô com o token automático do GitHub não dispara outros
    workflows. O deploy precisa ser disparado também pelo `workflow_run` do `auto-merge`.
8. **Alguma regra do time que o revisor deve cobrar?**
    Vai para a seção "Regras específicas do projeto" do `REVIEW.md`.

## Rodada 4: intenção (RFC/ADR)

9. **Onde ficam os RFCs e ADRs do projeto?**
    Procure antes (`docs/adr`, `docs/rfc`, `adr/`, `.spec/`). Essas pastas entram em alto risco:
    documento de decisão só entra com o usuário aprovando.
10. **O campo `RFC/ADR:` deve ser obrigatório em todo PR?**
    Padrão: não (`exigirCampo: false`). Sem o campo, a conferência só não roda.
11. **Vai usar chave da API ou a assinatura do Claude na conferência?**
    Assinatura: `CLAUDE_CODE_OAUTH_TOKEN`, gerado com `claude setup-token`. Padrão: a assinatura,
    se o usuário tiver plano Pro, Max ou superior.

12. **Toda funcionalidade nova vem com spec aprovada antes do código?**
    Padrão: sim. O campo `Spec:` é obrigatório no PR (`spec.exigirCampo: true`), e `n/a` vale para correção
    e mudança pequena. Quem escreve a spec é a skill `spec`.

13. **O robô pode fazer o merge de risco baixo e médio, ou todo merge é seu?**
    Padrão: o robô faz (`mergeSempreHumano: false`). Com `true`, ele só avisa que o gate passou.

## Rodada 5: telas (só se o projeto tiver tela)

14. **O projeto tem design system? Onde ficam os componentes e os tokens?**
    Procure antes (`design/tokens.json` da skill `design`, `src/components/ui/`, `components.json` do shadcn,
    tema do Tailwind). Se tiver, componente novo nessa pasta sai do merge automático. Se não tiver, não
    entra regra nenhuma; sugira a skill `design`.
15. **Mudança de tela vem com duas propostas para você escolher?** (só se a resposta 14 for sim)
    Padrão: não. Com sim, todo PR que muda tela espera você.

## Quando o usuário não souber responder

Escolha o lado mais seguro e registre no relatório final:
- área em dúvida: médio risco (ou alto, se mexer com dinheiro ou dado pessoal);
- rota em dúvida: protegida;
- limites em dúvida: os valores padrão do SKILL.md.
