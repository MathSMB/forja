# Aprendizados da Forja

Histórico do que os projetos ensinaram às skills (até 24/12/2026, só ao quality gate) e o que mudou por causa disso.
A skill `registrar-aprendizado` acrescenta uma linha no topo a cada aprendizado geral.

Só entra aqui o que vale para outros projetos. O que é de um projeto só fica no próprio projeto.

| Data | Origem | O que aconteceu | O que mudou na skill |
| --- | --- | --- | --- |
| 2026-12-30 | Revisão da própria Forja | A ADR registrava a decisão de camadas, e nada conferia se o código seguia | `arquitetura.mjs` e `docs/adr/regras.json`: import novo que fura a ADR reprova; o antigo não trava |
| 2026-12-30 | Revisão da própria Forja | Migração era risco alto, mas nada dizia a quem revisa se ela apagava dado | `migracoes.mjs`: aponta arquivo, linha, risco e o caminho em etapas; justificativa no PR para o que é de propósito |
| 2026-12-30 | Projetos feitos com o Gemini | As travas só ligavam no Claude Code; no Antigravity, tudo era orientação | `antigravity.mjs` traduz os ganchos dele; os mesmos scripts decidem nas duas ferramentas |
| 2026-12-30 | Revisão da própria Forja | Nada barrava apagar pasta sem cópia, tabela ou trabalho sem commit, e projeto sem quality gate não tinha trava nenhuma | `trava.mjs`, ligada na instalação: barra o que não tem volta e só libera com a resposta do usuário |
| 2026-12-29 | Projetos de teste da Forja | A IA pulava etapa, começava a programar e não mostrava as tecnologias; a ordem era só texto | Skill `forja`: caminho pelo risco, etapa guardada em arquivo, código barrado fora de hora, aprovação e pulo com a fala do usuário conferida |
| 2026-12-28 | Sistema em Java com front em outra pasta | Segurança só servia para npm na raiz; PR do turno ficou sem acompanhamento; direções visuais e aposta longe do que o usuário queria | `seguranca` acha as pastas e julga Maven e Gradle; `tempo` lê o CI, devolve item e prova código pronto; `design` parte da referência e do documento do cliente; `brainstorm` pergunta o que mais importa |
| 2026-12-28 | Sistema de gestão feito em um turno longo | Regras de negócio espalhadas por RFC, spec e código; ao reunir, apareceram diferenças com a norma do setor | Skill `regras-de-negocio`: registro único por projeto, instrução permanente, aviso no PR e confirmação das regras criadas pela IA |
| 2026-12-28 | Sistema de gestão feito em turnos longos | A Forja foi instalada, mas testes e segurança no CI ficaram desligados sem aviso; a conferência avisou e a IA seguiu; PR em cima de outro PR não era conferido | `init` lista o que está desligado; fuga repetida vira pergunta; os três workflows rodam em qualquer PR, e o robô só faz merge do que aponta para a principal; `tempo` recusa tecnologia sem resposta do usuário |
| 2026-12-26 | Sistema de gestão feito em um turno longo | A IA escolheu banco, login e hospedagem sem perguntar, tratou a resposta sobre o produto como aprovação da RFC e registrou "Usuário" em decisão dela | `rfc`: rodada própria de escolhas técnicas, tabela com as palavras do usuário, aprovação separada e "Quem decidiu" com três valores |
| 2026-12-25 | ERP feito em 2 horas pela IA sozinha | Itens que o PRD pôs fora de escopo foram construídos, issues nasceram para preencher o tempo, e lentidão com muito dado só apareceu no fim | Skill `tempo`: plano em ordem de valor, revisão de segurança, volume e uso simultâneo a cada 3 itens, travas por gancho |
| 2026-12-25 | Projetos em que a IA trabalhou sozinha por 1 a 2 horas | Skills puladas no meio do caminho, spec abandonada e commits com a IA como autora, sem nada que registrasse | Diário da Forja: `diario.mjs`, gancho ao abrir PR, conferência por fatos do git e anotação do que o guard barra |
| 2026-12-17 | Relatório "gargalos em programação com IA" | O gargalo virou a revisão humana; o gate julgava o código, mas não se ele seguia a decisão do RFC/ADR | Camada de intenção: campo `RFC/ADR:` no PR, job `intencao` no `quality-gate`, resumo de uma tela de RFC/ADR, pastas de decisão em alto risco e audit da ONP quando houver `.spec/` |
| 2026-12-13 | Monorepo pnpm, Next.js + Vitest (primeiro teste real) | O Stryker não achava o plugin do Vitest com pnpm | `stryker.config.mjs` aponta o caminho do plugin; seção de monorepo em `stacks.md` |
| 2026-12-13 | Mesmo projeto | A exportação anônima da config do Stryker gerou aviso de lint, e a catraca barrou a própria instalação | Config com exportação nomeada |
| 2026-12-13 | Mesmo projeto | A regra de regressão aceitava qualquer arquivo na pasta, até um README | A regra exige arquivo de teste numa pasta `regression/` |
| 2026-12-13 | Mesmo projeto | O gate parava na primeira falha e escondia as outras | Todas as checagens rodam, mesmo depois de uma falha |
| 2026-12-13 | Mesmo projeto | Monorepo com um relatório de lint e de cobertura por pacote | `reports` no `gate.config.json` e `guard.config.json` com `apenasAdicao` |
| 2026-12-13 | Mesmo projeto | Sem acesso ao registro de pacotes, não dava para gerar o baseline localmente | A catraca sem baseline mostra as métricas do CI para virarem o baseline |
| 2026-12-13 | Mesmo projeto | O produto tinha uma promessa ("nada sai do navegador") que nenhuma métrica cobria | Pergunta sobre a promessa do produto e `references/checagens-do-produto.md` |
