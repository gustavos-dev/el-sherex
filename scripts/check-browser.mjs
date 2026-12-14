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
try {
  room.http.listen(0, '127.0.0.1')
  await once(room.http, 'listening')
  const url = 'http://127.0.0.1:' + room.http.address().port
  const pages = []
  for (let i = 0; i < 2; i++) {
    const context = await browser.newContext()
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
    if (await page.locator('#notice').textContent() === 'Estado desatualizado.') await page.locator('#ready').click()
  }
  for (const page of pages) await page.locator('#play').waitFor()
  for (const [width,height] of [[1280,720],[1366,768],[1920,1080]]) {
    await pages[0].setViewportSize({ width, height })
    assert.ok(await pages[0].evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.documentElement.scrollHeight <= innerHeight))
  }
  const before = await pages[0].locator('#myName').textContent()
  await pages[0].goto('about:blank')
  await pages[1].getByText('Pausa · aguardando reconexão').waitFor()
  await pages[0].goto(url)
  await pages[0].locator('#play').waitFor()
  assert.equal(await pages[0].locator('#myName').textContent(), before)
  let shots = 0
  const deadline = Date.now() + 90000
  while (!(await pages[0].locator('#result').isVisible())) {
    assert.ok(Date.now() < deadline, 'A MD3 deixou de avançar')
    const states = await Promise.all(pages.map(p => p.locator('#weapon').isEnabled()))
    if (!states.includes(true)) {
      await pages[0].waitForTimeout(25)
      continue
    }
    const p = pages[states.indexOf(true)]
    await p.locator('#weapon').click()
    await p.locator('#opponent').click()
    await p.locator('#targets').waitFor({state:'hidden'})
    shots++
    assert.ok(shots <= 400)
  }
  const winner = await pages[0].locator('#ending').textContent()
  assert.equal(await pages[1].locator('#ending').textContent(), winner)
  for (const p of pages) await p.locator('#rematch').click()
  for (const p of pages) await p.locator('#play').waitFor()
  assert.deepEqual(errors, [])
  console.log('Dois contextos Chrome, três resoluções, reconexão, MD3 (' + shots + ' disparos), revanche e console OK.')
} finally {
  await browser.close()
  await room.close()
}
