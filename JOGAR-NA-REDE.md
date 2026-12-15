# Jogar EL SHEREX em dois PCs na mesma rede

## No PC que vai rodar o servidor

1. Instale o Node.js 22 ou mais novo: https://nodejs.org
2. Baixe o projeto e instale as dependências:

   ```sh
   git clone https://github.com/gustavos-dev/el-sherex.git
   cd el-sherex
   npm install
   ```

3. Suba o servidor:

   ```sh
   npm start
   ```

   Ele escuta na porta 3000. Para usar outra porta no PowerShell: `$env:PORT=4000; npm start`.

4. Descubra o IP deste PC na rede. No Windows, rode `ipconfig` e pegue o "Endereço IPv4" do adaptador em uso (Ethernet se for rede cabeada), por exemplo `172.16.8.149`.

## Para jogar

- Neste PC: abra http://localhost:3000
- No outro PC: abra `http://<IP-do-servidor>:3000`, por exemplo http://172.16.8.149:3000

Cada jogador entra pelo navegador e clica em pronto. A partida começa quando os dois estiverem prontos.

## Se o outro PC não conectar

- Os dois PCs precisam estar na mesma rede.
- Libere a porta 3000 no Firewall do Windows do PC servidor. No PowerShell como administrador:

  ```powershell
  New-NetFirewallRule -DisplayName "EL SHEREX" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
  ```

- O IP pode mudar quando o PC reconecta. Rode `ipconfig` de novo se o link parar de funcionar.
