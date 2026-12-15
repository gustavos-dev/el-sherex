# Design

Complementa [docs/frontend-direction.md](docs/frontend-direction.md) com as decisões de execução.

## Cena

Primeira pessoa, sentado à mesa. Camadas dentro de `.world` em `public/index.html` (16:9, recorte tipo *cover* ancorado no topo: em janelas largas só a borda da mesa sai de quadro):

1. `assets/environment/room.svg`: parede em painéis, estante com fichários e um pato de borracha, quadro branco com marcas de dias contados, arquivo com monitor CRT ligado, cadeira vazia.
2. Adversário: PNG original em `assets/characters/`, atrás da mesa, sombra projetada na parede.
3. `assets/environment/desk.svg`: mesa de madeira gasta em perspectiva (ponto de fuga na altura dos olhos do adversário).
4. Cartucho (CSS), arma (`assets/weapons/trinta-e-doze.svg`) e os cartuchos restantes em pé na borda da mesa.
5. `assets/environment/lamp.svg`: luminária pendente e o cone de luz. Única luz quente da sala.
6. Vinheta e grão (`assets/ui/grain.png`), depois o HUD.

A sala é escura por iluminação, não por ausência: o cone da luminária revela mesa e adversário; o CRT dá um contraponto frio à direita.

## Paleta

| Papel | Valor |
| --- | --- |
| Sombra | `#080E0C` |
| Ambiente | `#142B23` |
| Verde | `#286B56` |
| Luz | `#91C9B0` |
| Texto | `#D6D9C8` |
| Lâmpada | `#F2C27B` |
| Madeira | `#3A2819` → `#8A6040` |
| BAN | `#D04A32` (cheio) |
| PRINT | `#D6D9C8` (vazado) |

Verde é a cor dos personagens e do jogador; âmbar é luz física; vermelho só para BAN e dano.

## Tipografia

- **Departure Mono** (OFL): placar, cartucho, títulos curtos. Pixel mono, ecoa o mascote do moletom e o terminal.
- **JetBrains Mono** (OFL): prompt, log, tooltips. Legível em tamanhos pequenos.

Fontes servidas de `assets/fonts/`, sem CDN.

## HUD

Bordas da tela, nunca o centro: placar (topo esquerdo), log de no máximo três linhas (topo centro), tokens (esquerda), skills 2×4 do adversário e suas (direita), configurações (canto inferior esquerdo), prompt `❯` (rodapé central). Sem cards, sem bordas arredondadas acima de 3px, sem glass.

## Movimento

Peso, não enfeite. Só em mudança de estado: cartucho (5 s, fecha, embaralha, sai), perda de token, reação do adversário ao dano, skill consumida, troca de turno. Tudo some com `prefers-reduced-motion`; o tempo lógico do cartucho permanece.

## Pontos de substituição

| O quê | Onde |
| --- | --- |
| Skills | `public/assets/skills/<id>.png` (original) e `<id>.webp` (256 px, usado no jogo); id de `src/game.js` |
| Cenário, mesa, luminária | `public/assets/environment/` |
| Arma | `public/assets/weapons/trinta-e-doze.svg`, gerado por `scripts/draw-gun.mjs` (malha low-poly projetada com a câmera da mesa; o script imprime a posição de `.gun`) |
| Personagens | `public/assets/characters/{craude,el-gato}.webp` (originais `.png` ao lado) |
| Cartucho e tokens | classes `.shell` e `.token` em `public/style.css` |
| Áudio | mapa `sounds` em `public/client.js` (sintetizado; trocar por arquivos em `public/assets/audio/`) |
