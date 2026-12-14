'use strict'
const $ = id => document.getElementById(id)
const socket = io()
let state = null
let token = sessionStorage.getItem('sherex.session')
let screen = 'menu'
let pending = false
let generation = 0
let chooseTarget = false
let lastEvent = -1
const descriptions = {
  sherex: 'Ver o próximo cartucho em particular',
  groque: 'Bloquear a próxima passagem de turno',
  tuntun_sahur: 'Dobrar o dano do próximo disparo',
  el_print: 'Descartar e revelar o próximo cartucho',
  el_erro: 'Inverter o próximo cartucho em segredo',
  prints_do_rato: 'Recuperar uma vida'
}
function notice(message) { $('notice').textContent = message }
function cue(type) { window.dispatchEvent(new CustomEvent('sherex:cue', { detail: type })) }
function accept(next) {
  if (!next) return
  if (state && next.version < state.version) return
  if (next.version !== state?.version) chooseTarget = false
  if (next.seats.filter(Boolean).length > (state?.seats.filter(Boolean).length ?? 0)) cue('join')
  if (next.phase === 'PAUSED' && state?.phase !== 'PAUSED') cue('disconnect')
  state = next
  screen = !state.game ? 'lobby' : state.game.phase === 'MATCH_END' ? 'result' : 'play'
  if (state.game && state.eventVersion !== lastEvent) {
    lastEvent = state.eventVersion
    for (const event of state.game.events) cue(event.type)
    if (state.game.phase === 'MATCH_END') cue(state.game.players[state.you].score === 2 ? 'victory' : 'defeat')
  }
  render()
}
function forget() {
  state = null
  token = null
  lastEvent = -1
  sessionStorage.removeItem('sherex.session')
  screen = 'menu'
}
function remember(value) {
  token = value
  sessionStorage.setItem('sherex.session', token)
}
const send = (name, body) => socket.timeout(3500).emitWithAck(name, body)
async function request(name, body) {
  if (pending || !socket.connected) return
  const current = ++generation
  pending = true
  notice('')
  render()
  try {
    const response = await send(name, body)
    if (current !== generation) return
    if (!response.ok) {
      notice(response.error)
      if (response.code === 'SESSION_BUSY') {
        setTimeout(() => {
          if (generation === current && token) request('join', { token })
        }, 1000)
      } else if (name === 'join') forget()
      else {
        const sync = await send('sync', {})
        if (current === generation) accept(sync.state)
      }
    } else {
      if (response.token) remember(response.token)
      if (body.type === 'leave') forget()
      else accept(response.state)
    }
  } catch {
    if (current !== generation) return
    notice('Sem confirmação. Sincronizando com o servidor…')
    while (current === generation && socket.connected) {
      try {
        const sync = await send('sync', {})
        if (current !== generation) return
        if (sync.state) { remember(sync.token); accept(sync.state) }
        else forget()
        notice('Estado sincronizado. Confira a situação antes de jogar.')
        break
      } catch { /* Cada tentativa aguarda apenas a leitura do estado. */ }
    }
  } finally {
    if (current === generation) { pending = false; render() }
  }
}
function command(type, fields = {}) {
  if (!state) return
  const actionId = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
  request('command', { type, actionId, version: state.version, ...fields })
}
function playerPanel(prefix, p, enabled) {
  $(prefix + 'Name').textContent = p.character
  $(prefix + 'Stats').textContent = ['Vidas ' + p.lives + '/4', 'Placar ' + p.score, p.blocked && 'Bloqueio ativo', p.powered && 'Dano duplo'].filter(Boolean).join(' · ')
  $(prefix + 'Items').replaceChildren(...p.inventory.map(item => {
    const local = prefix === 'my'
    const el = document.createElement(local ? 'button' : 'span')
    el.textContent = item.type.replaceAll('_', ' ').toUpperCase()
    el.title = descriptions[item.type]
    if (local) { el.disabled = !enabled; el.onclick = () => command('item', { itemId: item.id }) }
    return el
  }))
}
function render() {
  for (const id of ['menu', 'credits', 'lobby', 'play', 'result']) $(id).hidden = id !== screen
  const locked = pending || !socket.connected
  $('connection').textContent = socket.connected ? '● Conectado' : '○ Sem conexão'
  $('join').disabled = locked
  document.querySelectorAll('[data-leave]').forEach(b => b.disabled = locked)
  if (!state) return
  const { game, you, seats, phase } = state
  if (!game) {
    $('occupancy').textContent = seats.filter(Boolean).length + ' / 2 jogadores'
    $('seats').replaceChildren(...seats.map((seat, i) => {
      const p = document.createElement('p')
      p.textContent = 'Vaga ' + (i + 1) + (i === you ? ' · Você' : '') + ' — ' + (!seat ? 'Livre' : seat.ready ? 'Pronto' : 'No lobby')
      return p
    }))
    $('waiting').textContent = seats.includes(null) ? 'AGUARDANDO O BRO...' : 'O duelo começa quando ambos estiverem prontos.'
    $('ready').disabled = locked || seats[you].ready
    return
  }
  const me = game.players[you], other = game.players[1 - you]
  if (screen === 'result') {
    const winner = game.players.find(p => p.score === 2)
    $('ending').textContent = winner.character === 'EL GATO' ? 'CRAUDE OFFLINE.' : 'FINALMENTE LIVRE.'
    $('score').textContent = winner.character + ' venceu. ' + me.character + ' ' + me.score + ' × ' + other.score + ' ' + other.character
    $('votes').textContent = phase === 'PAUSED' ? 'Aguardando reconexão…' : seats.filter(s => s.rematch).length + ' / 2 confirmaram a revanche.'
    $('rematch').disabled = locked || phase === 'PAUSED' || seats[you].rematch
    return
  }
  const active = !locked && phase === 'PLAYING' && game.turn === you
  $('round').textContent = 'Duelo ' + game.round
  $('turn').textContent = phase === 'PAUSED' || !socket.connected ? 'Pausa · aguardando reconexão' : game.turn === you ? 'Seu turno' : 'Turno de ' + other.character
  playerPanel('my', me, active)
  playerPanel('other', other, false)
  $('load').textContent = 'Carga inicial · ' + game.initial.live + ' LIVE / ' + game.initial.blank + ' BLANK · Restam ' + game.remaining
  $('weapon').disabled = !active
  $('targets').hidden = !(active && chooseTarget)
  $('weapon').setAttribute('aria-expanded', String(!$('targets').hidden))
  $('events').replaceChildren(...game.events.map(event => {
    const line = document.createElement('div')
    line.textContent = event.text
    return line
  }))
  $('private').textContent = state.reveal ? 'Só você vê · ' + state.reveal : ''
}
socket.on('state', accept)
socket.on('ended', message => { generation++; pending = false; forget(); notice(message); render() })
socket.on('connect', () => { render(); if (token) request('join', { token }) })
socket.on('disconnect', () => { generation++; pending = false; chooseTarget = false; notice('Conexão perdida. Aguardando o servidor…'); render() })
socket.on('connect_error', () => { notice('Servidor indisponível. Tentando reconectar…'); render() })
$('join').onclick = () => request('join', {})
$('ready').onclick = () => command('ready')
$('rematch').onclick = () => command('rematch')
$('weapon').onclick = () => { chooseTarget = !chooseTarget; render() }
for (const target of ['self', 'opponent']) $(target).onclick = () => command('shoot', { target })
document.querySelectorAll('[data-leave]').forEach(b => b.onclick = () => command('leave'))
$('creditsButton').onclick = () => { screen = 'credits'; render() }
$('back').onclick = () => { screen = 'menu'; render() }
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen() }
  catch { notice('Tela cheia indisponível.') }
}
render()

