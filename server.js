import express from 'express'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Server } from 'socket.io'
import { combat, newMatch, publicGame, requireRule } from './src/game.js'

export function createRoom({ graceMs = 30000 } = {}) {
  const app = express()
  app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))))
  const http = createServer(app)
  const io = new Server(http, { maxHttpBufferSize: 8192 })
  const seats = [null, null]
  let game = null
  let version = 0
  let eventVersion = 0

  function phase() {
    if (game && seats.some(s => !s?.socket)) return 'PAUSED'
    return game?.phase ?? (seats.every(s => s?.socket) ? 'READY' : 'WAITING')
  }
  function view(i) {
    return { version, eventVersion, phase: phase(), you: i,
      seats: seats.map(s => s && ({ online: !!s.socket, ready: s.ready, rematch: s.rematch })),
      game: game && publicGame(game), reveal: game?.players[i].reveal ?? null }
  }
  function publish() {
    version++
    seats.forEach((s, i) => s?.socket?.emit('state', view(i)))
  }
  function closeRoom(message) {
    for (const s of seats) {
      if (!s) continue
      clearTimeout(s.timer)
      s.socket?.emit('ended', message)
    }
    seats.fill(null)
    game = null
    version++
  }
  io.on('connection', socket => {
    const index = () => seats.findIndex(s => s?.socket === socket)
    function handle(name, fn) {
      socket.on(name, (body, ack) => {
        if (typeof ack !== 'function') return
        try { ack({ ok: true, ...fn(body ?? {}) }) }
        catch (error) { ack({ ok: false, error: error.message }) }
      })
    }
    handle('join', ({ token }) => {
      let i = index()
      if (i < 0 && token) {
        i = seats.findIndex(s => s?.token === token)
        requireRule(i >= 0, 'Sessão encerrada. Entre novamente.')
        if (seats[i].socket) return { ok: false, code: 'SESSION_BUSY', error: 'Aguardando a conexão anterior encerrar…' }
        clearTimeout(seats[i].timer)
        seats[i].socket = socket
      } else if (i < 0) {
        i = seats.indexOf(null)
        requireRule(i >= 0, 'Sala cheia.')
        seats[i] = { token: randomUUID(), ready: false, rematch: false, seen: new Set(), socket }
      } else return { token: seats[i].token, state: view(i) }
      publish()
      return { token: seats[i].token, state: view(i) }
    })
    handle('sync', () => {
      const i = index()
      return i < 0 ? { state: null } : { state: view(i), token: seats[i].token }
    })
    handle('command', action => {
      const i = index()
      requireRule(i >= 0, 'Sessão inválida.')
      const seat = seats[i]
      requireRule(typeof action.actionId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(action.actionId), 'Identificador inválido.')
      requireRule(!seat.seen.has(action.actionId), 'Ação duplicada.')
      requireRule(action.version === version, 'Estado desatualizado.')
      if (action.type === 'leave') {
        requireRule(!game || game.phase === 'MATCH_END', 'Saída indisponível durante o duelo.')
        if (game) closeRoom('O participante voltou ao menu. Sala encerrada.')
        else { seats[i] = null; publish() }
        return
      }
      const previousEvents = game?.events
      if (action.type === 'ready') {
        requireRule(!game && !seat.ready, 'Prontidão indisponível.')
        seat.ready = true
        if (seats.every(s => s?.socket && s.ready)) game = newMatch()
      } else if (action.type === 'rematch') {
        requireRule(phase() === 'MATCH_END' && !seat.rematch, 'Revanche indisponível.')
        seat.rematch = true
        if (seats.every(s => s.rematch)) {
          game = newMatch()
          for (const s of seats) { s.rematch = false; s.seen.clear() }
        }
      } else {
        requireRule(phase() === 'PLAYING', 'Combate bloqueado.')
        combat(game, i, action)
      }
      seat.seen.add(action.actionId)
      if (game?.events !== previousEvents) eventVersion = version + 1
      publish()
    })
    socket.on('disconnect', () => {
      const i = index()
      if (i < 0) return
      const seat = seats[i]
      seat.socket = null
      if (!game) seats[i] = null
      else seat.timer = setTimeout(() => closeRoom('A conexão não foi restabelecida em 30 segundos.'), graceMs).unref()
      publish()
    })
  })
  return { http, close: () => { closeRoom('Servidor encerrado.'); return io.close() } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000)
  createRoom().http.listen(port, '0.0.0.0', () => console.log('EL SHEREX em http://localhost:' + port))
}

