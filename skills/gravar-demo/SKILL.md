---
name: "gravar-demo"
description: "Use quando o usuário pedir para gravar, capturar ou fazer um vídeo/demo de uma feature, PR ou app rodando, para validar a interface visualmente ou compartilhar."
---

# Gravar demo em vídeo

Grava o app real rodando (local ou produção), edita com destaques, zoom e legendas, e entrega um MP4 curto que prova que a mudança funciona como esperado. É a "linha de defesa visual": testes e code review dizem que o código está certo; o vídeo mostra se a experiência está do jeito que o usuário quer.

Ferramentas: Playwright (gravação headless, em segundo plano) + FFmpeg (edição e export). Se faltar algo, instale: `npm i -D playwright && npx playwright install chromium` e `ffmpeg` pelo gerenciador de pacotes.

## 1. Entender o pedido

- **De onde gravar:** URL de produção, preview do PR ou servidor local (suba com o comando do projeto e espere responder).
- **Modo:**
  - *Verificação* (durante a implementação): foco na mudança do PR, sem enfeite. Serve de gate antes do merge.
  - *Demo* (para compartilhar): jornada completa por várias telas, com legendas e destaques.
- Pedido genérico ("grava um demo") gera vídeo fraco. Se o usuário não descreveu a jornada, leia o diff ou o código da feature e proponha uma antes de gravar.

## 2. Escrever o roteiro

Antes de gravar, escreva o roteiro em `demo/roteiro.md`: uma lista de cenas, cada uma com ação, seletor ou texto do alvo, legenda (frase curta em PT-BR) e o que destacar. Regras:

- Grave o fluxo real, com dados reais. Nada de mock se der para evitar.
- Mostre a lista inteira de funcionalidades; não corte elementos que fazem parte do que se quer provar.
- Uma ideia por cena. 20 a 60 segundos no total.
- Pausas de 1 a 2 s depois de cada resultado aparecer, para dar tempo de ler.

## 3. Gravar

Script Playwright em `demo/gravar.mjs`, sempre headless (não rouba a tela do usuário):

- `browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: 'demo/raw', size: { width: 1280, height: 720 } }, storageState })`.
- **Login:** se precisar de conta logada, peça ao usuário para gerar o estado uma vez (`npx playwright codegen --save-storage=demo/auth.json <url>`) e use `storageState: 'demo/auth.json'`. Coloque `demo/auth.json` no `.gitignore`. Nunca digite senhas no script.
- **Cursor e destaque:** injete um CSS/JS com `page.addInitScript` que desenha um cursor visível seguindo o mouse e uma função `spotlight(seletor)` que escurece o resto da tela e contorna o alvo por ~1,5 s. Use `page.mouse.move` com `steps` para o movimento parecer humano.
- Digite com `page.keyboard.type(texto, { delay: 40 })`.
- Espere estados reais (`waitForSelector`, `waitForResponse`) em vez de `sleep` fixo, e depois uma pausa curta para leitura.
- Anote em `demo/marcas.json` o tempo (ms desde o início) de cada cena, para usar na edição.
- Feche o contexto para o vídeo ser salvo (`.webm`).

## 4. Editar com FFmpeg

Gere `demo/legendas.srt` a partir das marcas e do roteiro. Depois:

```sh
# legendas + export final (H.264, 30 fps, sem áudio, compatível com GitHub/Slack)
ffmpeg -y -i demo/raw/video.webm \
  -vf "fps=30,subtitles=demo/legendas.srt:force_style='FontSize=22,Outline=2,MarginV=30'" \
  -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart -an demo/demo.mp4
```

- **Zoom suave** num trecho: recorte a região do alvo com `crop` e `scale` de volta para 1280x720 só entre as marcas da cena (`trim`/`concat`), ou `zoompan` com zoom de no máximo 1,5x. Zoom gentil, nunca tremido.
- **Cortar esperas:** remova trechos parados (carregamentos longos) com `trim` + `concat`, ou acelere com `setpts=0.5*PTS`.
- Tamanho alvo: menos de 10 MB (limite prático de anexo no GitHub). Se passar, suba o `-crf` ou reduza para 960x540.
- Opcional: GIF curto para PR com `ffmpeg -i demo/demo.mp4 -vf "fps=12,scale=800:-1:flags=lanczos" demo/demo.gif`.

## 5. Conferir antes de entregar

Não entregue sem olhar. Extraia quadros das cenas-chave (`ffmpeg -ss <t> -i demo/demo.mp4 -frames:v 1 demo/check-<n>.png`) e abra as imagens. Confira:

- a feature aparece e funciona em cada cena do roteiro;
- as legendas estão legíveis e não cobrem o que importa;
- nenhum dado sensível visível (tokens, e-mails de terceiros, dados de clientes). Se aparecer, borre com `boxblur` na região ou regrave com dados de teste;
- em modo verificação: algo está quebrado, feio ou diferente do pedido? Diga isso claramente em vez de entregar um vídeo bonito de algo errado.

Se precisar ajustar (cor, animação, contraste), corrija o código, regrave só as cenas afetadas e repita.

## 6. Entregar

- Informe a duração, o caminho do MP4 e uma linha por cena.
- Se for um PR, ofereça colocar o vídeo/GIF na descrição (seção "Demo"); faça isso só se o usuário pedir ou se o fluxo de PR dele já incluir.
- Arquivos de trabalho (`demo/raw`, `demo/check-*.png`, `auth.json`) não vão para o commit.

## Iterar

O usuário pode pedir ajustes depois de ver o vídeo ("as luzes deveriam piscar", "mais zoom no gráfico"). Trate como mudança normal: ajuste o código ou o roteiro, regrave e mostre de novo.
