// Usage: node tests/guided/viewports.cjs [local dev/preview URL or guided.html path]
// Headless clean profile; all progress below is made through the UI.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const input = process.argv[2]
const host = input && /^https?:\/\//i.test(input) ? new URL(input) : null
if (host) assert.ok(['127.0.0.1', 'localhost'].includes(host.hostname), 'Use a local dev/preview server')
const entry = host?.href || (input?.startsWith('file:') ? input :
  pathToFileURL(resolve(input || resolve(__dirname, '../../apps/web/offline/guided.html'))).href)
const chapters = [
  { id: 'r01', map: '.world-map', road: '.world-conduit--trace', avatar: '.world-avatar', travel: '.world-active-path', first: 'P01', target: 'P02', count: 15 },
  { id: 'r02', map: '.metro-world', road: '.metro-world__rails', avatar: '.metro-world__tram', travel: '.metro-world__route', first: 'P16', target: 'P20', count: 10, unlock: true },
  { id: 'r03', map: '.lab-world', road: '.lab-world__corridor-lit', avatar: '.lab-world__analyst', travel: '.lab-world__route', first: 'P26', target: 'P30', count: 10, unlock: true },
  { id: 'r04', map: '.zero-world', road: '.zero-world__walk-seam', avatar: '.zero-world__avatar', travel: '.zero-world__route', first: 'P36', target: 'P37', count: 5 },
]
const node = id => '[data-map-id=' + id + ']'

async function run() {
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROME_PATH ??
      process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
  })
  const errors = []
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: !host,
      locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'no-preference' })
    const page = await ctx.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => {
      if (/^https?:/i.test(request.url()) && (!host || new URL(request.url()).origin !== host.origin)) errors.push(request.url())
    })
    const el = selector => page.locator(selector)
    const click = selector => el(selector).click()
    const wait = selector => el(selector).waitFor({ state: 'visible' })
    const hide = selector => el(selector).waitFor({ state: 'hidden' })
    const key = async (selector, code = 'Enter') => {
      await wait(selector)
      await el(selector).focus()
      assert.ok(await el(selector).evaluate(item => item === document.activeElement), selector + ' is not focusable')
      await page.keyboard.press(code)
    }
    const shot = async name => {
      if (process.env.DECODE_SHOTS) await page.screenshot({
        path: resolve(process.env.DECODE_SHOTS, 'ga-' + name + '.png'), animations: 'disabled',
      })
    }
    async function screen(name, selectors) {
      const issues = await page.evaluate(selectors => {
        const failures = []
        if (document.documentElement.scrollWidth > innerWidth + 1) failures.push('page wider than viewport')
        for (const selector of selectors) {
          const item = document.querySelector(selector)
          if (!item) { failures.push(selector + ' not found'); continue }
          const r = item.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0 || r.top < -1 || r.bottom > innerHeight + 1 ||
              r.left < -1 || r.right > innerWidth + 1) failures.push(selector + ' outside ' + JSON.stringify(r))
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!item.contains(hit)) failures.push(selector + ' covered')
        }
        return failures
      }, selectors)
      if (issues.length) await shot('error')
      assert.deepEqual(issues, [], name + ' ' + issues.join(', '))
    }

    await page.goto(entry)
    if (host && !/guided\.html$/i.test(host.pathname)) {
      await wait('[data-state=online]')
      await screen('landing', ['.guided-link'])
      await click('.guided-link')
    }
    await wait('[data-intro-skip]')
    await screen('intro', ['[data-intro-start]', '[data-intro-skip]'])
    await click('[data-intro-lang]')
    await wait('html[lang=en]')
    await screen('English intro', ['[data-intro-start]', '[data-intro-skip]'])
    await click('[data-intro-lang]')
    await page.keyboard.press('Escape')
    await hide('[data-intro-skip]')

    for (const { id, map, road, avatar, travel, first, target, count, unlock } of chapters) {
      const region = '.dc-shell[data-sector=' + id + '] .dc-map-layout ' + map
      const rail = '.dc-map-layout .dc-rail [data-next=' + first + ']'
      if (!await el(region).count()) {
        await wait('[data-save=saved]')
        await click('[data-chapter=' + id + ']')
      }
      await wait(region)
      const initialMarker = map + ' ' + node(first)
      assert.equal(await el(region + ' [data-map-id]').count(), count)
      assert.equal(await el(initialMarker).getAttribute('aria-current'), 'location', id + ' starts on its first device')
      assert.ok(await el(map + ' ' + road).evaluateAll(lines =>
        lines.filter(line => line.points.numberOfItems >= 2 && line.getTotalLength() > 0).length) > 0, id + ' has no drawn roads')
      await wait(map + ' ' + avatar)

      for (const lang of ['zh', 'en']) {
        if (!await el('html[lang^=' + lang + ']').count()) await click('[data-lang]')
        await wait('html[lang^=' + lang + ']')
        await screen(id + '-' + lang + ' old map', [initialMarker, rail, '[data-intro-open]'])
        if (!host) await shot(id + '-1280-' + lang)
        await click('[data-intro-open]')
        await wait('[data-intro-skip]')
        await click('[data-intro-skip]')
        await hide('[data-intro-skip]')
        if (lang === 'zh') await key(initialMarker)
        else await click(rail)
        const guide = '[data-guide=' + first + ']'
        await wait('[data-device=' + first + ']')
        await wait(guide)
        await screen(id + '-' + lang + ' guide', ['[data-learn]', '[data-fold]', '[data-goal]', '[data-controls]', '[data-pass]'])
        await click('[data-fold]')
        await hide('[data-goal]')
        await click('[data-fold]')
        await wait('[data-pass]')
        await click('[data-learn]')
        await screen(id + '-' + lang + ' basics', ['[data-lesson-close]', '[data-back-to-task]'])
        await wait('[data-concept]')
        await wait('[data-example]')
        await click('[data-back-to-task]')
        await hide('[data-back-to-task]')
        if (lang === 'en' && unlock) {
          for (let i = 0; i < 6; i++) await click('[data-hint]')
          await click('[data-assist]')
          await wait('[data-result=assisted]')
        }
        await click('[data-home]')
        await wait(region)
      }

      const moving = map + ' ' + avatar
      const activePath = map + ' ' + travel
      const before = await el(moving).getAttribute('transform')
      const destination = map + ' ' + node(target)
      assert.equal(await el(destination).getAttribute('data-map-status'), 'open', id + ' movement destination should be unlocked')
      await Promise.all([
        page.waitForFunction(({ moving, activePath, before }) => {
          const marker = document.querySelector(moving)
          const path = document.querySelector(activePath)
          return marker?.getAttribute('data-moving') === 'true' && marker.getAttribute('transform') !== before
            && path?.getTotalLength() > 0
        }, { moving, activePath, before }),
        click(destination),
      ])
      await wait('[data-device=' + target + ']')
      await wait('[data-guide=' + target + ']')
      await click('[data-home]')
      await wait(region)
      assert.equal(await el(destination).getAttribute('aria-current'), 'location', id + ' did not reach the destination')
      assert.notEqual(await el(moving).getAttribute('transform'), before)
      console.log('PASS', id, '1280×720 original map, roads, animated arrival, keyboard, rail and bilingual guide')
    }
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
