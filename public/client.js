'use strict'
const $ = id => document.getElementById(id)
const socket = io()
let state = null
let token = sessionStorage.getItem('sherex.session')
let screen = 'menu'
let pending = false
let generation = 0
let lastEvent = -1
let load = null
let picked = -1
let audioOn = localStorage.getItem('sherex.audio') !== 'off'
// Apresentação do cartucho: 5 s de leitura, depois fecha (0,5 s), embaralha (0,9 s) e sai (0,4 s).
const REVEAL = 5000
const MARKS = [REVEAL, REVEAL + 500, REVEAL + 1400, REVEAL + 1800]
const skills = {
  sherex: ['SHEREX', 'Mostra a próxima carga só para você.'],
  groque: ['GROQUE', 'O adversário perde a próxima vez.'],
  tuntun_sahur: ['TUNTUN SAHUR', 'Próximo disparo com dano dobrado, inclusive em você.'],
  el_print: ['EL PRINT', 'Descarta a próxima carga e mostra o tipo aos dois.'],
  el_erro: ['EL ERRO', 'Inverte a próxima carga. Ninguém vê.'],
  prints_do_rato: ['CAFÉ', 'Recupera 1 token, até 4.']
}
const aliases = { 'el sherex': 'sherex', cafe: 'prints_do_rato' }
const portraits = { CRAUDE: '/assets/characters/craude.webp', 'EL GATO': '/assets/characters/el-gato.webp' }
const shellName = { LIVE: 'BAN', BLANK: 'PRINT' }

let noticeTimer
function notice(message, ttl) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  if (ttl) noticeTimer = setTimeout(() => { if ($('notice').textContent === message) $('notice').textContent = '' }, ttl)
}
function cue(type) { window.dispatchEvent(new CustomEvent('sherex:cue', { detail: type })) }
function accept(next) {
  if (!next) return
  if (state && next.version < state.version) return
  const previous = state
  if (next.seats.filter(Boolean).length > (state?.seats.filter(Boolean).length ?? 0)) cue('join')
  if (next.phase === 'PAUSED' && state?.phase !== 'PAUSED') cue('disconnect')
  state = next
  screen = !state.game ? 'lobby' : state.game.phase === 'MATCH_END' ? 'result' : 'play'
  if (state.game && state.eventVersion !== lastEvent) {
    lastEvent = state.eventVersion
    for (const event of state.game.events) cue(event.type)
    if (state.game.events.some(e => e.type === 'reload')) arm(state.game.id + ':' + state.eventVersion)
    if (state.game.phase === 'MATCH_END') cue(state.game.players[state.you].score === 2 ? 'victory' : 'defeat')
    if (previous?.game) react(state.game)
  }
  render()
}
function forget() {
  state = null
  token = null
  lastEvent = -1
  load = null
  sessionStorage.removeItem('sherex.session')
  sessionStorage.removeItem('sherex.load')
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
    notice('Sem confirmação. Sincronizando…')
    while (current === generation && socket.connected) {
      try {
        const sync = await send('sync', {})
        if (current !== generation) return
        if (sync.state) { remember(sync.token); accept(sync.state) }
        else forget()
        notice('Estado sincronizado.', 3000)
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

// ── Cartucho ───────────────────────────────────────────
// O início da apresentação fica na aba para que recarregar a página não reinicie os 5 s.
function arm(key) {
  const saved = JSON.parse(sessionStorage.getItem('sherex.load') ?? 'null')
  load = { key, at: saved?.key === key ? saved.at : Date.now() }
  sessionStorage.setItem('sherex.load', JSON.stringify(load))
}
function loadPhase() {
  if (!load) return null
  const t = Date.now() - load.at
  clearTimeout(load.timer)
  const next = MARKS.find(m => m > t)
  if (next === undefined) return null
  load.timer = setTimeout(render, next - t + 15)
  return ['open', 'close', 'shuffle', 'exit'][MARKS.indexOf(next)]
}
function fillCartridge(phase, initial) {
  const tray = $('shells')
  if (!phase) return tray.replaceChildren()
  if (tray.dataset.key === load.key && tray.childElementCount) return
  tray.dataset.key = load.key
  $('cartridge').style.setProperty('--t', -(Date.now() - load.at) + 'ms')
  let n = 0
  tray.replaceChildren(...[['ban', initial.live], ['print', initial.blank]].map(([kind, count]) => {
    const group = document.createElement('div')
    group.className = 'group ' + kind
    const row = document.createElement('div')
    for (let i = 0; i < count; i++) {
      const shell = document.createElement('i')
      shell.className = 'shell'
      shell.style.setProperty('--i', n++)
      row.append(shell)
    }
    const label = document.createElement('b')
    label.textContent = kind.toUpperCase() + ' ' + count
    group.append(row, label)
    return group
  }))
}

// ── Reações ────────────────────────────────────────────
function pulse(el, name, ms) {
  el.classList.remove(name)
  void el.offsetWidth
  el.classList.add(name)
  setTimeout(() => el.classList.remove(name), ms)
}
function react(game) {
  const me = game.players[state.you]
  for (const event of game.events) {
    if (event.type === 'shot_live') { pulse($('world'), 'shake', 450); pulse(document.querySelector('.lamp'), 'flicker', 500); pulse($('gun'), 'kick', 350) }
    if (event.type === 'shot_blank') {
      pulse($('gun'), 'kick', 350)
      if (event.text.includes('→ ' + game.players[1 - state.you].character + ' ·')) pulse($('foe'), 'flinch', 450)
    }
    if (event.type === 'damage') {
      if (event.text.startsWith(me.character + ' ')) pulse(document.body, 'hurt', 900)
      else pulse($('foe'), 'hit', 600)
    }
  }
}

// ── Áudio provisório (sintetizado). Trocar por arquivos em public/assets/audio/ ──
let audio
function tone(freq, length, type = 'square', gain = .08, delay = 0) {
  const t = audio.currentTime + delay
  const osc = audio.createOscillator(), amp = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(freq / 3, t + length)
  amp.gain.setValueAtTime(gain, t)
  amp.gain.exponentialRampToValueAtTime(.0001, t + length)
  osc.connect(amp).connect(audio.destination)
  osc.start(t)
  osc.stop(t + length)
}
function boom() {
  const buffer = audio.createBuffer(1, audio.sampleRate * .7, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 900
  source.buffer = buffer
  source.connect(filter).connect(audio.destination)
  source.start()
  tone(70, .5, 'sine', .5)
}
const sounds = {
  shot_live: boom,
  shot_blank: () => tone(1400, .05, 'square', .06),
  reload: () => [0, .09, .18, .27].forEach(d => tone(260, .05, 'square', .05, d)),
  item: () => tone(540, .12, 'triangle', .08),
  round_end: () => tone(110, .9, 'sawtooth', .05)
}
window.addEventListener('sherex:cue', ({ detail }) => {
  if (!audioOn || !sounds[detail]) return
  audio ??= new AudioContext()
  if (audio.state === 'running') sounds[detail]()
})
addEventListener('pointerdown', () => audio?.resume(), { once: true })
function setAudio(on) {
  audioOn = on
  localStorage.setItem('sherex.audio', on ? 'on' : 'off')
  if (on) (audio ??= new AudioContext()).resume()
  notice(on ? 'Áudio ligado.' : 'Áudio desligado.', 2000)
  render()
}
async function toggleFullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen() }
  catch { notice('Tela cheia indisponível.', 2500) }
}

// ── Comandos ───────────────────────────────────────────
// Lista fechada: nada do que é digitado é avaliado como código.
const skillByName = name => aliases[name] ?? Object.keys(skills).find(type => skills[type][0].toLowerCase() === name)
function blocker() {
  if (screen !== 'play' || !state?.game) return 'Comando indisponível.'
  if (pending || !socket.connected || state.phase === 'PAUSED') return 'Aguarde a conexão.'
  if (loadPhase()) return 'Aguarde a carga.'
  if (state.game.turn !== state.you) return 'Aguarde seu turno.'
}
function run(raw) {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  const sigil = text[0], body = text.slice(1).trim()
  if (!text) return
  if (sigil === '@') {
    if (body === 'audio on' || body === 'audio off') return setAudio(body === 'audio on')
    if (body === 'fullscreen') return void toggleFullscreen()
    return 'Comando inválido.'
  }
  if (sigil === '!' && !/^shoot (self|enemy)$/.test(body)) return body.startsWith('shoot') ? 'Alvo: self ou enemy.' : 'Comando inválido.'
  if (sigil !== '!' && sigil !== '/') return 'Comando inválido.'
  const type = sigil === '/' && skillByName(body)
  if (sigil === '/' && !type) return 'Skill desconhecida.'
  const blocked = blocker()
  if (blocked) return blocked
  if (!type) return command('shoot', { target: body === 'shoot self' ? 'self' : 'opponent' })
  const item = state.game.players[state.you].inventory.find(i => i.type === type)
  if (!item) return 'Skill indisponível.'
  command('item', { itemId: item.id })
}
function options() {
  const game = state?.game
  if (!game || screen !== 'play') return []
  const owned = [...new Set(game.players[state.you].inventory.map(i => i.type))]
  return [
    ...owned.map(type => ['/' + skills[type][0].toLowerCase(), skills[type][1]]),
    ['!shoot enemy', 'Atirar em ' + game.players[1 - state.you].character + '.'],
    ['!shoot self', 'Atirar em si. PRINT mantém a vez.'],
    ['@audio ' + (audioOn ? 'off' : 'on'), audioOn ? 'Silenciar.' : 'Ligar o som.'],
    ['@fullscreen', 'Tela cheia.']
  ]
}
const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function suggest() {
  const text = $('cmd').value.toLowerCase().trimStart()
  const list = text && '/!@'.includes(text[0]) ? options().filter(([c]) => plain(c).startsWith(plain(text)) && c !== text.trim()).slice(0, 6) : []
  picked = Math.min(picked, list.length - 1)
  $('suggest').replaceChildren(...list.map(([cmd, hint], i) => {
    const li = document.createElement('li')
    li.id = 'opt' + i
    li.setAttribute('role', 'option')
    li.setAttribute('aria-selected', String(i === picked))
    li.onpointerdown = e => { e.preventDefault(); fill(cmd) }
    const code = document.createElement('code'), span = document.createElement('span')
    code.textContent = cmd
    span.textContent = hint
    li.append(code, span)
    return li
  }))
  $('suggest').hidden = !list.length
  $('cmd').setAttribute('aria-expanded', String(!!list.length))
  $('cmd').setAttribute('aria-activedescendant', picked >= 0 ? 'opt' + picked : '')
  $('prompt').classList.toggle('typing', !!text)
}
function fill(text) {
  $('cmd').value = text
  picked = -1
  $('cmd').focus()
  suggest()
}

// ── Render ─────────────────────────────────────────────
const say = text => text.replace(/\b(LIVE|BLANK)\b/g, m => shellName[m])
  .replace(/^(.+) usou (.+?)\.(?: Descarte: (\w+)\.)?$/, (_, who, skill, shell) => who + ' → /' + (skills[skill.toLowerCase().replaceAll(' ', '_')]?.[0] ?? skill).toLowerCase() + (shell ? ' · descarte ' + shell : ''))
  .replace(/ recebeu (\d) de dano\./, ' −$1 token')
  .replace('Nova carga na mesa. Itens distribuídos.', 'Nova carga. Skills distribuídas.')
function tokens(el, lives) {
  const before = el.childElementCount ? Number(el.dataset.lives) : lives
  if (!el.childElementCount) el.replaceChildren(...Array.from({ length: 4 }, () => document.createElement('i')))
  el.dataset.lives = lives
  ;[...el.children].forEach((cell, i) => {
    cell.className = 'token' + (i < lives ? ' on' : '')
    // Índice 0 fica embaixo: a coluna esvazia de cima para baixo.
    cell.style.order = 4 - i
    if (i >= lives && i < before) pulse(cell, 'burn', 800)
    if (i < lives && i >= before) pulse(cell, 'gain', 700)
  })
}
function slots(grid, inventory, mine) {
  const ids = inventory.map(i => i.id).join()
  if (grid.dataset.ids === ids || grid.dataset.busy) return
  const gone = [...grid.querySelectorAll('[data-id]:not(.spent)')].filter(s => !inventory.some(i => i.id === s.dataset.id))
  if (gone.length) {
    grid.dataset.busy = 1
    for (const s of gone) s.classList.add('spent')
    return setTimeout(() => { delete grid.dataset.busy; render() }, 450)
  }
  grid.dataset.ids = ids
  grid.replaceChildren(...Array.from({ length: 8 }, (_, i) => {
    const item = inventory[i]
    const slot = document.createElement(item && mine ? 'button' : 'span')
    slot.className = 'slot' + (item ? '' : ' empty')
    if (!item) return slot
    const [name, effect] = skills[item.type]
    slot.dataset.id = item.id
    if (!mine) slot.tabIndex = 0
    slot.setAttribute('aria-label', name + '. ' + effect)
    if (mine) slot.onclick = () => fill('/' + name.toLowerCase())
    const img = document.createElement('img'), tip = document.createElement('span')
    img.src = '/assets/skills/' + item.type + '.webp'
    img.alt = ''
    tip.className = 'tip'
    tip.setAttribute('aria-hidden', 'true')
    tip.innerHTML = '<b></b><span></span>' + (mine ? '<code></code>' : '')
    tip.children[0].textContent = name
    tip.children[1].textContent = effect
    if (mine) tip.children[2].textContent = '/' + name.toLowerCase()
    slot.append(img, tip)
    return slot
  }))
}
function render() {
  for (const id of ['menu', 'credits', 'lobby', 'play', 'result']) $(id).hidden = id !== screen
  document.body.dataset.screen = screen
  const locked = pending || !socket.connected
  $('connection').className = socket.connected ? '' : 'off'
  $('connection').title = socket.connected ? 'Conectado' : 'Sem conexão'
  $('audioToggle').textContent = '@audio ' + (audioOn ? 'off' : 'on')
  $('join').disabled = locked
  document.querySelectorAll('[data-leave]').forEach(b => b.disabled = locked)
  $('prompt').hidden = screen !== 'play'
  const game = state?.game
  const phase = game ? loadPhase() : null
  if (phase) document.body.dataset.load = phase
  else delete document.body.dataset.load
  fillCartridge(phase, game?.initial)
  if (!state) return
  const { you, seats } = state
  document.body.classList.toggle('paused', state.phase === 'PAUSED' || !socket.connected)
  if (!game) {
    $('waiting').textContent = seats.includes(null) ? 'AGUARDANDO O BRO...' : 'Prontos?'
    $('seats').replaceChildren(...seats.map((seat, i) => {
      const li = document.createElement('li')
      li.className = i === you ? 'you' : ''
      li.textContent = 'vaga ' + (i + 1) + (i === you ? ' · você' : '') + ' — ' + (!seat ? 'livre' : seat.ready ? 'pronto' : 'no lobby')
      return li
    }))
    $('ready').disabled = locked || seats[you].ready
    return
  }
  const me = game.players[you], other = game.players[1 - you]
  const art = portraits[other.character]
  $('foe').style.setProperty('--art', 'url("' + art + '")')
  document.body.classList.toggle('won', me.score === 2)
  if (screen === 'result') {
    const winner = game.players.find(p => p.score === 2)
    $('ending').textContent = winner.character === 'EL GATO' ? 'CRAUDE OFFLINE.' : 'FINALMENTE LIVRE.'
    $('final').textContent = me.score + ' : ' + other.score
    $('votes').textContent = state.phase === 'PAUSED' ? 'Aguardando reconexão…' : seats.filter(s => s.rematch).length + ' / 2 querem revanche'
    $('rematch').disabled = locked || state.phase === 'PAUSED' || seats[you].rematch
    document.body.classList.remove('my-turn')
    return
  }
  const mine = !locked && state.phase === 'PLAYING' && game.turn === you
  const active = mine && !phase
  document.body.classList.toggle('my-turn', mine)
  $('myScore').textContent = String(me.score).padStart(2, '0')
  $('foeScore').textContent = String(other.score).padStart(2, '0')
  $('myName').textContent = me.character
  $('foeName').textContent = other.character
  $('foeLabel').textContent = other.character
  $('score').setAttribute('aria-label', 'MD3, duelo ' + game.round + '. Você ' + me.score + ', ' + other.character + ' ' + other.score)
  const turn = state.phase === 'PAUSED' || !socket.connected ? 'Pausa. Aguardando reconexão…' : phase ? 'Carga na mesa.' : mine ? 'Seu turno.' : 'Vez de ' + other.character + '.'
  if ($('turn').textContent !== turn) { $('turn').textContent = turn; pulse($('turn'), 'swap', 500) }
  $('events').replaceChildren(...game.events.slice(-2).map(event => {
    const li = document.createElement('li')
    li.textContent = say(event.text) + (event.type === 'round_start' && game.round === 1 ? ' Você é ' + me.character + '.' : '')
    if (event.type === 'shot_live' || event.type === 'damage') li.className = 'ban'
    return li
  }))
  tokens($('myTokens'), me.lives)
  tokens($('foeTokens'), other.lives)
  $('myState').textContent = [me.powered && '×2', me.blocked && 'trava'].filter(Boolean).join(' ')
  $('foeState').textContent = [other.powered && '×2', other.blocked && 'trava'].filter(Boolean).join(' ')
  $('myState').title = $('myState').textContent && 'Você: ' + [me.powered && 'próximo disparo com dano dobrado', me.blocked && 'perde a próxima vez'].filter(Boolean).join(', ')
  $('foeState').title = $('foeState').textContent && other.character + ': ' + [other.powered && 'próximo disparo com dano dobrado', other.blocked && 'perde a próxima vez'].filter(Boolean).join(', ')
  slots($('mySkills'), me.inventory, true)
  slots($('foeSkills'), other.inventory, false)
  $('gun').setAttribute('aria-disabled', String(!active))
  $('gun').classList.toggle('powered', game.players[game.turn ?? you].powered)
  $('private').textContent = state.reveal ? 'próxima · ' + shellName[state.reveal] : ''
  $('private').className = state.reveal === 'LIVE' ? 'ban' : ''
  $('pips').replaceChildren(...Array.from({ length: game.remaining }, () => document.createElement('i')))
  $('pips').title = game.remaining + (game.remaining === 1 ? ' carga restante' : ' cargas restantes')
  if (active && document.activeElement === document.body) $('cmd').focus()
}

socket.on('state', accept)
socket.on('ended', message => { generation++; pending = false; forget(); notice(message); render() })
socket.on('connect', () => { render(); if (token) request('join', { token }) })
socket.on('disconnect', () => { generation++; pending = false; notice('Conexão perdida. Aguardando o servidor…'); render() })
socket.on('connect_error', () => { notice('Servidor indisponível. Tentando reconectar…'); render() })
$('join').onclick = () => request('join', {})
$('ready').onclick = () => command('ready')
$('rematch').onclick = () => command('rematch')
document.querySelectorAll('[data-leave]').forEach(b => b.onclick = () => command('leave'))
$('creditsButton').onclick = () => { screen = 'credits'; render() }
$('back').onclick = () => { screen = 'menu'; render() }
$('gun').onclick = () => fill('!shoot ')
$('prompt').onsubmit = event => {
  event.preventDefault()
  const items = $('suggest').children
  if (picked >= 0 && items[picked]) $('cmd').value = items[picked].firstChild.textContent
  const error = run($('cmd').value)
  if (error) return notice(error, 2600)
  $('cmd').value = ''
  picked = -1
  suggest()
}
$('cmd').oninput = () => { picked = -1; suggest() }
$('cmd').onfocus = suggest
$('cmd').onblur = () => { $('suggest').hidden = true; $('cmd').setAttribute('aria-expanded', 'false') }
$('cmd').onkeydown = event => {
  const count = $('suggest').children.length
  if (event.key === 'Escape') { $('cmd').value = ''; return suggest() }
  if (!count || !['ArrowDown', 'ArrowUp', 'Tab'].includes(event.key)) return
  event.preventDefault()
  if (event.key === 'Tab') return fill($('suggest').children[Math.max(picked, 0)].firstChild.textContent)
  picked = event.key === 'ArrowDown' ? (picked + 1) % count : picked <= 0 ? count - 1 : picked - 1
  suggest()
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('settings').hidden) { $('settings').hidden = true; $('settingsButton').setAttribute('aria-expanded', 'false'); return $('settingsButton').focus() }
  if (screen !== 'play' || event.target.closest('input,button,[tabindex]') || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
  $('cmd').focus()
})
$('settingsButton').onclick = () => {
  const open = $('settings').hidden
  $('settings').hidden = !open
  $('settingsButton').setAttribute('aria-expanded', String(open))
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.corner')) { $('settings').hidden = true; $('settingsButton').setAttribute('aria-expanded', 'false') }
})
$('audioToggle').onclick = () => setAudio(!audioOn)
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = toggleFullscreen
render()
