---
name: brainstorm
description: Pesquisa profunda de uma ideia de produto/app/negócio que o usuário quer construir, no estilo "quero fazer um app tipo X". Faz varredura exaustiva de features dos produtos de referência, preços e modelo de negócio, stack técnica, armadilhas de licença/regulação, diferenciais (com foco no Brasil), roadmap em fases e riscos, entregando um relatório estruturado com fontes; e, na sequência, o levantamento da stack de tecnologias por camada (com a decisão de licença/modelo que muda as regras). Use quando o usuário pedir "brainstorm", "ativar brainstorm", "/brainstorm", disser que tem interesse em fazer algo parecido com um produto existente e pedir para pesquisar com profundidade / fazer varredura de features, ou, depois de um brainstorm, perguntar "quais seriam as techs?".
---

# brainstorm

Transforma uma ideia ("App tipo UPDF + iLovePDF", "um Notion para clínicas", "marketplace de X") em um estudo de viabilidade e produto **baseado em pesquisa real**, não em memória. O resultado é um relatório em chat, em português, com tabelas, diagrama de arquitetura, roadmap e fontes.

## Princípios

- **Pesquise, não lembre.** Toda afirmação sobre features, preços, limites, licenças e mercado vem de busca/leitura de página feita nesta sessão. O conhecimento prévio serve só para saber *o que* procurar.
- **Fonte oficial primeiro.** Para lista de features e preços, leia as páginas oficiais (home, pricing, tech-spec/features) — não se contente com o resumo do buscador. Use o agente `web-fetch` pedindo lista **exaustiva**, agrupada pelas categorias que o próprio site usa.
- **Desconfie e sinalize.** Quando fontes divergem (preços, tamanho de mercado), mostre a faixa e diga que divergem. Marque conteúdo de fornecedor/patrocinado como tal. Datar preços ("no dia da consulta").
- **Ache o insight que diferencia.** O relatório tem que dizer coisas que não são óbvias: onde os concorrentes são de fato diferentes por dentro, qual é a feature mais difícil e por quê, que licença/regra pode matar o projeto.
- **Não escreva código** nesta skill. Ela termina em relatório, nas escolhas do usuário (Passo 4.5) e, se pedido, na stack do Passo 5.
- Português com acentuação correta; termos técnicos no original.

## Passo 0 — Entender a ideia

Extraia do pedido: (a) os produtos de referência citados (ex.: UPDF, iLovePDF); (b) o tipo de produto (app desktop, web, mobile, SaaS, marketplace, serviço físico…); (c) o público, se dito. Se não houver referência citada, descubra 2–3 líderes da categoria na primeira rodada de buscas. As perguntas ao usuário ficam para o Passo 0.5.

Crie a lista de tarefas com as etapas abaixo, se a sua ferramenta tiver uma.

Os nomes de ferramenta citados aqui (`WebSearch`, `web-fetch`) são do Claude Code. Em outra IA, use a busca na web e a leitura de página que ela tiver.

## Passo 0.5 — Grill de foco (antes de pesquisar)

Use a `grill` no modo `foco`: uma rodada, até 5 perguntas, cada uma com a sua recomendação. **A primeira é sempre o que mais importa para ele neste produto**, com exemplos: "o que faria você dizer 'ficou do jeito que eu queria'? O orçamento sair bonito, sair rápido ou o preço sair certo?". A resposta manda na aposta do Passo 4.5. Cubra só o que muda a pesquisa: o problema que ele quer resolver, para quem, se é negócio ou uso próprio, limite de tempo e dinheiro, e o que ele já sabe que não quer. Pule o que o pedido já respondeu. Se ele disser "pode pesquisar direto", siga com as recomendações e declare no relatório o que foi suposto.

Para usar a `grill`, abra e siga `../grill/SKILL.md`, na pasta ao lado desta (não basta citar o nome: leia o arquivo).

## Passo 0.7 — Endereços (antes de pesquisar)

A rede do ambiente pode bloquear sites. Descubra agora, não no meio:

1. Liste os endereços oficiais que vai ler: site e preços de cada referência, órgãos e normas do setor.
2. Tente abrir todos de uma vez. Não insista no que a rede recusou.
3. Algum bloqueado? **Peça a liberação de todos numa mensagem só**, com a lista pronta para copiar e o que cada um acrescenta. Diga que dá para seguir sem eles, com menos certeza.
4. Continuou bloqueado? Procure outra fonte oficial que abra. Não achou: use o resumo da busca e **marque como não lido**.

## Passo 1 — Varredura das referências (paralelo)

Na mesma mensagem, dispare em paralelo:
- `WebSearch` (mode standard) para cada referência: "<produto> features list", "<produto> pricing plans <ano>".
- Agente `web-fetch` para cada referência, pedindo: home + página de preços + página de features/tech-spec; **lista exaustiva de features agrupada por categoria**, diferenças Free vs pagos (limites de arquivos, tamanho, cotas, créditos de IA, marca d'água), preços de cada plano, plataformas suportadas e tamanho/requisitos.

Registre para cada referência: formato do produto, onde processa (local vs servidor), modelo de cobrança, preços, limites do gratuito, plataformas, números de tração que o próprio site divulga.

## Passo 2 — Stack técnica e licenças (paralelo)

Buscas sobre:
- Bibliotecas/motores open source da área e **suas licenças** (procure ativamente AGPL/GPL/licenças customizadas e dependências transitivas que "contaminam").
- SDKs/serviços comerciais equivalentes e faixa de preço (Vendr, Capterra, G2, páginas de pricing).
- Projetos open source parecidos com a ideia inteira (para estudar como referência).
- A parte tecnicamente mais difícil do domínio e como os líderes resolvem.

## Passo 3 — Mercado, negócio e Brasil (paralelo)

- Tamanho/crescimento de mercado (mostre a faixa entre relatórios e avise que definições variam).
- Modelo de monetização dos líderes (freemium, créditos, vitalício, API, educação, enterprise).
- **Ângulo Brasil**: regulação local (ex.: ICP-Brasil, LGPD, NF-e, Pix, normas setoriais), preços em BRL dos concorrentes, nichos brasileiros mal atendidos.

**Regra ou norma do setor que o produto terá de seguir** (lei, agência, prazo, alíquota) vai para o registro, com link e data: siga `../regras-de-negocio/SKILL.md`, se a skill existir. Só leu o resumo da busca? É `não confirmada`. Sem projeto criado ainda, liste no relatório, em "Armadilhas", para registrar depois.

Se um resultado vier raso ou desatualizado, repita aquela busca em mode `extended`.

## Passo 4 — Relatório (formato obrigatório)

Antes de escrever, dê uma linha de status ("Pesquisa concluída; montando o relatório"). Depois entregue nesta estrutura, adaptando nomes de seções ao domínio:

1. **Título** `# <Ideia>: estudo completo`
2. **O que cada referência é** — tabela comparativa (formato, ponto forte, onde processa, modelo, preço). Fechar com **o insight principal** de diferença entre eles.
3. **Varredura completa de features** — uma subseção por categoria (ex.: Leitura, Edição, Conversão, IA, Lote/Automação…). Cada uma é uma tabela com colunas **Feature | Dificuldade | Fase**, onde Dificuldade = Baixa/Média/Alta/Muito alta (com o porquê curto quando não for óbvio) e Fase = MVP/V2/V3/V4. Junte as features de todas as referências, sem duplicar.
4. **Como seria por dentro** — diagrama ASCII da arquitetura recomendada com as bibliotecas e licenças; "Por que esse caminho" em bullets; uma subseção explicando **o problema mais difícil** do domínio em passos; tabela **Construir vs comprar** (caminho | custo | quando faz sentido).
5. **⚠️ Armadilhas** — tabela de licenças (biblioteca | licença | uso em produto fechado ✅/❌/⚠️) e/ou riscos regulatórios. Explique em uma frase o que AGPL/GPL significam na prática, se aparecerem.
6. **Onde dá para se diferenciar** — lista numerada, com destaque para oportunidades no Brasil e nichos verticais.
7. **Modelo de negócio de referência** — limites de free tier dos concorrentes, créditos, receitas extras, tamanho de mercado com ressalva.
8. **Roteiro sugerido** — tabela Fase | Escopo | Estimativa (para 1 pessoa desenvolvendo com ajuda do Claude), deixando o mais difícil para quando houver receita.
9. **Riscos principais** — bullets curtos.
10. Uma linha avisando que preços/limites vêm de sites oficiais ou comparadores e podem mudar (e se havia promoção).
11. **Fontes** — em duas listas: **Lidas** (páginas que você abriu) e **Só resumo de busca** (bloqueadas ou não abertas). Links markdown separados por " · ". Preço, norma e limite que vêm da segunda lista levam "a conferir" no texto.
12. Uma linha oferecendo transformar o relatório em página para guardar/compartilhar.
13. Fechar com **uma** pergunta: se ele quer seguir para as escolhas do Passo 4.5.

## Passo 4.5 — Grill de escolha (depois do relatório)

O relatório traz os fatos; quem decide é o usuário. Se ele quiser seguir com a ideia, use a `grill` no modo `escolha` para fechar: qual é a aposta que diferencia, o que entra no MVP, o que fica de fora e o que faria desistir da ideia. Use só fatos do relatório para recomendar. **A aposta recomendada parte do que ele disse que mais importa** no Passo 0.5; se os fatos apontam para outro lado, mostre as duas e diga por quê, sem trocar a dele em silêncio. Com o resumo confirmado, ofereça levar para a `rfc`, que transforma isso em PRD e RFC sem perguntar de novo.

## Passo 5 — Levantamento de techs (stack por camada)

Faça esta etapa quando o usuário perguntar "quais seriam as techs?", decidir o modelo do projeto (open source ou fechado), ou ao final do relatório se ele pedir a stack. Pode ser pedida sozinha depois do relatório; reaproveite o que já foi pesquisado na conversa e pesquise só o que faltar (licenças, versões, maturidade de libs).

### Método

1. **Decida o que muda as regras antes de listar techs.** Identifique a decisão que define quais tecnologias são permitidas e apresente-a primeiro. Exemplos: licença do projeto (open source AGPL/GPL vs MIT/Apache vs fechado — muda quais libs copyleft podem entrar), onde roda (navegador/local vs servidor), regulação (dados de saúde, financeiro, ICP-Brasil), custo (SDK pago vs open source). Mostre as opções em tabela e **recomende uma**, explicando o efeito prático e o que ela destrava.
2. **Monte a stack por camada**, cobrindo de ponta a ponta o que o produto precisa: linguagens, organização do repositório, frontend/UI, motor principal do domínio, desempenho, backend/API, fila, banco, armazenamento, cada feature pesada do roadmap (uma linha por capacidade, com a lib específica), integrações regulatórias, IA, desktop, mobile, deploy/self-hosting, testes, CI/docs, i18n. Pule camadas que não se aplicam ao caso.
3. **Para cada tecnologia**, verifique licença e compatibilidade com a decisão do item 1; quando a decisão libera algo antes proibido, diga isso explicitamente ("agora liberado").
4. **Prefira** tecnologias maduras, com comunidade ativa, que o usuário consiga manter sozinho com ajuda do Claude, e que reaproveitem código entre plataformas.

### Formato da resposta (obrigatório)

1. Uma frase dizendo qual decisão muda o jogo (ex.: "Ser open source muda uma decisão importante: a licença do projeto.").
2. `## Primeiro: <decisão>` — tabela **Opção | <impacto principal, ex.: "Pode usar X?"> | Efeito**, com a recomendação marcada "(recomendo)". Fechar com uma frase sobre o que a escolha destrava.
3. `## As techs, por camada` — tabela **Camada | Tecnologia | Para quê**. Negrito nas camadas e techs centrais. Na coluna Tecnologia, inclua licença quando for relevante e marque "(agora liberado)" quando aplicável. "Para quê" em linguagem simples, ligando à feature do roadmap.
4. `## Três observações` — lista numerada com: (a) **concorrente direto** no mesmo modelo (ex.: projeto open source equivalente) e como se diferenciar; (b) **o ponto que continua difícil** mesmo com essa stack, e o que mudou nele; (c) **o que fica fora do núcleo** (ex.: pagamento só na versão hospedada).
5. Uma linha avisando que a stack é **sugestão**: banco, login, hospedagem e o que mais for caro de trocar se decidem um a um na `rfc`, com prós, contras e custo. Nada aqui conta como escolhido.
6. Fechar com **uma** pergunta de decisão (ex.: "Fechamos AGPL-3.0 como licença do projeto?").

**Num projeto com a skill `forja`**, grave o relatório em `docs/brainstorm.md` (é a prova da etapa) e volte ao trilho dela.

## Checklist antes de enviar

- [ ] Todas as referências tiveram páginas oficiais lidas (não só snippets)? As que não: estão em "Só resumo de busca"?
- [ ] A aposta recomendada parte do que o usuário disse que mais importa?
- [ ] Toda feature das referências aparece em alguma tabela?
- [ ] Cada preço/limite tem fonte e as divergências estão sinalizadas?
- [ ] Licenças checadas, inclusive dependências transitivas?
- [ ] Há pelo menos um insight não óbvio (diferença real entre referências, parte mais difícil, armadilha)?
- [ ] Ângulo Brasil presente?
- [ ] Português com acentos, sem código, fontes no fim, uma pergunta final só.
- [ ] (Passo 5) A decisão que muda as regras veio antes da stack, com recomendação? Toda tech tem licença compatível com ela? As três observações (concorrente direto, ponto difícil, fora do núcleo) estão lá?
