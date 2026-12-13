// Standalone Chrome regression for the offline R03 English playthrough.
const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function run() {
  const root = resolve(__dirname, '../..')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
  })
  try {
    const page = await browser.newPage({
      offline: true, reducedMotion: 'reduce', viewport: { width: 1280, height: 720 },
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => { if (/^https?:/i.test(request.url())) errors.push(request.url()) })
    page.setDefaultTimeout(5000)

    const el = selector => page.locator(selector)
    const click = selector => el(selector).click()
    const visible = selector => el(selector).waitFor({ state: 'visible' })
    const control = (attr, value) => '[' + attr + '="' + value + '"]'
    const open = async id => {
      await click(control('data-map-id', id))
      await visible(control('data-device', id))
    }
    const mapStatus = (id, state) => visible(control('data-map-id', id) + control('data-map-status', state))
    const noOverflow = async label => {
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      assert.ok(width <= 1280, label + ' document overflow: ' + width)
    }
    let refills = 0
    async function assist(id, best = 'assisted') {
      await open(id)
      if (best === 'solved') {
        await visible('[data-result="solved"]')
        await click('[data-reset]')
        await visible('[data-verify]')
      }
      await noOverflow(id + ' unsolved')
      const unlocked = el('.dc-hints p')
      assert.equal(await unlocked.count(), 0, id + ' started with hints')
      for (let n = 1; n <= 6; n++) {
        if (await el('[data-refill]').isVisible()) {
          assert.match(await el('[data-refill]').innerText(), /refill|free/i)
          await click('[data-refill]')
          refills++
        }
        const hint = el('[data-hint]')
        assert.match(await hint.innerText(), new RegExp('\\bH' + n + '\\b'))
        await hint.click()
        await unlocked.nth(n - 1).waitFor({ state: 'visible' })
      }
      assert.equal(await unlocked.count(), 6, id + ' hint count')
      for (let i = 0; i < 6; i++) {
        const text = await unlocked.nth(i).innerText()
        assert.match(text, new RegExp('^H' + (i + 1) + '\\b'))
        assert.doesNotMatch(text, /\p{Script=Han}/u, id + ' hint was not English')
      }
      await click('[data-assist]')
      await visible('[data-result="assisted"]')
      await noOverflow(id + ' assisted')
      await click('[data-home]')
      await mapStatus(id, best)
    }

    await page.goto(pathToFileURL(resolve(root, 'apps/web/offline/lab.html')).href)
    await visible('[data-map-id="P26"]')
    assert.match(await el('html').getAttribute('lang'), /^zh(?:-|$)/i)
    await click('[data-lang]')
    await visible('html[lang="en"] [data-map-id="P26"]')
    await noOverflow('English R03 map')

    const panel = (kind, value) => '.dc-panel ' + control('data-kernel-' + kind, value)
    const patchRoute = async (packet, port) => {
      await click(panel('packet', packet))
      await click(panel('port', port))
    }
    const patchStage = async (stage, card) => {
      await click(panel('stage', stage))
      await click(panel('card', card))
    }
    const read = (kind, key, attr) => el(panel(kind, key)).getAttribute('data-' + attr)

    await open('P26')
    for (const [packet, port] of [['A', 'K'], ['B', 'V'], ['C', 'S']]) await patchRoute(packet, port)
    await click('[data-verify]')
    assert.match(await el('[data-error]').innerText(), /more specific prefix/i)
    await click('[data-undo]')
    assert.equal(await read('packet', 'C', 'port'), '.')
    await click('[data-redo]')
    assert.equal(await read('packet', 'C', 'port'), 'S')
    await patchRoute('A', 'N')
    await click('[data-verify]')
    await visible('[data-result="solved"]')
    assert.match(await el('[data-result]').innerText(), /Relay routing archive: selected port V/i)

    await click('.dc-replay summary')
    const routeSlider = el('.dc-replay input[type="range"]')
    const routeSnapshot = el('.dc-replay [data-kernel-packet="A"]')
    await routeSlider.waitFor({ state: 'visible' })
    assert.equal(await routeSnapshot.getAttribute('data-port'), '.')
    await routeSlider.press('ArrowRight')
    assert.equal(await routeSnapshot.getAttribute('data-port'), 'K')
    await routeSlider.press('End')
    assert.equal(await routeSnapshot.getAttribute('data-port'), 'N')
    assert.equal(await read('packet', 'A', 'port'), 'N')
    assert.equal(await el('.dc-replay [data-kernel-port="K"]').isDisabled(), true)
    await noOverflow('P26 read-only replay')
    await click('[data-home]')
    await mapStatus('P26', 'solved')
    await assist('P26', 'solved')
    for (const id of ['P27', 'P28', 'P29']) await assist(id)

    await open('P30')
    for (const [stage, card] of [['lex', 'L'], ['ast', 'A'], ['types', 'T'], ['ir', 'U'], ['out', 'O']]) {
      await patchStage(stage, card)
    }
    await click('[data-verify]')
    assert.match(await el('[data-error]').innerText(), /product first/i)
    // J is an equivalent IR, intentionally different from the assisted answer.
    await patchStage('ir', 'J')
    await click('[data-undo]')
    assert.equal(await read('stage', 'ir', 'card'), 'U')
    await click('[data-redo]')
    assert.equal(await read('stage', 'ir', 'card'), 'J')
    await click('[data-verify]')
    await visible('[data-result="solved"]')
    assert.match(await el('[data-result]').innerText(), /verified integer output 14/i)

    await click('.dc-replay summary')
    const chainSlider = el('.dc-replay input[type="range"]')
    const chainSnapshot = el('.dc-replay [data-kernel-stage="ir"]')
    await chainSlider.waitFor({ state: 'visible' })
    assert.equal(await chainSnapshot.getAttribute('data-card'), '.')
    await chainSlider.press('End')
    assert.equal(await chainSnapshot.getAttribute('data-card'), 'J')
    assert.equal(await read('stage', 'ir', 'card'), 'J')
    assert.equal(await el('.dc-replay [data-kernel-card="U"]').isDisabled(), true)
    await noOverflow('P30 alternate IR and read-only replay')
    await click('[data-home]')
    await mapStatus('P30', 'solved')
    await assist('P30', 'solved')
    for (const id of ['P31', 'P32', 'P33', 'P34', 'P35']) await assist(id)

    await mapStatus('P26', 'solved')
    await mapStatus('P30', 'solved')
    assert.ok(refills >= 1, 'expected at least one free compute refill')
    await click('[data-ending]')
    await visible('[data-restart]')
    await noOverflow('English R03 ending')
    assert.deepEqual(errors, [])
    console.log('PASS R03 1280x720 EN offline: P26 longest-prefix and P30 alternate IR manual + assisted without downgrade; read-only replay; undo/redo; H1–H6 on 10 devices; ' +
      refills + ' refill(s); ending visible; no horizontal overflow, page errors, or network')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
