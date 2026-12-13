// Produces real, isolated chapter exports for the Evidence Board browser test.
// No stored browser profile, user save, or modified offline build is used.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { solve: solveKernel } = require('../r03/kernel.cjs')
const { solve: solveRecovery } = require('../r04/recovery.cjs')

const chapters = {
  r01: { page: 'play.html', puzzle: 'P03' },
  r02: { page: 'metro.html', puzzle: 'P16' },
  r03: { page: 'lab.html', puzzle: 'P26' },
  r04: { page: 'zero.html', puzzle: 'P36' },
}
const chapterUrl = name => pathToFileURL(resolve(__dirname, '../../apps/web/offline', name)).href

async function chapterBackups(browser) {
  const backups = {}
  for (const [sector, chosen] of Object.entries(chapters)) {
    // Separate throwaway storage and offline browser session for each original page.
    const context = await browser.newContext({
      offline: true, acceptDownloads: true, reducedMotion: 'reduce', viewport: { width: 1280, height: 720 },
    })
    try {
      const page = await context.newPage()
      page.setDefaultTimeout(10_000)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', req => {
        if (/^https?:/i.test(req.url())) errors.push('External request: ' + req.url())
      })
      const el = selector => page.locator(selector)
      const click = selector => el(selector).click()
      const wait = selector => el(selector).waitFor({ state: 'visible' })
      const target = '[data-map-id="' + chosen.puzzle + '"]'

      await page.goto(chapterUrl(chosen.page))
      await wait(target + '[data-map-status="open"]')
      await wait('[data-save="saved"]')
      assert.equal(await page.evaluate(() => navigator.onLine), false, sector)
      await click(target)
      if (sector === 'r01') {
        for (const index of [6, 4, 1]) await click('.dc-panel [data-light-index="' + index + '"]')
      } else if (sector === 'r02') {
        for (const node of 'SPVBHGC') await click('.dc-panel [data-dispatch-node="' + node + '"]')
        await click('[data-verify]')
      } else if (sector === 'r03') {
        await solveKernel(page, chosen.puzzle)
      } else {
        await solveRecovery(page, chosen.puzzle)
      }
      await wait('[data-result="solved"]')
      await click('[data-home]')
      await wait(target + '[data-map-status="solved"]')
      await wait('[data-save="saved"]')
      await click('[data-save="saved"]')
      const requested = page.waitForEvent('download')
      await click('[data-export]')
      const download = await requested
      const file = await download.path()
      assert.ok(file, sector + ' missing download')
      const bytes = readFileSync(file)
      await download.delete()

      const { format, schema, payload } = JSON.parse(bytes.toString('utf8'))
      assert.equal(format, 'project-decode/' + sector)
      assert.equal(schema, 1)
      assert.equal(payload.tracks[chosen.puzzle].best, 'solved')
      assert.equal(Object.values(payload.tracks).filter(track => track.best).length, 1)
      assert.deepEqual(errors, [])
      backups[sector] = bytes
    } finally {
      await context.close()
    }
  }
  return backups
}

module.exports = { chapters: chapterBackups, chapterBackups }
