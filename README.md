# Soma

PWA em tema escuro para somar valores e consultar o histórico no próprio navegador. Digite no teclado e toque em **OK**. Use o ícone no canto superior para ver o total, os valores do mais recente ao mais antigo e a opção **Zerar total**.

Use a lixeira ao lado de um lançamento para apagar só aquele valor, após confirmar.

O total e os lançamentos são zerados na virada do dia, pelo horário do aparelho. A tela inicial mostra **Zerado** quando ainda não há valores no dia.

## Rodar no computador

```sh
node server.mjs
```

Abra [a prévia local](http://127.0.0.1:4173/). Para testar no celular na mesma rede Wi-Fi, no PowerShell execute `$env:HOST="0.0.0.0"; node server.mjs` e abra o IP do computador na porta 4173. A prévia HTTP pela rede permite testar a interface e os valores locais. O modo offline PWA requer HTTPS ou localhost.

## Publicar no Netlify

Importe o repositório do GitHub. O `netlify.toml` aponta para a pasta `dist`, que contém o app pronto. Deixe o comando de build em branco.

Abra o endereço HTTPS no celular e use a opção de instalar o app ou adicioná-lo à tela inicial pelo navegador. Depois da primeira visita, o app abre direto do cache e pode ser usado offline. O valor em digitação é restaurado se a página recarregar na mesma sessão.

No iPhone, adicione pelo Safari à tela inicial e abra pelo ícone do Soma. O fundo escuro acompanha a área da barra de status no modo instalado, com os controles dentro da área segura.

Os valores ficam no `localStorage` do navegador e endereço em que foram lançados. Limpar os dados do site apaga o histórico.
