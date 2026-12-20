# Regras de revisão deste projeto

Este arquivo diz ao revisor (humano ou IA) o que cobrar em todo PR.
Escreva aqui, em frases curtas, o que você reprovaria lendo o código.
Arquivo protegido: mudanças passam por revisão humana.

## Testes
- Todo código novo tem teste, e o teste confere o resultado, não só que a função rodou.
- Correção de bug vem com teste em `tests/regression/` que falharia sem a correção.
- Nenhum teste foi pulado, apagado ou enfraquecido.

## Segurança
- Toda rota nova exige autenticação e checa permissão do usuário, não só login.
- Nenhuma entrada do usuário vai direto para SQL, HTML, comando de sistema ou caminho de arquivo.
- Nenhum dado pessoal (CPF, e-mail, telefone, endereço) aparece em log ou em mensagem de erro.
- Nenhuma senha, chave ou token no código.

## Organização
- Nomes dizem o que a coisa faz. Nada de `data`, `temp`, `handle2`.
- Regra de negócio fica fora dos componentes de tela e dos controllers.
- Nada duplicado que já existe no projeto; procure antes de escrever.
- PR com um propósito só. Se misturou assuntos, peça para separar.

## Regras específicas do projeto
__REGRAS_DO_PROJETO__
