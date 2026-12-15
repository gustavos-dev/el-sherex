# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dois jogadores, lado a lado na mesma rede ou no mesmo computador, disputando uma MD3 curta. Projeto acadêmico de jogos em rede: a banca também avalia regras, sincronização e tolerância a falhas.

## Product Purpose

EL SHEREX é um duelo de sorte e blefe por turnos, no escritório do Super Hero. EL GATO e CRAUDE se revezam com uma arma, uma carga embaralhada e skills. Sucesso: a partida parece um jogo indie tenso e estranho, não um painel, e continua íntegra com quedas de conexão.

## Positioning

Horror psicológico com cultura dev e memes. A interação principal é um prompt de comandos no estilo Claude Code (`/skill`, `!ação`, `@mcp`), dentro de uma cena em primeira pessoa.

## Capabilities and Constraints

- Regras, fila de cargas e validação ficam no servidor (`src/game.js`, `server.js`). O cliente só exibe a visão autorizada e envia comandos.
- Vocabulário da interface: vidas são **tokens**, itens são **skills**, bala real é **BAN**, bala falsa é **PRINT**. A palavra EXEC não aparece.
- Stack fixa: Node.js, Express, Socket.IO, HTML, CSS e JavaScript sem framework.
- Desktop primeiro (1920×1080 e 1366×768).

## Brand Commitments

- Personagens: os dois PNGs em `public/assets/characters/` são intocáveis (silhueta, textura, cor, expressão).
- Direção aprovada em [docs/frontend-direction.md](docs/frontend-direction.md). Decisões visuais em [DESIGN.md](DESIGN.md).

## Evidence on Hand

Arte final de skills, mesa, arma, cartucho, tokens, cenário e áudio ainda não existe. Os placeholders atuais são próprios e substituíveis. Nada de assets de Buckshot Roulette ou No, I'm Not a Human.

## Product Principles

1. A cena vem primeiro; o HUD ocupa as bordas e fala pouco.
2. O servidor decide; a animação só mostra.
3. Texto curto. Estado se lê por composição, cor e movimento.
4. Estranho e engraçado sem explicar a piada.
