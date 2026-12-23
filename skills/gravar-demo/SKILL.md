---
name: "gravar-demo"
description: "Use quando o usuário pedir para gravar, capturar ou fazer um vídeo/demo de uma feature, PR ou app rodando, para validar a interface visualmente ou compartilhar, ou para instalar a gravação automática de prints e vídeo em cada PR que mexe em tela."
---

# Gravar demo em vídeo

Grava o app real rodando (local ou produção), edita com destaques, zoom e legendas, e entrega um MP4 curto que prova que a mudança funciona como esperado. É a "linha de defesa visual": testes e code review dizem que o código está certo; o vídeo mostra se a experiência está do jeito que o usuário quer.

Ferramentas: Playwright (gravação headless, em segundo plano) + FFmpeg (edição e export). Se faltar algo, instale: `npm i -D playwright && npx playwright install chromium` e `ffmpeg` pelo gerenciador de pacotes.

Dois jeitos de usar:

- **Automático em cada PR** (seção 7): um workflow do GitHub grava, sem IA, prints de antes e depois
  e um vídeo curto das telas que o PR mudou, e comenta no PR. Use quando pedirem "instala a gravação
  automática", "quero ver a tela em cada PR" ou quando a skill `deploy` acabou de ligar o preview.
- **À mão** (seções 1 a 6): um demo caprichado de uma feature, quando pedirem.

`${CLAUDE_SKILL_DIR}` é a pasta deste arquivo. Em outra IA (Codex, Gemini), troque pelo caminho
real, por exemplo `.agents/skills/gravar-demo`.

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

## 7. Automático em cada PR

```text
PR aberto ou push novo
  → roteiro: o PR mexe em tela? quais telas? (regras do demo/config.json; IA barata só se ligada)
  → gravar: abre o "antes" (branch principal) e o "depois" (preview do PR ou app subido no CI)
            tira os prints e grava o vídeo, com cursor, destaque e legenda
  → comparar-telas: diferença pixel a pixel com a tela aprovada (ou a principal); acima do limite, vermelho
  → publicar: guarda tudo no ramo forja-demos e mantém UM comentário no PR
              (antes | depois por tela, GIF, link do MP4, avisos do navegador)
PR fechado → apaga a pasta do PR
```

### Instalar

1. Trabalhe numa branch `ci/demo-pr`, nunca na principal.
2. Rode `bash "${CLAUDE_SKILL_DIR}/scripts/instalar.sh"`. Ele copia `.github/workflows/demo-pr.yml` e
   `demo/`, adivinha como subir o app pelo `package.json` (Next, Vite, Angular ou `npm start`) e, se a
   skill `deploy` já estiver instalada, acrescenta o job `demo` no `deploy-preview.yml` (grava no
   preview, depois que ele sobe). Se o `deploy` vier depois, o instalador dele faz a mesma ligação.
3. **Preencha as telas** em `demo/config.json`. Leia as rotas do projeto (pastas `app/` ou `pages/`,
   arquivo de rotas do React Router, menu) e monte a lista com o usuário:

   ```json
   { "nome": "Clientes", "rota": "/clientes", "arquivos": ["src/clientes/**"],
     "passos": [ { "acao": "digitar", "alvo": "#busca", "texto": "Ana" },
                 { "acao": "clicar", "alvo": "text=Filtrar" } ] }
   ```

   `arquivos` diz quais mudanças mostram essa tela. Uma tela com `"padrao": true` é usada quando o
   PR mexe em tela mas nenhuma específica casa. `passos` é opcional (sem passos, abre e rola).
   Ações: `clicar`, `digitar`, `selecionar`, `passar`, `esperar` (`ms` ou `alvo`), `rolar`,
   `legenda`, `print`. Prefira seletores estáveis (`data-testid`, texto visível).
4. Confira `arquivos_de_tela` (o que conta como "mexe em tela") e `local` (instalar, iniciar, url).
   Sem preview, o app sobe no próprio CI; ele precisa subir sem serviços externos ou com os de teste.
5. Abra o PR e diga o que fica com o usuário (abaixo).

### Comparar as telas

Cada print do PR é comparado pixel a pixel com a referência: `design/referencia/<nome-da-tela>.png` (a tela
aprovada na skill `design`, ou aceita depois) e, sem ela, o print da branch principal. Acima do limite, o
check `comparar-telas` fica vermelho e o robô de merge do quality gate não faz o merge. O comentário mostra a
referência, o depois e a diferença em vermelho. Em `demo/config.json`:

```json
"comparar": { "ativo": true, "limite_pct": 0.2, "tolerancia": 0.1, "mascaras": [".relogio", "[data-testid=avatar]"] }
```

- `limite_pct`: quantos % dos pixels podem mudar (numa tela de 1280x720, 0,2% é um botão pequeno). Uma tela pode ter o seu (`"limite_pct": 15` dentro dela).
- `mascaras`: seletores do que muda sozinho (data, contador, avatar). Também aceita dentro da tela. Se o PR
  que não mexeu na tela ficar vermelho, falta máscara ou dado fixo de teste: resolva isso, não suba o limite.
- **Mudou de propósito?** A pessoa olha as imagens e faz o merge, ou roda `bash demo/aceitar-tela.sh <pr>` e
  commita a referência nova no PR. Se a tela já tem arquivo em `design/referencia/`, atualize-o, senão o
  próximo PR compara com a imagem velha. Você (IA) nunca aceita uma tela sozinho.
- **Imagem vinda do Paper ou de outro programa:** fonte e dados nunca batem no pixel com o app. No PR que
  constrói a tela, use um limite maior nela; depois de aprovada, troque a referência pelo print real.
- Com o preview, "antes" só existe com `antes_url`. Sem ele e sem referência, a tela não é comparada.

### O que fica com o usuário

- **Login:** se as telas pedem conta, gerar uma vez a sessão de uma conta de TESTE
  (`npx playwright codegen --save-storage=auth.json <url>`), e cadastrar `base64 -w0 auth.json` no
  secret `DEMO_SESSAO`. Nunca uma conta real nem senha no config.
- **Variáveis do app no CI** (só sem preview): secret `DEMO_ENV` com o conteúdo de um `.env` de teste.
- **"Antes" com preview:** `antes_url` no config (homologação ou produção) se quiser a comparação.
- **IA para escolher as telas** (opcional): `"ia": { "ativo": true, "provedor": "anthropic", "modelo":
  "claude-haiku-5-5" }` (ou `gemini` com `gemini-3.5-flash-lite`) e o secret da chave. Uma chamada
  pequena por PR, centavos. Sem chave ou se falhar, usa as regras.

### Custo e segurança

- Sem IA por padrão: só minutos do Actions (2 a 5 por PR) e só em PR que mexe em tela, fora de
  rascunho. Desliga com a variável `DEMO_PR=off` ou `"ativo": false`.
- O job que roda o código do PR (`gravar`) só tem leitura e não vê a chave da IA. Quem escreve
  (`publicar`) roda só os scripts da branch principal. PR de fork não é gravado.
- O ramo `forja-demos` tem sempre um commit só (refeito a cada publicação), então não incha o repo.

### Revisão com o vídeo

O comentário termina com `<!-- forja-demo-dados {...} -->`: onde estão os prints, o GIF e o vídeo.
Para revisar a tela junto com o diff (você ou outra IA na revisão cruzada da `orquestrar-ias`):

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/baixar-demo.sh" <pr>   # baixa em .orquestra/demo/pr-<n>/
```

Olhe cada par antes/depois contra o título e a descrição do PR: a mudança aparece? quebrou outra
coisa na mesma tela? há aviso do navegador (erro de JS, HTTP 500)? Um problema visual vira achado
da revisão, com a tela e o print.
