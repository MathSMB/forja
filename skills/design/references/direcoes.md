# Formato das direções (`design/direcoes.json`)

```json
{
  "referencia": "https://exemplo.com ou o arquivo que a pessoa mandou",
  "clienteRecebe": "Orçamento em PDF, pelo WhatsApp",
  "direcoes": [
    {
      "id": "caderno",
      "nome": "Caderno de campo",
      "conceito": "Uma frase: a ideia visual e de onde ela vem no produto.",
      "daReferencia": "O resumo em destaque no topo e a lista em blocos",
      "documento": "direcoes/caderno-orcamento.html",
      "transmite": "calma, cuidado",
      "publico": "quem usa e em que situação",
      "tipografia": { "titulo": "Fraunces", "corpo": "Source Sans 3", "escala": [14, 16, 20, 28, 44] },
      "cores": {
        "fundo": "#fbf7ef", "superficie": "#ffffff", "texto": "#23201a", "textoSuave": "#5e574a",
        "primaria": "#2f5d3a", "sobrePrimaria": "#ffffff", "bordaCampo": "#857c6a", "foco": "#1f5fbf",
        "erro": "#a3271c", "sucesso": "#22643a"
      },
      "raio": 4, "espacamento": 4, "densidade": "arejada",
      "componentes": ["Botão", "Campo de texto", "Cartão", "Lista de visitas"],
      "telas": ["direcoes/caderno-inicio.html", "direcoes/caderno-visita.html"]
    }
  ]
}
```

- `referencia`: o que a pessoa mandou, ou `""` se ela disse que não tem. Com referência, pelo menos 3 direções preenchem
  `daReferencia` com o que aproveitaram **da estrutura**.
- `clienteRecebe`: o documento ou a mensagem que chega ao cliente final, ou `""` se ele só usa as telas. Se houver, toda
  direção traz `documento`, com o protótipo dele.
- `densidade`: `compacta`, `media` ou `arejada`. `raio`, `espacamento` e `escala` em px.
- `telas`: arquivos HTML (relativos a `design/`) ou o nome do quadro no Paper (`Paper: Caderno / Início`).
- O script exige os pares de contraste: texto 4,5; botão, borda de campo e foco 3.
- Duas direções precisam diferir em pelo menos 3 de 5 traços: fonte dos títulos, cor principal, fundo,
  cantos e densidade. Trocar só a cor não é outra direção.

## Como chegar em 5 de verdade

Cada direção parte de um lugar diferente **do produto**, não de um estilo da moda:

1. o objeto físico do trabalho da pessoa (caderno, balcão, painel de máquina);
2. o sentimento que ela precisa ter na hora mais tensa do uso;
3. a densidade que o trabalho pede (uma decisão por tela, ou cinquenta linhas de uma vez);
4. a tradição visual da área, levada a sério;
5. o contrário do que os concorrentes fazem, com um motivo.

Evite o que toda IA faz sem pensar: gradiente roxo, creme com serifa em tudo, três cartões iguais em linha,
emoji no lugar de ícone. Só use se a pessoa pediu ou se o produto pede.
