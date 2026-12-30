# registrar-aprendizado

> Um diário do que as skills da Forja não cobriram neste projeto, que confere cada PR e vira relatório, issue ou PR de melhoria.

| | |
| --- | --- |
| Bloco | 1 · Quality gate e 5 · Rotina de desenvolvimento |
| Como chamar | Anota sozinha durante o trabalho; `/registrar-aprendizado` para o relatório |
| Onde roda | Na conversa, com um gancho do Claude Code ao abrir PR; abre PR e issue só com o seu sim |
| Usa IA no CI? | Não |
| Arquivos | [`skills/registrar-aprendizado/`](../../skills/registrar-aprendizado/) |

## Para que serve

A IA pode começar seguindo a Forja e largar no meio. Sem registro, você só descobre lendo o código, e a skill
repete o erro no projeto seguinte. O diário guarda onde a skill falhou, com você junto ou com a IA sozinha. A
pergunta que guia o resto: **"isso aconteceria em outro projeto?"**

## Quando usar

- Sempre ligada: a IA anota quando uma skill não cobre, atrapalha ou é pulada, e quando você a corrige.
- "Relatório do diário", "o que a Forja errou aqui?".
- O gate barrou algo certo, deixou passar algo errado, ou um postmortem gerou uma issue `aprendizado-gate`.

**Quando não usar:** bug do seu produto. Isso é issue do projeto, não do diário.

## Como funciona

```text
trabalho ─► a IA anota o que fugiu ───────────┐
PR aberto ─► o script confere a branch ───────┼─► docs/forja/diario.md
guard barra uma ação ─► anota o motivo ───────┘          │
                                                         ▼ /registrar-aprendizado
                 relatório (repetidos em cima) ─► você escolhe ─► issue ou PR na Forja / PR no projeto
```

O que o script confere, só com fatos do git:

| Combinado | Skill |
| --- | --- |
| Mudança de código vem com teste; nenhum teste some; nenhum novo é pulado | `testes` |
| Funcionalidade nova tem spec (se a skill `spec` está instalada) | `spec` |
| RFC aprovada nesta branch tem a resposta do usuário em cada tecnologia | `rfc` |
| Segurança está no CI (se a skill `seguranca` está instalada) | `seguranca` |
| Título em Conventional Commits, sem atribuição de IA | `commit` |

Ele diz que os passos aconteceram, não que foram bem feitos. Também não bloqueia nada: anota e avisa. Se a mesma
fuga já tinha acontecido antes, a IA para e pergunta o que você quer fazer; você pode aceitar, e ela não pergunta de novo.

### Versão nova da Forja

```text
abre a sessão → a cópia tem mais de 30 dias? → consulta a Forja → mudou? → "Quer atualizar este projeto?"
   sim → troca todas as skills, numa branch, com PR      não → pergunta de novo em 30 dias
```

Skill da Forja que você tenha mudado neste projeto é trocada também; a versão antiga fica no git. Para atualizar antes,
peça "atualiza a Forja". Sem rede, ou no meio de um turno da `tempo`, ele não pergunta.

## Exemplo

```text
IA:   PR #12 aberto. Diário: a funcionalidade foi sem spec; anotei.
...
Você: /registrar-aprendizado
IA:   4 vezes, em 2 projetos: "Funcionalidade nova sem spec". É da Forja. Sugiro a spec curta para
      funcionalidade pequena. Texto da issue: ... Posso abrir na Forja?
Você: sim
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `docs/forja/diario.md` | O diário, uma linha por acontecido |
| `CLAUDE.md` e `AGENTS.md` | A regra de quando anotar, entre marcas `forja:diario` |
| `docs/forja/versao.json` | Que versão e que blocos da Forja estão aqui |
| `.agents/hooks.json` | No Antigravity (Gemini): a trava contra comando que apaga sem volta |
| `.claude/settings.json` | Os ganchos: conferir quando um PR é aberto, avisar de versão nova e barrar comando que apaga sem volta |

## A trava contra comando que apaga sem volta

Vem junto na instalação, em qualquer bloco que traga esta skill (1, 4 ou 5), e vale a partir da sessão seguinte.

| Barra | Passa |
| --- | --- |
| Apagar pasta que **não está salva no git** | Apagar `dist`, `node_modules`, temporários ou o que está igual no git |
| `DROP`, `TRUNCATE`, `DELETE` e `UPDATE` sem `WHERE`, recriar o banco | Consulta, `DELETE` com `WHERE`, banco de teste |
| `git reset --hard`, `git clean` e `git checkout .` com trabalho sem commit | Os mesmos comandos quando não há nada a perder |
| Destruir infraestrutura, volume do Docker, repositório | Ver o plano, parar o serviço |

- **É para apagar mesmo?** Responda **"libera apagar"**. Vale para aquele comando exato, uma vez, por 30 minutos.
- **Sem quality gate**, ela também impede ler o `.env`, push forçado e push direto na principal. Com o gate, isso é dele.
- **Conferir sem executar:** `node .claude/skills/registrar-aprendizado/scripts/trava.mjs testar "rm -rf dados"`.
- **Desligar:** `trava.mjs desligar`, ou instale com `--sem-trava`.

**Limite:** ela lê o comando. Um programa que apaga por dentro, ou um banco acessado pelo próprio código, passa. Backup continua
necessário. Funciona no Claude Code e no Antigravity (Gemini); nas outras IAs, não.

## O que precisa de você

- Rodar `npx github:MathSMB/forja init` no projeto. Com `--global`, só a skill é instalada, sem o diário.
- Escolher o que vira issue e ler o texto antes: a Forja é pública.
- O script recusa e-mail, CPF, CNPJ, telefone e chave, mas não reconhece nome de pessoa ou cliente. Se o seu
  projeto é público, o diário também é.

**Limites:** o gancho só existe no Claude Code e só percebe PR aberto com `gh` ou pela ferramenta do GitHub; nas
outras IAs, vale a regra escrita. Anotar uma opinião ainda depende de a IA perceber.

## Conversa com outras skills

- Todas: o diário aceita anotação de qualquer skill.
- [`analise`](analise.md): entra num projeto que rodou sem diário e anota nele o que achou sobre a Forja.
- [`setup-quality-gate`](setup-quality-gate.md): o guard anota o que barrou, se o diário existir.
- [`observabilidade`](observabilidade.md): o postmortem cria as issues `aprendizado-gate`.

## Para saber mais

- [`SKILL.md`](../../skills/registrar-aprendizado/SKILL.md)
- [`docs/quality-gate/APRENDIZADOS.md`](../quality-gate/APRENDIZADOS.md): o histórico do que os projetos ensinaram.
