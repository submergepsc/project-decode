// Four-chapter offline migration test; run against the published local HTML files.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { solve: solveEvidence } = require('./evidence.cjs')

const routes = {
  r01: { html: 'play.html', puzzle: 'P03', result: 'solved' },
  r02: { html: 'metro.html', puzzle: 'P16', result: 'assisted' },
  r03: { html: 'lab.html', puzzle: 'P26', result: 'assisted' },
  r04: { html: 'zero.html', puzzle: 'P40', result: 'solved' },
}
const offline = name => pathToFileURL(resolve(__dirname, '../../apps/web/offline', name)).href
const map = puzzle => '[data-map-id="' + puzzle + '"]'
const mark = (chapter, value) => map(routes[chapter].puzzle) + '[data-map-status="' + value + '"]'
const parse = bytes => JSON.parse(bytes.toString())

function session(page) {
  const loc = selector => page.locator(selector)
  const click = selector => loc(selector).click()
  const wait = selector => loc(selector).waitFor()
  const saved = () => wait('[data-save="saved"]')
  const state = (chapter, value = routes[chapter].result) => wait(mark(chapter, value))
  const currentMap = chapter => wait(map(routes[chapter].puzzle))
  async function upload(data) {
    await click('[data-save]')
    await loc('[data-import]').setInputFiles({ name: 'chapter.json', mimeType: 'application/json', buffer: data })
  }
  return {
    page, loc, click, wait, saved, state,
    async start(chapter) {
      await page.goto(offline(routes[chapter].html))
      await currentMap(chapter)
      await saved()
      assert.equal(await page.evaluate(() => navigator.onLine), false)
    },
    async switch(chapter) {
      await saved()
      await loc('[data-chapter="' + chapter + '"]:visible').first().click()
      await currentMap(chapter)
      await saved()
    },
    async solve(chapter) {
      const { puzzle, result } = routes[chapter]
      await state(chapter, 'open')
      await click(map(puzzle))
      if (chapter === 'r01') {
        for (const index of [6, 4, 1]) await click('[data-light-index="' + index + '"]')
      } else if (chapter === 'r04') {
        await solveEvidence(page, puzzle)
      } else {
        for (let i = 0; i < 6; i++) await click('[data-hint]')
        await click('[data-assist]')
      }
      await wait('[data-result="' + result + '"]')
      await click('[data-home]')
      await state(chapter)
      await saved()
    },
    async export(chapter) {
      await saved()
      await click('[data-save]')
      const waiting = page.waitForEvent('download')
      await click('[data-export]')
      const download = await waiting
      const file = await download.path()
      assert.ok(file, 'download missing for ' + chapter)
      const data = readFileSync(file)
      await download.delete()
      await page.keyboard.press('Escape')
      await loc('dialog[open]').waitFor({ state: 'hidden' })
      const { format, schema, payload } = parse(data)
      assert.equal(format, 'project-decode/' + chapter)
      assert.equal(schema, 1)
      assert.equal(payload.tracks[routes[chapter].puzzle].best, routes[chapter].result)
      return data
    },
    async reject(chapter, data, before) {
      await upload(data)
      await wait('.dc-banner')
      assert.match(await loc('.dc-banner').innerText(), /不兼容|不匹配|损坏|incompatible|wrong chapter|damaged/i)
      await state(chapter, before)
      assert.equal(await loc('[data-confirm]:visible').count(), 0)
      await click('.dc-banner button')
    },
    async import(chapter, data, before) {
      await upload(data)
      await wait('[data-confirm]')
      await state(chapter, before) // Import preview must not mutate current play.
      await click('[data-confirm]')
      await state(chapter)
      await saved()
    },
    async fromLegacy(chapter, data) {
      if (await loc(mark(chapter, routes[chapter].result)).isVisible()) {
        console.log('PASS ' + chapter + ' read directly from the earlier offline entry')
      } else {
        await state(chapter, 'open')
        await this.import(chapter, data, 'open')
        console.log('PASS ' + chapter + ' recovered from the earlier JSON (file-origin fallback)')
      }
    },
    async restart(chapter) {
      await saved()
      await click('[data-save]')
      await click('[data-restart]')
      await click('[data-confirm]')
      await state(chapter, 'open')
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
    const open = async () => {
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        if (/^https?:/.test(request.url())) errors.push('External request: ' + request.url())
      })
      return session(page)
    }
    const backups = {}
    const earlierChapters = ['r01', 'r02', 'r03']
    for (const chapter of earlierChapters) {
      const old = await open()
      await old.start(chapter)
      await old.solve(chapter)
      backups[chapter] = await old.export(chapter)
      await old.page.close()
    }
    console.log('PASS earlier play.html, metro.html and lab.html each create an offline backup')

    const zero = await open()
    await zero.start('r04')
    await zero.state('r04', 'open')
    for (const puzzle of ['P36', 'P37', 'P38', 'P39', 'P40']) await zero.wait(map(puzzle) + '[data-map-status="open"]')
    for (const chapter of earlierChapters) await zero.reject('r04', backups[chapter], 'open')
    for (const chapter of earlierChapters) {
      await zero.switch(chapter)
      await zero.fromLegacy(chapter, backups[chapter])
    }
    await zero.switch('r04')
    await zero.solve('r04')
    backups.r04 = await zero.export('r04')

    await zero.restart('r04')
    for (const chapter of earlierChapters) {
      await zero.switch(chapter)
      await zero.state(chapter)
      await zero.reject(chapter, backups.r04, routes[chapter].result)
      assert.deepEqual(parse(await zero.export(chapter)), parse(backups[chapter]), chapter + ' changed during the R04 reset')
      await zero.import(chapter, backups[chapter], routes[chapter].result)
    }
    await zero.switch('r04')
    await zero.state('r04', 'open')
    const bad = parse(backups.r04)
    bad.payload.cu += 1
    await zero.reject('r04', Buffer.from(JSON.stringify(bad)), 'open')
    await zero.import('r04', backups.r04, 'open')
    console.log('PASS R04 reset isolated; wrong-chapter and corrupt imports rejected; all four backups preview and restore')

    await zero.page.reload()
    await zero.state('r04')
    await zero.saved()
    for (const chapter of [...earlierChapters, 'r04']) {
      await zero.switch(chapter)
      await zero.state(chapter)
    }
    const stale = await open()
    await stale.start('r04')
    await stale.state('r04')
    const oldLang = await zero.loc('html').getAttribute('lang')
    await zero.click('[data-lang]')
    await zero.wait('html[lang="' + (oldLang === 'en' ? 'zh-CN' : 'en') + '"]')
    await zero.saved()
    await stale.click('[data-lang]')
    await stale.wait('[data-save="conflict"]')
    await stale.wait('.dc-banner')
    await stale.page.close()

    for (const chapter of earlierChapters) {
      const earlier = await open()
      await earlier.start(chapter)
      await earlier.state(chapter)
      assert.deepEqual(parse(await earlier.export(chapter)), parse(backups[chapter]), chapter + ' original entry no longer matches its backup')
      await earlier.page.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS four-chapter reload, stale R04 tab blocked, earlier entries unchanged, no HTTP(S) requests or page errors')
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
