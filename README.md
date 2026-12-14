# EL SHEREX

Jogo acadêmico de estratégia e sorte em rede. EL GATO e CRAUDE disputam uma MD3 no escritório do Super Hero. Os personagens satirizam memes e têm as mesmas capacidades. A partida acontece em primeira pessoa, sentado à mesa diante do adversário, e é jogada por um prompt de comandos.

## Stack e estrutura

O servidor usa Node.js, Express e Socket.IO. O cliente usa HTML, CSS e JavaScript.

- `server.js` hospeda o cliente e mantém a sala multiplayer.
- `src/game.js` implementa as regras e resolve ações.
- `public/` contém a interface e o cliente multiplayer.
- `tests/` cobre as regras e a comunicação entre clientes.
- `scripts/check-browser.mjs` valida o fluxo completo em dois contextos do Chrome.

Para contribuir, consulte [AGENTS.md](AGENTS.md).

## Executar

Use Node.js LTS (validado com 24.21.0) e npm. No diretório do projeto:

```sh
npm install
npm start
```

Abra [o jogo local](http://localhost:3000). Para desenvolver, use `npm run dev` (reinício ao editar o servidor) ou `npm run dev:live`, que também recarrega a página ao editar `public/` e troca o CSS sem perder a sala. Para rodar os testes, use `npm test`. No PowerShell que restringe scripts, use `npm.cmd`. Para outra porta, defina `$env:PORT = "3001"` antes de iniciar.

## Testar com dois participantes

1. No mesmo computador, abra o jogo em duas janelas independentes (por exemplo, uma normal e outra anônima). Clique em **jogar** e **pronto** em ambas.
2. Para o teste físico, conecte os dois computadores à mesma rede privada. No servidor Windows, execute `ipconfig` e procure o **Endereço IPv4** do adaptador Wi-Fi ou Ethernet em uso.
3. No segundo computador, abra `http://IP-DO-SERVIDOR:3000` substituindo o endereço. Por exemplo, para 192.168.1.20, use `http://192.168.1.20:3000`. Basta um navegador.
4. O processo escuta em `0.0.0.0`. Se o segundo computador não conectar, verifique o perfil da rede e, em **Segurança do Windows → Firewall e proteção de rede → Permitir um aplicativo pelo firewall**, confira a permissão do Node.js para a rede **Privada**. Mantenha o firewall ativo.
5. Confira se ambos veem o mesmo duelo, placar e contagem de cartuchos. Recarregue a página de quem está no turno, confirme a retomada e conclua uma MD3. Faça o teste de expiração separadamente, fechando uma janela durante mais de 30 segundos após a detecção da queda.

A validação física em dois computadores fica para o responsável pelo projeto.

## Como jogar

Ambos confirmam prontidão. O servidor sorteia os personagens e o primeiro turno. Cada duelo começa com quatro **tokens** (vidas), três **skills** (itens) por pessoa e uma carga embaralhada de dois a oito cartuchos com pelo menos um **BAN** (bala real, `LIVE` no servidor) e um **PRINT** (bala falsa, `BLANK` no servidor). Antes de cada carga, o cartucho mostra a composição agrupada por tipo durante cinco segundos, fecha, embaralha e sai da mesa; só então a arma volta. Depois disso, a mesa mostra apenas quantos cartuchos restam.

Digite `!shoot enemy` ou `!shoot self` no prompt e confirme com Enter. Clicar na arma, **TRINTA E DOZE**, preenche `!shoot `. BAN tira um token. PRINT não tira nada. Disparar PRINT contra si mantém o turno. Os outros três resultados passam a vez. Não há limite de tempo.

Skills usam `/` seguido do nome, como `/sherex` (também `/el sherex`) ou `/café` (também `/cafe`), e não passam a vez. Clicar numa skill própria preenche o prompt sem executar. `@audio on`, `@audio off` e `@fullscreen` ajustam o jogo. Comandos aceitam maiúsculas ou minúsculas; só a lista acima é reconhecida.

| Skill | Efeito |
| --- | --- |
| SHEREX | Mostra o próximo cartucho somente a quem usou. A revelação desaparece após inversão, descarte ou disparo. |
| GROQUE | Cancela a próxima transferência de turno para o adversário. |
| TUNTUN SAHUR | Dobra o dano do próximo disparo, inclusive contra si. Um BLANK também consome o efeito. |
| EL PRINT | Descarta o próximo cartucho e revela seu tipo aos dois. |
| EL ERRO | Inverte o próximo cartucho em segredo. |
| CAFÉ | Recupera um token até o máximo de quatro. Id no servidor: `prints_do_rato`. |

Curas com tokens cheios e efeitos já ativos são rejeitados e a skill permanece no inventário. Ao esvaziar a carga, cada jogador recebe até três skills aleatórias de igual probabilidade, com repetições, até ter oito. Turno, efeitos pendentes e skills antigas são preservados.

Ao zerar os tokens de alguém, o adversário pontua. Quem perdeu abre o duelo seguinte. Tokens, skills, carga e efeitos são renovados. O primeiro a vencer dois duelos ganha a MD3. Os dois precisam confirmar **revanche** para zerar o placar e sortear novamente personagens e primeiro turno.

## Os cinco requisitos da atividade

1. **Regras e limites** — `src/game.js` resolve itens, cartuchos, início e fim dos duelos. `tests/game.test.js` exercita cenários controlados sem iniciar um servidor.
2. **Dois computadores** — Express serve HTML, CSS e JavaScript. Socket.IO liga os dois clientes ao mesmo servidor HTTP. Socket.IO tem protocolo próprio, pode operar sobre WebSocket e também suporta HTTP long-polling.
3. **Estado compartilhado** — uma única sala na memória do processo Node.js. Cada alteração publica uma versão integral da visão autorizada. O servidor entrega a composição inicial e os resultados públicos. A fila fica no servidor e cada destinatário recebe somente sua própria revelação privada.
4. **Concorrência** — cada comando traz um identificador e a versão observada. O servidor vincula o socket à vaga e valida duplicação, versão, fase, turno, alvo e inventário antes de alterar a partida. Validação, resolução e incremento de versão ocorrem no mesmo processamento síncrono. Recargas e encerramentos intermediários são atômicos. O registro da ação preserva os acontecimentos intermediários para a interface.
5. **Falhas de comunicação** — comandos usam acknowledgement. Se ele faltar, o cliente bloqueia comandos e consulta o estado até receber confirmação ou reconectar. Durante a MD3, desconexão detectada pausa a sala e reserva a vaga por 30 segundos. O token aleatório fica no sessionStorage da aba. Reconectar recupera o estado, inclusive a revelação ainda válida. Expirar a reserva ou sair pelo menu no resultado libera a sala. No lobby, desconectar libera a vaga imediatamente.

`tests/network.test.js` usa clientes Socket.IO reais e portas locais efêmeras. Testa conexão, concorrência, revanche, reserva e expiração. O relógio da reserva é encurtado somente na instância de teste.

Para repetir a validação da interface, com Chrome instalado, execute `npm exec --yes --package=playwright -- node scripts/check-browser.mjs`. O comando usa o Playwright do cache do npm e inicia uma sala isolada numa porta efêmera. Ele abre dois contextos independentes e testa prontidão simultânea, personagens, os cinco segundos do cartucho (inclusive com recarga da aba no meio), slots, tooltip, click-to-fill, comandos, tokens sincronizados, quatro resoluções, reconexão, MD3 jogada por comandos e revanche. Também verifica o console e que a composição da carga não fica no DOM. Uma MD3 leva cerca de um minuto por causa das apresentações do cartucho. O jogo em si funciona sem Playwright.

## Assets e áudio

A interface está em `public/index.html`, `style.css` e `client.js`; as decisões visuais e os pontos de substituição de arte estão em [DESIGN.md](DESIGN.md). Os personagens ficam em `public/assets/characters/`: `craude.png` é o robô de moletom (CRAUDE) e `el-gato.png` é o rapaz de camiseta CRAUDE (EL GATO). O jogo carrega as cópias `.webp`. As skills usam `public/assets/skills/<id>.webp` (256 px), geradas dos PNGs originais ao lado, com os identificadores de `src/game.js`: CAFÉ é `prints_do_rato`. Cenário, mesa, luminária e arma são SVGs próprios e provisórios.

O cliente dispara eventos DOM `sherex:cue`. O campo `detail` identifica acontecimentos como `join`, `round_start`, `item`, `shot_live`, `shot_blank`, `damage`, `reload`, `victory`, `defeat` e `disconnect`. O cliente já escuta esses eventos e toca sons sintetizados provisórios (mapa `sounds` em `client.js`), desligáveis com `@audio off`. A resolução do turno é independente da reprodução.

## Referências e licenças

Implementação própria das regras, servidor e interface. Nenhum trecho de jogo ou asset foi incorporado das referências. As fontes Departure Mono e JetBrains Mono são distribuídas sob SIL OFL 1.1, com as licenças em `public/assets/fonts/`. Express, Socket.IO e socket.io-client são distribuídos sob MIT e mantêm as licenças nas dependências instaladas.

- Lógica e apresentação web: [Buckshot Reborn](https://github.com/maciejay0/Buckshot-Roulette-Godot).
- Fluxo multiplayer, ações e inventário: [BugShot Roulette — walkthrough](https://github.com/AadishY/BugShot-Roulette/blob/main/mp_logic_walkthrough.md) e [arquitetura](https://github.com/AadishY/BugShot-Roulette/blob/main/PROJECT_ARCHITECTURE.md).
- Transporte, integração HTTP e confirmação de mensagens: [chat de exemplo](https://github.com/socketio/chat-example), [tutorial](https://socket.io/get-started/chat/), [introdução](https://socket.io/docs/v4/), [garantias de entrega](https://socket.io/docs/v4/delivery-guarantees/) e [emissão de eventos](https://socket.io/docs/v4/emitting-events/).
- Referências complementares consultadas: [buckShot](https://github.com/Ishantmishra18/buckShot) e [BuckshotRoulette](https://github.com/StreetTT/BuckshotRoulette).

## Limites desta versão

Uma sala e uma MD3 por vez. Reiniciar o servidor perde as sessões. Interface prioriza desktop (1920×1080 e 1366×768). Arte definitiva de skills, mesa, arma, cartucho e cenário e os áudios ainda virão. A liberação da arma após o cartucho é controlada pelo cliente; veja [as dependências do core](docs/core-dependencies.md).

