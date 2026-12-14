import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { io } from 'socket.io-client'
import { createRoom } from '../server.js'

async function table(t, graceMs = 30000) {
  const room = createRoom({ graceMs })
  room.http.listen(0, '127.0.0.1')
  await once(room.http,'listening')
  const url = 'http://127.0.0.1:' + room.http.address().port
  const sockets = []
  t.after(async () => { sockets.forEach(s => s.disconnect()); await room.close() })
  async function connect() {
    const socket = io(url, { forceNew: true, reconnection: false })
    sockets.push(socket)
    await once(socket, 'connect')
    return socket
  }
  return { connect, url }
}
const call = (s, name, body = {}) => s.timeout(2500).emitWithAck(name, body)
const sync = async s => (await call(s,'sync')).state
async function command(s, type, fields = {}) {
  const version = (await sync(s)).version
  return call(s,'command',{ actionId: randomUUID(), version, type, ...fields })
}
async function start(connect) {
  const a = await connect(), b = await connect()
  const first = await call(a,'join')
  assert.ok((await command(a,'ready')).ok)
  assert.equal((await sync(a)).game, null)
  const second = await call(b,'join')
  assert.notEqual(first.token, second.token)
  assert.equal((await sync(a)).phase, 'READY')
  assert.ok((await command(b,'ready')).ok)
  return { a, b, token: first.token }
}
test('dois clientes, concorrência, privacidade, MD3 e revanche', async t => {
  const { connect, url } = await table(t)
  assert.match(await (await fetch(url)).text(), /EL SHEREX/)
  const { a, b, token } = await start(connect)
  const clients = [a,b]
  const third = await connect()
  assert.match((await call(third,'join')).error, /cheia/)
  assert.ok(!(await call(third,'command',{type:'shoot'})).ok)
  assert.equal(await sync(third), null)
  const initial = await sync(a)
  const who = initial.game.turn
  const packet = { type:'shoot', target:'opponent', actionId:randomUUID(), version:initial.version }
  const [one, two, offTurn] = await Promise.all([
    call(clients[who],'command',packet), call(clients[who],'command',packet),
    call(clients[1-who],'command',{...packet, actionId:randomUUID()})
  ])
  assert.ok(one.ok)
  assert.match(two.error, /duplicada/)
  assert.equal(offTurn.ok,false)
  assert.match((await call(a,'command',{...packet,actionId:randomUUID()})).error, /desatualizado/)
  let state = await sync(a)
  assert.equal(state.version, initial.version + 1)
  assert.deepEqual(state.game,(await sync(b)).game)
  assert.ok(!JSON.stringify(state).includes(token))
  assert.equal('queue' in state.game,false)
  for (let count = 0; state.phase === 'PLAYING'; count++) {
    assert.ok(count < 400)
    const active = clients[state.game.turn]
    const lens = state.game.players[state.game.turn].inventory.find(i => i.type === 'sherex')
    if (lens) {
      assert.ok((await command(active,'item',{itemId:lens.id})).ok)
      assert.ok(['LIVE','BLANK'].includes((await sync(active)).reveal))
      assert.equal((await sync(clients[1-state.game.turn])).reveal,null)
    }
    assert.ok((await command(active,'shoot',{target:'opponent'})).ok)
    state = await sync(a)
    assert.equal(state.reveal,null)
  }
  assert.equal(state.phase,'MATCH_END')
  assert.ok((await command(a,'rematch')).ok)
  assert.equal((await sync(a)).phase,'MATCH_END')
  assert.ok((await command(b,'rematch')).ok)
  const next = await sync(b)
  assert.notEqual(next.game.id,initial.game.id)
  assert.deepEqual(next.game.players.map(p => p.score),[0,0])
  assert.equal(next.phase,'PLAYING')
})
test('pausa, reconexão, segunda queda e expiração da reserva', async t => {
  const { connect } = await table(t, 400)
  const { a,b,token } = await start(connect)
  const before = await sync(b)
  const early = await connect()
  assert.equal((await call(early,'join',{token})).code, 'SESSION_BUSY')
  assert.equal((await command(a,'leave')).ok, false)
  const paused = once(b,'state')
  a.disconnect()
  assert.equal((await paused)[0].phase,'PAUSED')
  assert.equal((await command(b,'leave')).ok, false)
  assert.ok(!(await command(b,'shoot',{target:'self'})).ok)
  const replacement = await connect()
  assert.ok(!(await call(replacement,'join')).ok)
  const resumed = await call(replacement,'join',{token})
  assert.deepEqual(resumed.state.game,before.game)
  assert.equal(resumed.state.phase,'PLAYING')
  assert.equal(resumed.state.you,0)
  const ended = once(b,'ended')
  replacement.disconnect()
  assert.match((await ended)[0],/restabelecida/)
  assert.equal(await sync(b),null)
  assert.ok(!(await call(b,'join',{token})).ok)
  assert.ok((await call(b,'join')).ok)
})

