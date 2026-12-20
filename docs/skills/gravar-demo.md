# gravar-demo

> Grava o app de verdade rodando, edita com destaque, zoom e legendas, e entrega um MP4 curto que prova que a feature funciona.

| | |
| --- | --- |
| Bloco | 5 · Rotina de desenvolvimento |
| Como chamar | "grava um demo da feature X", "faz um vídeo do PR" |
| Onde roda | Na sua máquina ou no CI, com Playwright (sem abrir janela) e FFmpeg |
| Usa IA no CI? | Não |
| Arquivos | [`skills/gravar-demo/`](../../skills/gravar-demo/) |

## Para que serve

Teste e revisão dizem que o código está certo; o vídeo mostra se a experiência está do jeito que
você quer. Serve como última checagem visual antes do merge ou para mostrar a feature para alguém.

## Quando usar

- **Modo verificação:** durante a implementação, focado só na mudança do PR.
- **Modo demo:** para compartilhar, com a jornada completa, legendas e destaques.

## Como funciona

```text
roteiro (demo/roteiro.md) → gravação headless (Playwright) → edição (FFmpeg) → conferência dos quadros → MP4
```

1. **Entender o pedido:** de onde gravar (produção, preview, local) e qual modo. Sem jornada
   descrita, lê o diff e propõe uma.
2. **Roteiro** em `demo/roteiro.md`: uma cena por ideia, com ação, alvo, legenda e o que
   destacar. Dados reais, 20 a 60 segundos.
3. **Gravar** com Playwright em 1280x720: cursor visível, destaque que escurece o resto da tela,
   digitação com ritmo humano e espera por estados reais. Login por `demo/auth.json` gerado por
   você uma vez (nunca senha no script).
4. **Editar** com FFmpeg: legendas, zoom suave, corte das esperas, menos de 10 MB, GIF opcional.
5. **Conferir antes de entregar:** extrai quadros e olha. Feature aparece? Legenda cobre algo?
   Dado sensível visível? Algo quebrado vira aviso, não vídeo bonito.

## Exemplo

```text
Você: grava um demo do filtro por data que acabei de fazer
IA:   Roteiro com 4 cenas (abrir relatórios, escolher período, ver tabela, limpar filtro). Pode ser?
Você: pode
IA:   demo/demo.mp4 (38 s, 4,1 MB).
      1. Abre Relatórios  2. Escolhe "últimos 7 dias"  3. Tabela atualiza  4. Limpa o filtro
      Quer que eu coloque o GIF na descrição do PR?
```

## O que ela entrega

`demo/demo.mp4` (e um GIF, se pedir). Os arquivos de trabalho (`demo/raw`, quadros de conferência,
`auth.json`) não vão para o commit.

## O que precisa de você

FFmpeg instalado. Para páginas com login, gerar o `demo/auth.json` uma vez com
`npx playwright codegen --save-storage=demo/auth.json <url>`.

## Conversa com outras skills

- [`commit`](commit.md): o vídeo pode ir na seção "Demo" do PR.

## Para saber mais

- [`SKILL.md`](../../skills/gravar-demo/SKILL.md): os comandos de gravação e de edição.
