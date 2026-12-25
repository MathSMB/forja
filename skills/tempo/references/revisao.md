# Revisão do bloco

Procure defeito grave no que mudou desde a última revisão. **Meça e tente quebrar**; ler o código não basta. Em cada
eixo, escreva o que fez e o que achou. "Não se aplica" vale, com o motivo.

| Eixo | Como procurar | Exemplo real do que já escapou |
| --- | --- | --- |
| **Segurança** (`--seguranca`) | Entre com cada perfil e abra as telas e rotas novas. Tente ver dado de outra empresa trocando o número na URL. Rota nova pede login? | Produção enxergava a margem de lucro |
| **Volume** (`--volume`) | Encha um banco local com anos de uso e meça as telas novas, de banco recém-criado e com mais de uma empresa. Mais de 1 segundo: veja o plano da consulta | Lista levava 28 segundos; a primeira correção não bastou |
| **Uso simultâneo** (`--simultaneo`) | Dispare a mesma ação 5 vezes ao mesmo tempo, num banco igual ao de produção. Dinheiro, estoque, reserva e numeração sempre | 24 barras reservadas de um lote de 10; no banco embutido não aparecia |
| **Arquitetura** (`--arquitetura`) | Regra repetida em dois lugares? Arquivo que cresceu demais? Fugiu da RFC? Dá para desfazer o que a tela faz? | Conta paga por engano não tinha como desfazer |

Vale também digitar como o usuário digita: `4.000` virou 4 num sistema em português.

- **Grave** (perde ou vaza dado, cobra errado, trava o uso): `grave "<título>"`, com teste. A revisão volta depois.
- **Não grave:** `ideia "<texto>"` e siga.
