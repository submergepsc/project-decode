// Standalone Chrome regression for the offline R02 English playthrough.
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
    const slot = number => el('.dc-panel [data-dispatch-slot="' + number + '"] strong')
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

    await page.goto(pathToFileURL(resolve(root, 'apps/web/offline/metro.html')).href)
    await visible('[data-map-id="P16"]')
    assert.match(await el('html').getAttribute('lang'), /^zh(?:-|$)/i)
    await click('[data-lang]')
    await visible('html[lang="en"] [data-map-id="P16"]')
    await noOverflow('English R02 map')

    await open('P16')
    await click('.dc-panel [data-dispatch-node="H"]')
    await click('[data-verify]')
    assert.match(await el('[data-error]').innerText(), /H is scheduled too early/i)
    assert.equal(await slot(1).innerText(), 'H')
    await click('[data-undo]')
    assert.equal(await slot(1).innerText(), '·')
    await click('[data-redo]')
    assert.equal(await slot(1).innerText(), 'H')
    await click('[data-undo]')
    assert.equal(await slot(1).innerText(), '·')
    for (const id of 'SPVBHGC') await click('.dc-panel ' + control('data-dispatch-node', id))
    await click('[data-verify]')
    await visible('[data-result="solved"]')
    assert.match(await el('[data-result]').innerText(), /Stabilize before hoisting/i)

    await click('.dc-replay summary')
    const review = el('.dc-replay input[type="range"]')
    const reviewSlot = el('.dc-replay [data-dispatch-slot="1"] strong')
    await review.waitFor({ state: 'visible' })
    assert.equal(await reviewSlot.innerText(), '·')
    await review.press('ArrowRight')
    assert.equal(await reviewSlot.innerText(), 'S')
    await review.press('End')
    assert.equal(await el('.dc-replay [data-dispatch-slot="7"] strong').innerText(), 'C')
    assert.equal(await slot(1).innerText(), 'S')
    assert.equal(await el('.dc-replay [data-dispatch-node="H"]').isDisabled(), true)
    await noOverflow('P16 read-only replay')
    await click('[data-home]')
    await mapStatus('P16', 'solved')
    await assist('P16', 'solved')
    for (const id of ['P17', 'P18', 'P19']) await assist(id)

    await open('P20')
    const patch = async (wire, segment) => {
      await click('.dc-panel ' + control('data-display-wire', wire))
      await click('.dc-panel ' + control('data-display-segment', segment))
    }
    const miswired = 'bdfagce'
    for (let i = 0; i < miswired.length; i++) await patch(i + 1, miswired[i])
    await click('[data-verify]')
    assert.match(await el('[data-error]').innerText(), /Calibration 1 failed/i)
    await patch(1, 'd')
    await patch(2, 'b')
    await click('.dc-panel [data-display-row="4"]')
    await visible('.dc-panel [data-display-digit="live"][data-on="bcfg"]')
    await visible('.dc-panel [data-display-digit="L"][data-on="abcdg"]')
    await visible('.dc-panel [data-display-digit="R"][data-on="acdfg"]')
    await click('[data-verify]')
    await visible('[data-result="solved"]')
    assert.match(await el('[data-result]').innerText(), /L\s*=\s*3,\s*R\s*=\s*5/i)
    await noOverflow('P20 manual completion')
    await click('[data-home]')
    await mapStatus('P20', 'solved')
    await assist('P20', 'solved')
    for (const id of ['P21', 'P22', 'P23', 'P24', 'P25']) await assist(id)

    await mapStatus('P16', 'solved')
    await mapStatus('P20', 'solved')
    assert.ok(refills >= 1, 'expected at least one free compute refill')
    await click('[data-ending]')
    await visible('[data-restart]')
    await noOverflow('English R02 ending')
    assert.deepEqual(errors, [])
    console.log('PASS R02 1280x720 EN offline: P16/P20 wrong + manual + no assisted downgrade; read-only replay; undo/redo; H1–H6 on 10 devices; ' +
      refills + ' refill(s); ending visible; no horizontal overflow, page errors, or network')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
