# gravar-demo

> Todo PR que mexe em tela ganha, no próprio PR, prints de antes e depois e um vídeo curto das telas alteradas. E, quando você pede, grava um demo caprichado de uma feature.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | Sozinha em cada PR depois de instalada ("instala a gravação automática nos PRs"); à mão: "grava um demo da feature X" |
| Onde roda | No GitHub Actions (automático) ou na sua máquina (à mão), com Playwright sem janela e FFmpeg |
| Usa IA no CI? | Não por padrão. Opcional: uma chamada barata por PR (Haiku ou Flash-Lite) para escolher as telas |
| Arquivos | [`skills/gravar-demo/`](../../skills/gravar-demo/) |

## Para que serve

Teste e revisão dizem que o código está certo; a imagem mostra se a tela está do jeito que você
quer. Com a gravação automática você vê a funcionalidade no PR antes de aprovar, sem baixar nada e
sem subir o app. A IA da revisão cruzada olha os mesmos prints e o vídeo.

## Quando usar

- **Automático em cada PR:** instale uma vez no projeto. Só grava PR que mexe em tela e não está em
  rascunho.
- **À mão, modo verificação:** durante a implementação, focado só na mudança.
- **À mão, modo demo:** para mostrar a feature para alguém, com a jornada completa.

**Quando não usar:** para conferir se a lógica está certa, use os testes ([`testes`](testes.md)).
O vídeo mostra a tela, não substitui teste.

## Como funciona

![Fluxo da gravar-demo](../../skills/gravar-demo/fluxo.png)

```text
PR aberto ou push → preview do PR (deploy) ou app subido no CI
  → roteiro: mexe em tela? quais telas? (regras do demo/config.json; IA barata só se ligada)
  → gravar: prints do antes (branch principal) e do depois, vídeo com cursor, destaque e legenda
  → comparar-telas: pixel a pixel com a tela aprovada ou com a principal; acima do limite, vermelho
  → publicar: um comentário no PR (antes | depois, GIF, MP4, avisos), atualizado a cada push
PR fechado → apaga os arquivos do PR
```

1. **Roteiro.** Compara os arquivos do PR com as telas do `demo/config.json` (nome, rota, quais
   arquivos mostram aquela tela e passos opcionais como clicar e digitar). Legenda = título do PR.
   Com `ia.ativo`, um modelo barato escolhe as telas e escreve as legendas; se falhar, valem as regras.
2. **Gravar.** Playwright abre cada tela no "antes" e no "depois", tira os prints e grava o vídeo.
   Erros de JS e respostas HTTP 500 durante a gravação viram avisos no comentário.
3. **Comparar.** Cada print é comparado pixel a pixel com `design/referencia/<tela>.png` ou, sem ele, com o
   print da principal. Mais de 0,2% diferente (configurável): check `comparar-telas` vermelho, e o robô de merge
   não age. Mudou de propósito? Olhe as imagens e faça você o merge, ou aceite a tela nova com
   `bash demo/aceitar-tela.sh <pr>`; trocar a referência também espera você.
4. **Editar.** FFmpeg faz um MP4 com menos de 10 MB e um GIF curto, que aparece direto no PR.
5. **Publicar.** Os arquivos ficam no ramo `forja-demos` (sempre um commit só, uma pasta por PR).
   O comentário termina com um bloco de dados que IAs e scripts leem.
6. **À mão:** roteiro em `demo/roteiro.md`, gravação com zoom e cortes, conferência dos quadros e o
   MP4 entregue na conversa.

## Exemplo

```text
PR #23 "Filtro por nome na lista de clientes" (mexe em src/clientes/Lista.tsx)

github-actions comentou:
  🎬 Demo do PR
  Gravado em https://pr-23.preview.app na versão 4f2a9c1, telas escolhidas por regras do demo/config.json.
  [GIF de 12 s: abre Clientes, digita "Ana", clica em Filtrar, a lista mostra só Ana]
  ▶️ Vídeo em MP4 · artefatos do workflow
  | Tela                 | Antes            | Depois                     |
  | Clientes /clientes   | [lista sem busca] | [lista com campo de busca] |
  ⚠️ 1 aviso do navegador: HTTP 500 em /api/clientes/exportar

Você: abre o GIF, vê o filtro funcionando e o aviso do 500. Pede a correção antes de aprovar.
```

À mão:

```text
Você: grava um demo do filtro por data que acabei de fazer
IA:   Roteiro com 4 cenas (abrir relatórios, escolher período, ver tabela, limpar filtro). Pode ser?
Você: pode
IA:   demo/demo.mp4 (38 s, 4,1 MB). 1. Abre Relatórios  2. Escolhe "últimos 7 dias"  3. Tabela atualiza  4. Limpa o filtro
```

## O que fica no projeto

| Caminho | O que é |
| --- | --- |
| `.github/workflows/demo-pr.yml` | Roteiro → gravar → publicar em cada PR; limpa quando o PR fecha |
| `demo/config.json` | Telas, o que conta como tela, como subir o app, `antes_url`, IA opcional |
| `demo/roteiro.mjs` | Decide se grava e quais telas (regras ou IA barata) |
| `demo/gravar.mjs` | Prints e vídeo com Playwright |
| `demo/comparar.mjs`, `demo/aceitar-tela.sh` | Comparação pixel a pixel e troca da referência |
| `design/referencia/*.png` | As telas aprovadas (opcional; a [`design`](design.md) cria) |
| `demo/editar.sh` | MP4 e GIF com FFmpeg |
| `demo/subir.sh` | Sobe o app no CI quando não há preview |
| `demo/comentario.mjs`, `demo/publicar.sh` | Comentário no PR e ramo `forja-demos` |
| Job `demo` no `deploy-preview.yml` | Só com a skill [`deploy`](deploy.md): grava no preview, depois que ele sobe |

## O que precisa de você

- Conferir a lista de telas em `demo/config.json` (a IA monta com você na instalação).
- Telas com login: secret `DEMO_SESSAO` com a sessão de uma conta de **teste** (o `SKILL.md` mostra
  o comando). Sem preview e com app que pede variáveis: secret `DEMO_ENV` com um `.env` de teste.
- Opcional: `antes_url` (homologação ou produção) para ter o "antes" quando há preview, e a chave
  `ANTHROPIC_API_KEY` ou `GEMINI_API_KEY` se ligar a IA.
- Quando a comparação ficar vermelha: dizer se a tela mudou de propósito. Listar em `comparar.mascaras` o que
  muda sozinho (data, contador).
- Desligar só a comparação: `comparar.ativo: false`. Desligar tudo: variável do repositório `DEMO_PR=off`. À mão, na sua máquina: FFmpeg instalado.

## Conversa com outras skills

- [`design`](design.md): as telas aprovadas lá são a referência da comparação.
- [`deploy`](deploy.md): o preview do PR chama a gravação com a URL dele. Instale em qualquer ordem.
- [`orquestrar-ias`](orquestrar-ias.md): a revisão cruzada baixa os prints e o vídeo
  (`scripts/baixar-demo.sh`) e compara com o que o PR promete.
- [`setup-quality-gate`](setup-quality-gate.md): no risco alto, você aprova com o vídeo à mão. O robô de merge espera a comparação das telas e para se ela ficar vermelha.
- [`commit`](commit.md): à mão, o vídeo pode ir na seção "Demo" do PR.

## Para saber mais

- [`SKILL.md`](../../skills/gravar-demo/SKILL.md): os comandos de gravação, edição e a seção 7 (automático por PR).
