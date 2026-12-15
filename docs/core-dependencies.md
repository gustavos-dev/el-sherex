# Dependências do core

Pedidos do frontend para o core (Codex). Nada aqui foi alterado em `server.js` ou `src/game.js`.

## Fase de revelação do cartucho

Hoje o cliente controla a apresentação: ao receber um evento `reload`, mostra a composição por 5 s, fecha, embaralha e só então libera a arma (6,8 s no total). O início fica no `sessionStorage` da aba, então recarregar a página não reinicia a contagem. O servidor não sabe dessa fase:

1. Um cliente modificado pode disparar ou usar skills antes do fim da apresentação.
2. `game.initial` continua em toda visão publicada. A interface remove a composição do DOM depois da apresentação, mas ela segue no payload do Socket.IO.
3. Uma aba nova (sem o `sessionStorage`) que entra durante a apresentação mostra os 5 s completos.

Adaptação mínima sugerida:

- Ao recarregar (`reload` em `src/game.js`), gravar `game.armedAt = Date.now() + 6800`.
- Em `combat`, rejeitar ações com `requireRule(Date.now() >= game.armedAt, 'Aguarde a carga.')`.
- Em `publicGame`, expor `revealLeft: Math.max(0, game.armedAt - Date.now())` e enviar `initial` só enquanto `revealLeft > 0`.
- Nos testes de rede, permitir encurtar o intervalo como já é feito com `graceMs`.

Com isso, o cliente troca o relógio local por `revealLeft` (um ajuste em `arm()` de `public/client.js`).

## Nomenclatura nos eventos

Os textos de `game.events` usam `LIVE`, `BLANK`, `vidas` e `itens`. O cliente traduz para BAN, PRINT, tokens e skills. Se o servidor passar a publicar dados estruturados (tipo, autor, alvo, skill) em vez de frases, a tradução por expressão regular em `say()` some.
