# Checagens da promessa do produto

Alguns projetos têm uma regra que vale mais que qualquer métrica, porque é a própria promessa do
produto. Quando ela existe, transforme em uma checagem automática do gate: um script pequeno em
`quality/`, protegido, que reprova o PR se a regra for quebrada.

## Como descobrir

- Leia o README e a página inicial do projeto. Frases como "nada é enviado para servidor",
  "funciona offline", "os valores nunca são arredondados" são promessas.
- Pergunte na entrevista: "existe algo que o código nunca pode fazer?".

## Como montar

1. Um script `quality/check-<nome>.mjs` que procura o padrão proibido no código de produção
   (ignorando testes) e sai com código 1 listando arquivo, linha e trecho.
2. Uma lista `PERMITIDOS` dentro do próprio script, para um humano liberar casos de propósito.
   Como o arquivo está em `quality/`, o agente não consegue mudar.
3. Um passo no job `estatica` do `quality-gate.yml`, logo depois da instalação das dependências.
4. Uma linha no `CLAUDE.md` explicando a regra, para o agente nem tentar.
5. Antes de abrir o PR de instalação, rode o script no projeto: ele precisa passar. Se reprovar,
   ou a promessa já está quebrada (mostre ao usuário) ou o padrão está largo demais.
6. Teste com um PR feito para falhar (veja `testes-do-gate.md`).

## Exemplos

| Promessa | O que a checagem procura |
| --- | --- |
| Nenhum arquivo sai do navegador | `fetch(`, `new XMLHttpRequest`, `sendBeacon(`, `new WebSocket`, `new EventSource`, `import()` de URL externa |
| Funciona offline | Chamadas de rede e scripts carregados de CDN |
| Dinheiro nunca é `float` | `parseFloat`, `toFixed` ou `Number(` em pastas de valores; exigir a biblioteca de decimais do projeto |
| Dado pessoal nunca vai para log | `console.log`/`logger.` com campos como `cpf`, `email`, `telefone` |
| Nada roda sem permissão do usuário | Uso de API sensível (câmera, localização) sem passar pelo módulo de permissões |

O exemplo completo e testado da primeira linha está em `templates/quality/exemplos/check-privacy.mjs`.

## Limite

A checagem procura texto, não entende o código. Um caso bem disfarçado pode passar. Ela pega o erro
comum e honesto, que é o que mais acontece, e a lista de risco põe as áreas mais sensíveis em
revisão humana.
