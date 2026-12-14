import { randomInt, randomUUID } from 'node:crypto'

export const items = ['sherex', 'groque', 'tuntun_sahur', 'el_print', 'el_erro', 'prints_do_rato']

export function requireRule(condition, message) {
  if (!condition) throw new Error(message)
}

function record(game, type, text) {
  game.events.push({ type, text })
}

function reload(game) {
  const total = randomInt(2, 9)
  const live = randomInt(1, total)
  game.initial = { live, blank: total - live }
  game.queue = Array.from({ length: total }, (_, i) => i < live ? 'LIVE' : 'BLANK')
  for (let i = total - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[game.queue[i], game.queue[j]] = [game.queue[j], game.queue[i]]
  }
  for (const player of game.players) {
    const count = Math.min(3, 8 - player.inventory.length)
    for (let i = 0; i < count; i++) {
      player.inventory.push({ id: randomUUID(), type: items[randomInt(items.length)] })
    }
  }
  record(game, 'reload', 'Nova carga na mesa. Itens distribuídos.')
}

function startRound(game, first) {
  game.round++
  game.turn = first
  game.phase = 'PLAYING'
  for (const player of game.players) {
    Object.assign(player, { lives: 4, inventory: [], blocked: false, powered: false, reveal: null })
  }
  record(game, 'round_start', 'Duelo ' + game.round + ' iniciado.')
  reload(game)
}

export function newMatch() {
  const characters = ['EL GATO', 'CRAUDE']
  if (randomInt(2)) characters.reverse()
  const game = { id: randomUUID(), round: 0, events: [], players: characters.map(character => ({ character, score: 0 })) }
  startRound(game, randomInt(2))
  return game
}

function clearReveals(game) {
  for (const p of game.players) p.reveal = null
}

export function combat(game, who, action) {
  requireRule(game.phase === 'PLAYING', 'Combate bloqueado.')
  requireRule(game.turn === who, 'Aguarde seu turno.')
  const player = game.players[who]
  const other = game.players[1 - who]
  if (action.type === 'item') {
    const index = player.inventory.findIndex(item => item.id === action.itemId)
    requireRule(index >= 0, 'Item indisponível.')
    const { type } = player.inventory[index]
    let detail = ''
    switch (type) {
      case 'sherex': player.reveal = game.queue[0]; break
      case 'groque':
        requireRule(!other.blocked, 'O adversário já está bloqueado.')
        other.blocked = true
        break
      case 'tuntun_sahur':
        requireRule(!player.powered, 'Dano duplo já está ativo.')
        player.powered = true
        break
      case 'prints_do_rato':
        requireRule(player.lives < 4, 'Vidas completas.')
        player.lives++
        break
      case 'el_print':
        detail = ' Descarte: ' + game.queue.shift() + '.'
        clearReveals(game)
        break
      case 'el_erro':
        game.queue[0] = game.queue[0] === 'LIVE' ? 'BLANK' : 'LIVE'
        clearReveals(game)
        break
      default: throw new Error('Item desconhecido.')
    }
    game.events = []
    player.inventory.splice(index, 1)
    record(game, 'item', player.character + ' usou ' + type.replaceAll('_', ' ').toUpperCase() + '.' + detail)
  } else {
    requireRule(action.type === 'shoot' && ['self', 'opponent'].includes(action.target), 'Disparo inválido.')
    game.events = []
    const targetId = action.target === 'self' ? who : 1 - who
    const target = game.players[targetId]
    const shell = game.queue.shift()
    clearReveals(game)
    record(game, shell === 'LIVE' ? 'shot_live' : 'shot_blank', player.character + ' → ' + target.character + ' · ' + shell)
    if (shell === 'LIVE') {
      const damage = player.powered ? 2 : 1
      target.lives = Math.max(0, target.lives - damage)
      record(game, 'damage', target.character + ' recebeu ' + damage + ' de dano.')
    }
    player.powered = false
    if (!target.lives) {
      const winner = game.players[1 - targetId]
      winner.score++
      record(game, 'round_end', winner.character + ' venceu o duelo ' + game.round + '.')
      if (winner.score === 2) {
        game.phase = 'MATCH_END'
        game.turn = null
        record(game, 'match_end', winner.character + ' venceu a MD3.')
      } else startRound(game, targetId)
      return
    }
    if (targetId !== who || shell === 'LIVE') {
      if (other.blocked) {
        other.blocked = false
        record(game, 'skip', other.character + ' perdeu o turno.')
      } else game.turn = 1 - who
    }
  }
  if (!game.queue.length) reload(game)
}

export function publicGame(game) {
  return {
    id: game.id, round: game.round, phase: game.phase, turn: game.turn,
    initial: { ...game.initial }, remaining: game.queue.length, events: game.events,
    players: game.players.map(({ character, score, lives, inventory, blocked, powered }) =>
      ({ character, score, lives, inventory: inventory.map(({ id, type }) => ({ id, type })), blocked, powered }))
  }
}

