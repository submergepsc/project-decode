// Run from the project root after both offline HTML files have been built.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const offlineFile = name => pathToFileURL(resolve(__dirname, '../../apps/web/offline', name)).href
const r01File = offlineFile('play.html')
const r02File = offlineFile('metro.html')
const fileError = /不兼容|incompatible/i
const marker = (puzzle, status) => '[data-map-id="' + puzzle + '"][data-map-status="' + status + '"]'

function ui(page) {
  const loc = selector => page.locator(selector)
  const click = selector => loc(selector).click()
  const wait = selector => loc(selector).waitFor()
  const saved = () => wait('[data-save="saved"]')
  const loadMap = puzzle => wait('[data-map-id="' + puzzle + '"]')
  const status = (puzzle, value) => wait(marker(puzzle, value))
  const home = () => click('[data-home]')
  const close = () => page.keyboard.press('Escape')
  const open = puzzle => click('[data-map-id="' + puzzle + '"]')
  return {
    page, loc, click, wait, saved, loadMap, status, home, open,
    async startAt(url, firstPuzzle) {
      await page.goto(url)
      await loadMap(firstPuzzle)
      await saved()
      assert.equal(await page.evaluate(() => navigator.onLine), false)
    },
    async toChapter(chapter, firstPuzzle) {
      await saved()
      await loc('[data-chapter="' + chapter + '"]:visible').first().click()
      await loadMap(firstPuzzle)
      await saved()
    },
    async restart() {
      await saved()
      await click('[data-save]')
      await click('[data-restart]')
      await click('[data-confirm]')
      await saved()
    },
    async backup(chapter, puzzle, result) {
      await saved()
      await click('[data-save]')
      const pending = page.waitForEvent('download')
      await click('[data-export]')
      const download = await pending
      const path = await download.path()
      assert.ok(path, 'download missing')
      const data = readFileSync(path)
      await download.delete()
      await close()
      const json = JSON.parse(data.toString())
      assert.equal(json.format, 'project-decode/' + chapter)
      assert.equal(json.schema, 1)
      assert.equal(json.payload.tracks[puzzle].best, result)
      return data
    },
    async upload(data) {
      await click('[data-save]')
      await loc('[data-import]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: data })
    },
    async expectRejected(data, puzzle, state) {
      await this.upload(data)
      await wait('.dc-banner')
      assert.match(await loc('.dc-banner').innerText(), fileError)
      await status(puzzle, state)
      assert.equal(await loc('[data-confirm]:visible').count(), 0)
      await click('.dc-banner button')
    },
    async restore(data, puzzle, before, after) {
      await this.upload(data)
      await wait('[data-confirm]')
      await status(puzzle, before) // Preview may not change the active session.
      await click('[data-confirm]')
      await status(puzzle, after)
      await saved()
    },
  }
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    headless: true, args: ['--mute-audio'],
  })
  try {
    const context = await browser.newContext({
      offline: true, reducedMotion: 'reduce', acceptDownloads: true, viewport: { width: 1920, height: 1080 },
    })
    const errors = []
    async function openPage() {
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => { if (/^https?:/.test(request.url())) errors.push('External request: ' + request.url()) })
      return ui(page)
    }

    const original = await openPage()
    await original.startAt(r01File, 'P03')
    await original.open('P03')
    for (const i of [6, 4, 1]) await original.click('[data-light-index="' + i + '"]')
    await original.wait('[data-result="solved"]')
    await original.home()
    await original.status('P03', 'solved')
    const legacyBackup = await original.backup('r01', 'P03', 'solved')
    await original.page.close()
    console.log('PASS original standalone R01: manual P03 and schema 1 export')

    const metro = await openPage()
    await metro.startAt(r02File, 'P16')
    await metro.status('P16', 'open')
    await metro.expectRejected(legacyBackup, 'P16', 'open')
    await metro.toChapter('r01', 'P03')
    if (await metro.loc(marker('P03', 'solved')).isVisible()) {
      console.log('PASS same Chrome context reads the legacy IndexedDB directly')
    } else {
      await metro.status('P03', 'open')
      await metro.restore(legacyBackup, 'P03', 'open', 'solved')
      console.log('PASS file-origin fallback: original R01 save restored via JSON')
    }
    await metro.toChapter('r02', 'P16')
    await metro.status('P16', 'open')
    await metro.open('P16')
    for (let i = 0; i < 6; i++) await metro.click('[data-hint]')
    await metro.click('[data-assist]')
    await metro.wait('[data-result="assisted"]')
    await metro.home()
    await metro.status('P16', 'assisted')
    const metroBackup = await metro.backup('r02', 'P16', 'assisted')
    console.log('PASS new R02: rejects R01 JSON, assists P16, exports R02 schema 1')

    await metro.toChapter('r01', 'P03')
    await metro.status('P03', 'solved')
    await metro.expectRejected(metroBackup, 'P03', 'solved')
    await metro.restart()
    await metro.status('P03', 'open')
    await metro.toChapter('r02', 'P16')
    await metro.status('P16', 'assisted')
    await metro.toChapter('r01', 'P03')
    await metro.status('P03', 'open')
    await metro.restore(legacyBackup, 'P03', 'open', 'solved')
    console.log('PASS original R01 JSON still imports after an R01 reset; R02 progress did not change')

    await metro.toChapter('r02', 'P16')
    await metro.status('P16', 'assisted')
    await metro.restart()
    await metro.status('P16', 'open')
    const invalid = JSON.parse(metroBackup.toString())
    invalid.payload.cu += 1
    await metro.expectRejected(Buffer.from(JSON.stringify(invalid)), 'P16', 'open')
    await metro.restore(metroBackup, 'P16', 'open', 'assisted')
    await metro.page.reload()
    await metro.loadMap('P16')
    await metro.status('P16', 'assisted')
    await metro.saved()
    await metro.toChapter('r01', 'P03')
    await metro.status('P03', 'solved')
    await metro.toChapter('r02', 'P16')
    await metro.status('P16', 'assisted')
    console.log('PASS R02 restart, damaged-save refusal, import preview, both chapters persisted through reload')

    const stale = await openPage()
    await stale.startAt(r02File, 'P16')
    await stale.status('P16', 'assisted')
    const oldLang = await metro.loc('html').getAttribute('lang')
    await metro.click('[data-lang]')
    await metro.wait('html[lang="' + (oldLang === 'en' ? 'zh-CN' : 'en') + '"]')
    await metro.saved()
    await stale.click('[data-lang]')
    await stale.wait('[data-save="conflict"]')
    await stale.wait('.dc-banner')
    await stale.page.close()
    assert.deepEqual(errors, [])
    console.log('PASS R02 two-tab overwrite blocked; no external requests or unhandled page errors')
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
