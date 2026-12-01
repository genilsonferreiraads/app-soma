# Soma

PWA em tema escuro para somar valores e consultar o histórico no próprio navegador. Digite no teclado e toque em **OK**. Use o ícone no canto superior para ver o total, os valores do mais recente ao mais antigo e a opção **Zerar total**.

Use a lixeira ao lado de um lançamento para apagar só aquele valor, após confirmar.

A tela entra em modo de privacidade após 5 segundos sem interação. Toque na tela preta para abrir o teclado numérico do app e digite o código para retomar. Se o app recarregar enquanto a tela estiver preta, o código continua sendo exigido.

No iPhone, na versão HTTPS do Soma, abra o histórico e toque em **Ativar Face ID** para cadastrar a chave de acesso. Depois, um toque na tela preta solicita a verificação do iPhone, com o código do app como opção. Com o Face ID ativado, sair ou reabrir o Soma exige um novo desbloqueio.

O total e os lançamentos são zerados na virada do dia, pelo horário do aparelho. A tela inicial mostra **Zerado** quando ainda não há valores no dia.

## Rodar no computador

```sh
node server.mjs
```

Abra [a prévia local](http://127.0.0.1:4173/).

## Publicar no Netlify

Importe o repositório do GitHub. O `netlify.toml` aponta para a pasta `dist`, que contém o app pronto. Deixe o comando de build em branco.

Abra o endereço HTTPS no celular e use a opção de instalar o app ou adicioná-lo à tela inicial pelo navegador. Depois da primeira visita, o app abre direto do cache e pode ser usado offline. O valor em digitação é restaurado se a página recarregar na mesma sessão.

No iPhone, adicione pelo Safari à tela inicial e abra pelo ícone do Soma. O fundo escuro acompanha a área da barra de status no modo instalado, com os controles dentro da área segura.

Os valores ficam no `localStorage` do navegador e endereço em que foram lançados. Limpar os dados do site apaga o histórico.
