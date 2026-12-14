import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { delimiter, dirname } from 'node:path'
import { createRoom } from '../server.js'

// npm exec disponibiliza o Playwright temporário através do diretório .bin no PATH.
const require = createRequire(import.meta.url)
const paths = process.env.PATH.split(delimiter).map(dirname)
const { chromium } = require(require.resolve('playwright', { paths }))
const browser = await chromium.launch({ channel: 'chrome' })
const room = createRoom()
const errors = []
const say = async (page, text) => { await page.locator('#cmd').fill(text); await page.locator('#cmd').press('Enter') }
const notice = page => page.locator('#notice').textContent()
const lit = (page, id) => page.locator('#' + id + ' .token.on').count()
const idle = page => page.evaluate(() => document.body.classList.contains('my-turn') && !document.body.dataset.load &&
  document.querySelector('#gun').getAttribute('aria-disabled') === 'false')
const phases = page => page.evaluate(() => window.phases)
try {
  room.http.listen(0, '127.0.0.1')
  await once(room.http, 'listening')
  const url = 'http://127.0.0.1:' + room.http.address().port
  const pages = []
  for (let i = 0; i < 2; i++) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    // Registra cada fase do cartucho com o relógio da máquina, comum às duas abas.
    await context.addInitScript(() => {
      window.phases = []
      new MutationObserver(() => {
        const v = document.body?.dataset.load ?? null
        if (window.phases.at(-1)?.v !== v) window.phases.push({ v, t: Date.now() })
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-load'] })
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    pages.push(page)
    await page.goto(url)
    await page.locator('#join').click()
    await page.locator('#lobby').waitFor()
  }
  await Promise.all(pages.map(page => page.locator('#ready').click()))
  // Se ambos votaram na mesma versão, o jogador recebe a recusa e pode confirmar novamente.
  await Promise.race(pages.map(page => page.waitForFunction(() => !document.querySelector('#play').hidden ||
    document.querySelector('#notice').textContent.includes('desatualizado'))))
  for (const page of pages) {
    if (await notice(page) === 'Estado desatualizado.') await page.locator('#ready').click()
  }
  for (const page of pages) await page.locator('#play').waitFor()
  const [a, b] = pages

  // Personagens: cada um vê o outro do outro lado da mesa.
  const names = await Promise.all(pages.map(p => p.locator('#myName').textContent()))
  assert.deepEqual([...names].sort(), ['CRAUDE', 'EL GATO'])
  for (const [i, p] of pages.entries()) {
    assert.equal(await p.locator('#foeName').textContent(), names[1 - i])
    assert.match(await p.locator('#foeArt').getAttribute('src'), names[1 - i] === 'CRAUDE' ? /craude/ : /el-gato/)
  }

  // Cartucho: composição agrupada, arma travada, recarga no meio não reinicia os 5 s.
  await a.waitForFunction(() => document.body.dataset.load === 'open')
  const shells = await a.locator('#shells .shell').count()
  assert.ok(shells >= 2 && shells <= 8)
  assert.equal(await a.locator('#shells .ban .shell').count() + await a.locator('#shells .print .shell').count(), shells)
  assert.equal(await a.locator('#gun').getAttribute('aria-disabled'), 'true')
  await b.waitForTimeout(1500)
  await b.reload()
  await b.locator('#play').waitFor()
  await Promise.all(pages.map(p => p.waitForFunction(() => !document.body.dataset.load, null, { timeout: 12000 })))
  const timeline = await phases(a)
  const from = timeline.findIndex(p => p.v === 'open')
  assert.deepEqual(timeline.slice(from).map(p => p.v), ['open', 'close', 'shuffle', 'exit', null])
  const open = timeline[from + 1].t - timeline[from].t
  assert.ok(open >= 4800 && open <= 5400, 'Cartucho aberto por ' + open + ' ms')
  const closeB = (await phases(b)).find(p => p.v === 'close')
  assert.ok(closeB && Math.abs(closeB.t - timeline[from + 1].t) < 600, 'A recarga reiniciou a revelação')
  for (const p of pages) {
    assert.equal(await p.locator('#shells').innerHTML(), '')
    assert.doesNotMatch(await p.locator('body').innerText(), /\b(LIVE|BLANK|EXEC)\b|\b(BAN|PRINT) \d/)
  }

  // Oito slots por jogador, inventários coerentes entre as abas.
  for (const p of pages) for (const grid of ['#mySkills', '#foeSkills']) assert.equal(await p.locator(grid + ' .slot').count(), 8)
  assert.equal(await a.locator('#mySkills [data-id]').count(), await b.locator('#foeSkills [data-id]').count())
  const turn = await idle(a) ? a : b, wait = turn === a ? b : a

  // Comandos inválidos e fora do turno recebem resposta curta.
  await say(wait, '!shoot enemy')
  assert.equal(await notice(wait), 'Aguarde seu turno.')
  await say(wait, '!dance')
  assert.equal(await notice(wait), 'Comando inválido.')
  await say(wait, '/nada')
  assert.equal(await notice(wait), 'Skill desconhecida.')
  await say(wait, '@AUDIO OFF')
  assert.equal(await wait.evaluate(() => localStorage.getItem('sherex.audio')), 'off')
  await say(wait, '@audio on')

  // Tooltip, click-to-fill sem executar e Enter para confirmar.
  const owned = turn.locator('#mySkills [data-id]')
  const before = await owned.count()
  const types = await owned.evaluateAll(els => els.map(e => e.querySelector('img').src.match(/skills\/(\w+)\.svg/)[1]))
  const index = types.findIndex(t => t !== 'prints_do_rato')
  if (index >= 0) {
    const slot = owned.nth(index)
    await slot.hover()
    await turn.waitForFunction(() => getComputedStyle(document.querySelector('#mySkills .slot:hover .tip')).opacity === '1')
    await slot.click()
    assert.match(await turn.locator('#cmd').inputValue(), /^\/[a-z ]+$/)
    assert.equal(await turn.evaluate(() => document.activeElement.id), 'cmd')
    await turn.waitForTimeout(300)
    assert.equal(await owned.count(), before)
    await turn.locator('#cmd').press('Enter')
    await turn.waitForFunction(n => document.querySelectorAll('#mySkills [data-id]').length === n - 1, before)
    await wait.waitForFunction(n => document.querySelectorAll('#foeSkills [data-id]').length === n - 1, before)
  } else console.log('Inventário só com PRINTS DO RATO; uso de skill não exercitado.')

  // Disparo por comando e tokens sincronizados.
  await turn.waitForFunction(() => !document.body.dataset.load, null, { timeout: 12000 })
  if (await idle(turn)) {
    await say(turn, '!shoot enemy')
    await turn.waitForFunction(() => document.querySelector('#cmd').value === '')
    await turn.waitForTimeout(500)
  }
  assert.equal(await lit(a, 'myTokens'), await lit(b, 'foeTokens'))
  assert.equal(await lit(a, 'foeTokens'), await lit(b, 'myTokens'))

  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [1100, 700]]) {
    await a.setViewportSize({ width, height })
    assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.documentElement.scrollHeight <= innerHeight))
  }
  await a.setViewportSize({ width: 1366, height: 768 })

  // Reconexão preserva a vaga e o personagem.
  const before2 = await a.locator('#myName').textContent()
  await a.goto('about:blank')
  await b.getByText('Pausa. Aguardando reconexão…').waitFor()
  await a.goto(url)
  await a.locator('#play').waitFor()
  assert.equal(await a.locator('#myName').textContent(), before2)

  // MD3 completa por comandos.
  let shots = 0
  const deadline = Date.now() + 300000
  while (!(await a.locator('#result').isVisible())) {
    assert.ok(Date.now() < deadline, 'A MD3 deixou de avançar')
    const ready = await Promise.all(pages.map(idle))
    if (!ready.includes(true)) { await a.waitForTimeout(40); continue }
    const p = pages[ready.indexOf(true)]
    await say(p, '!shoot enemy')
    // GROQUE pode manter a vez com quem atirou; nesse caso o laço segue após o limite.
    await p.waitForFunction(() => document.querySelector('#gun').getAttribute('aria-disabled') === 'true', null, { timeout: 3000 }).catch(() => {})
    shots++
    assert.ok(shots <= 400)
  }
  await b.locator('#result').waitFor()
  const winner = await a.locator('#ending').textContent()
  assert.equal(await b.locator('#ending').textContent(), winner)
  for (const p of pages) assert.doesNotMatch(await p.locator('body').innerText(), /\b(LIVE|BLANK|EXEC)\b/)
  for (const p of pages) await p.locator('#rematch').click()
  for (const p of pages) await p.locator('#play').waitFor()
  assert.deepEqual(errors, [])
  console.log('Dois contextos Chrome: personagens, cartucho de 5 s sem reinício na recarga, slots, tooltip, click-to-fill, comandos, tokens, quatro resoluções, reconexão, MD3 (' + shots + ' disparos), revanche e console OK.')
} finally {
  await browser.close()
  await room.close()
}
