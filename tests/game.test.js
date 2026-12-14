import test from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, publicGame, combat } from '../src/game.js'

function setup(queue = ['LIVE', 'BLANK'], inventory = []) {
  const game = newMatch()
  game.turn = 0
  game.queue = queue
  game.players[0].inventory = inventory.map((type, i) => ({ type, id: String(i) }))
  return game
}
const shoot = (g, target) => combat(g, 0, { type: 'shoot', target })
const use = (g, id = '0') => combat(g, 0, { type: 'item', itemId: id })
function unchanged(game, operation) {
  const before = structuredClone(game)
  assert.throws(operation)
  assert.deepEqual(game, before)
}
test('sorteio, vidas, carga e distribuição inicial', () => {
  for (let i = 0; i < 100; i++) {
    const g = newMatch()
    assert.deepEqual(g.players.map(p => p.character).sort(), ['CRAUDE', 'EL GATO'])
    assert.ok([0, 1].includes(g.turn))
    assert.ok(g.queue.length >= 2 && g.queue.length <= 8)
    for (const shell of ['LIVE', 'BLANK']) {
      assert.ok(g.queue.includes(shell))
      assert.equal(g.initial[shell.toLowerCase()], g.queue.filter(s => s === shell).length)
    }
    assert.deepEqual(g.players.map(p => [p.lives, p.inventory.length, p.score]), [[4,3,0],[4,3,0]])
    assert.equal(new Set(g.players.flatMap(p => p.inventory.map(i => i.id))).size, 6)
  }
})
for (const shell of ['LIVE', 'BLANK']) for (const target of ['self','opponent']) {
  test(shell + ' contra ' + target, () => {
    const g = setup([shell, 'BLANK'])
    shoot(g, target)
    assert.deepEqual(g.queue, ['BLANK'])
    assert.equal(g.players[target === 'self' ? 0 : 1].lives, shell === 'LIVE' ? 3 : 4)
    assert.equal(g.turn, target === 'self' && shell === 'BLANK' ? 0 : 1)
  })
}
test('SHEREX privado e EL ERRO sem vazamento da inversão', () => {
  const g = setup(['LIVE','BLANK'], ['sherex','el_erro','sherex','el_print'])
  const initial = { ...g.initial }
  use(g)
  assert.equal(g.players[0].reveal, 'LIVE')
  const publicView = publicGame(g)
  assert.equal('queue' in publicView, false)
  assert.equal('reveal' in publicView.players[0], false)
  assert.doesNotMatch(JSON.stringify(publicView.events), /LIVE|BLANK/)
  use(g,'1')
  assert.equal(g.players[0].reveal, null)
  assert.deepEqual(g.initial, initial)
  assert.deepEqual(g.queue, ['BLANK','BLANK'])
  assert.doesNotMatch(JSON.stringify(publicGame(g).events), /LIVE|BLANK/)
  use(g,'2')
  use(g,'3')
  assert.equal(g.players[0].inventory.length, 0)
  assert.equal(g.players[0].reveal, null)
  assert.match(g.events[0].text, /BLANK/)
  assert.equal(g.turn, 0)
})
for (const target of ['self','opponent']) test('TUNTUN SAHUR dobra dano em ' + target, () => {
  const g = setup(['LIVE','BLANK'], ['tuntun_sahur','tuntun_sahur'])
  use(g)
  unchanged(g, () => use(g,'1'))
  shoot(g,target)
  assert.equal(g.players[target === 'self' ? 0 : 1].lives, 2)
  assert.equal(g.players[0].powered, false)
})
test('GROQUE espera transferência, sobrevive à recarga e não acumula', () => {
  const g = setup(['BLANK'], ['groque','groque','tuntun_sahur'])
  use(g)
  unchanged(g, () => use(g,'1'))
  use(g,'2')
  shoot(g,'self')
  assert.equal(g.turn, 0)
  assert.equal(g.players[0].powered, false)
  assert.equal(g.players[1].blocked, true)
  shoot(g,'opponent')
  assert.equal(g.turn, 0)
  assert.equal(g.players[1].blocked, false)
})
test('cura rejeitada com quatro vidas e consumida com três', () => {
  const g = setup(['LIVE'], ['prints_do_rato'])
  unchanged(g, () => use(g))
  g.players[0].lives = 3
  use(g)
  assert.equal(g.players[0].lives, 4)
  assert.equal(g.players[0].inventory.length, 0)
  assert.equal(g.turn, 0)
})
test('descarte final recarrega e preserva turno, itens e efeitos', () => {
  const g = setup(['LIVE'], ['el_print', ...Array(7).fill('groque')])
  g.players[0].powered = true
  use(g)
  assert.equal(g.players[0].inventory.length, 8)
  assert.equal(g.players[0].inventory[0].id, '1')
  assert.equal(g.players[1].inventory.length, 6)
  assert.ok(g.queue.length >= 2)
  assert.equal(g.players[0].powered, true)
  assert.equal(g.turn, 0)
})
test('último disparo no adversário transfere turno após recarga', () => {
  const g = setup(['BLANK'])
  shoot(g,'opponent')
  assert.equal(g.turn, 1)
  assert.ok(g.queue.length >= 2)
})
test('derrotado abre próximo duelo, vitória final precede recarga', () => {
  const g = setup(['LIVE'], ['groque'])
  const characters = g.players.map(p => p.character)
  use(g)
  g.players[1].lives = 1
  shoot(g,'opponent')
  assert.equal(g.turn, 1)
  assert.equal(g.round, 2)
  assert.deepEqual(g.players.map(p => p.character), characters)
  for (const p of g.players) {
    assert.equal(p.lives, 4)
    assert.equal(p.inventory.length, 3)
    assert.equal(p.blocked || p.powered, false)
  }
  g.players[1].lives = 1
  g.queue = ['LIVE']
  combat(g,1,{type:'shoot',target:'self'})
  assert.equal(g.phase, 'MATCH_END')
  assert.equal(g.players[0].score, 2)
  assert.deepEqual(g.queue, [])
  unchanged(g, () => shoot(g,'opponent'))
})
test('ação inválida, alvo inválido, item ausente e fora do turno são atômicos', () => {
  const g = setup()
  for (const action of [{type:'other'}, {type:'shoot',target:'other'}, {type:'item',itemId:'x'}])
    unchanged(g, () => combat(g,0,action))
  unchanged(g, () => combat(g,1,{type:'shoot',target:'opponent'}))
})

