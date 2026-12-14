// Servidor de desenvolvimento: mesma sala de server.js, com recarga ao editar public/.
// CSS troca sem recarregar. HTML e JS recarregam a página e a sessão volta pelo token.
import { watch } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { createRoom } from '../server.js'

const publicDir = new URL('../public/', import.meta.url)
const port = Number(process.env.PORT ?? 3000)
const room = createRoom()
const clients = new Set()
const snippet = `<script>(()=>{const s=new EventSource('/__dev');let up=false
s.onopen=()=>{if(up)location.reload();up=true}
s.onmessage=e=>{if(!e.data.endsWith('.css'))return location.reload()
for(const l of document.querySelectorAll('link[rel=stylesheet]'))l.href=l.href.replace(/\\?.*|$/,'?'+Date.now())}})()</script>`

// Socket.IO já envolve o handler do Express; este envolve os dois.
const [app] = room.http.listeners('request')
room.http.removeAllListeners('request')
room.http.on('request', async (req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/__dev') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
    res.write(':ok\n\n')
    clients.add(res)
    req.on('close', () => clients.delete(res))
  } else if (path === '/' || path === '/index.html') {
    const html = await readFile(new URL('index.html', publicDir), 'utf8')
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(html.replace('</body>', snippet + '</body>'))
  } else app(req, res)
})

let timer
watch(publicDir, { recursive: true }, (_, file) => {
  clearTimeout(timer)
  timer = setTimeout(() => { for (const c of clients) c.write('data: ' + file + '\n\n') }, 60)
})

room.http.listen(port, '0.0.0.0', () => {
  const lan = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal)
  console.log('EL SHEREX (dev) em http://localhost:' + port)
  for (const a of lan) console.log('  rede: http://' + a.address + ':' + port)
})
