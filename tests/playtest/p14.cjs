// Run after build:map-playtest: node tests/playtest/p14.cjs [path/to/playtest.html]
const assert = require('node:assert/strict')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

async function main() {
  const file = process.argv[2] ?? resolve(__dirname, '../../apps/web/offline/playtest.html')
  const chrome = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  try {
    const page = await browser.newPage({ offline: true, locale: 'zh-CN', reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(8000)
    await page.goto(pathToFileURL(file).href)
    await page.locator('[data-map-id="P14"][data-map-status="open"]').click()
    const device = page.locator('[data-device="P14"]')
    const panel = device.locator('.dc-panel')
    const card = id => panel.locator('[data-pipe-card="' + id + '"]')
    const feedback = device.locator('[data-error], [data-result]')
    async function verify() {
      // Editing must dismiss the previous failure before checking the new draft.
      await feedback.waitFor({ state: 'hidden' })
      await device.locator('[data-verify]').click()
      await feedback.waitFor()
    }

    // Use the order players see, not the order in the rules or the solution.
    await panel.waitFor()
    const deck = await panel.locator('[data-pipe-card]:visible').evaluateAll(buttons => buttons
      .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)
      .map(button => button.dataset.pipeCard))
    assert.equal(deck.length, 8)
    assert.equal(new Set(deck).size, deck.length)
    for (let i = 0; i < 5; i++) {
      await card(deck[i]).click()
      await verify()
      assert.ok(await device.locator('[data-error]').isVisible(), 'Unexpected clear: ' + deck.slice(0, i + 1).join(' → '))
    }

    // Truncating before deduplication happens to work for the first five batches.
    await device.locator('[data-reset]').click()
    for (const id of ['positive', 'even', 'ascending', 'first2', 'unique']) await card(id).click()
    const tabs = panel.locator('.signal-sample-tabs button')
    const readings = async () => (await panel.locator('.signal-pipe-results dd').allTextContents()).map(s => JSON.parse(s))
    assert.equal(await tabs.count(), 6)
    for (let i = 0; i < 5; i++) {
      await tabs.nth(i).click()
      assert.equal(await tabs.nth(i).getAttribute('aria-pressed'), 'true')
      const [, actual, target] = await readings()
      assert.ok(Array.isArray(target))
      assert.deepEqual(actual, target, 'Expected a match on batch 0' + (i + 1))
    }
    await tabs.first().click()
    await verify()
    assert.ok(await device.locator('[data-error]').isVisible())
    assert.match(await feedback.innerText(), /批次\s*06|batch\s*06/i)
    await tabs.nth(5).click()
    const batch06 = [10, 6, 6, 0]
    assert.deepEqual(await readings(), [batch06, [6], [6, 10]])

    // Swap the last two cards to fix the pipeline without copying the hint order.
    await panel.locator('[data-slot="5"] button').filter({ hasText: '↑' }).click()
    assert.deepEqual(await readings(), [batch06, [6, 10], [6, 10]])
    await verify()
    assert.equal(await feedback.getAttribute('data-result'), 'solved')
    await page.locator('[data-home]').click()
    await page.locator('[data-map-id="P14"][data-map-status="solved"]').waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS offline P14: deck prefixes 1–5 rejected, batch 06 detects early trim, repaired plan clears on map')
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
