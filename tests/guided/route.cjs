// Usage: node tests/guided/route.cjs [path to rebuilt offline guided.html]
// Independent clean Chrome profile, real UI only. Never seeds or reads game storage.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const recovery = require('../r04/recovery.cjs')

const viewport = { width: 1280, height: 720 }
const input = process.argv[2] ?? resolve(__dirname, '../../apps/web/offline/guided.html')
const entry = /^file:\/\//i.test(input) ? new URL(input) : pathToFileURL(resolve(input))
assert.equal(entry.protocol, 'file:', 'This test must use the offline HTML')
const chapters = [
  { sector: 'r01', start: 1, end: 15, main: ['P01', 'P04', 'P08', 'P12', 'P15'], stage: '.world-stage', finale: '.world-finale' },
  { sector: 'r02', start: 16, end: 25, main: ['P16', 'P20', 'P25'], stage: '.metro-world__stage', finale: '.metro-finale' },
  { sector: 'r03', start: 26, end: 35, main: ['P26', 'P30', 'P35'], stage: '.lab-world__stage', finale: '.lab-finale' },
  { sector: 'r04', start: 36, end: 40, main: ['P36'], stage: '.zero-world__stage', finale: '[data-zero-trace=baseline]' },
]
const ids = ({ start, end }) => Array.from({ length: end - start + 1 }, (_, n) =>
  'P' + String(start + n).padStart(2, '0'))
const pick = (name, value) => '[data-' + name + '="' + value + '"]'
const node = id => pick('map-id', id)
const panel = id => pick('device', id)
const guide = id => panel(id) + ' ' + pick('guide', id)
const map = '.dc-map-layout'
const rail = map + ' .dc-rail'
const scene = chapter => map + ' ' + chapter.stage
const marker = (chapter, id) => scene(chapter) + ' ' + node(id)
const normalize = s => s.trim().replace(/\s+/g, ' ')
const han = /\p{Script=Han}/u

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ??
      process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio'],
  })
  let phase = 'boot'
  try {
    const context = await browser.newContext({
      viewport, locale: 'zh-CN', offline: true, serviceWorkers: 'block', reducedMotion: 'no-preference',
    })
    const errors = []
    await context.route(/^(https?|wss?):\/\//, route => {
      errors.push('network: ' + route.request().url())
      return route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', e => errors.push('page: ' + e.message))
    page.on('console', e => { if (e.type() === 'error') errors.push('console: ' + e.text()) })
    page.on('websocket', s => errors.push('websocket: ' + s.url()))

    const el = s => page.locator(s)
    const see = s => el(s).waitFor({ state: 'visible' })
    const hide = s => el(s).waitFor({ state: 'hidden' })
    const click = s => el(s).click()
    const text = async s => {
      await see(s)
      return normalize(await el(s).innerText())
    }
    const key = async (s, keyName = 'Enter') => {
      const target = el(s)
      await see(s)
      await target.focus()
      assert.equal(await target.evaluate(node => node === document.activeElement), true, s + ' not focusable')
      await page.keyboard.press(keyName)
    }
    const save = () => see('[data-save=saved]')
    const useLanguage = async name => {
      const selector = name === 'zh' ? 'html[lang^=zh]' : 'html[lang=en]'
      if (!(await el(selector).count())) await key('[data-lang]')
      await see(selector)
    }
    const settleMap = async chapter => {
      await see('.dc-shell' + pick('sector', chapter.sector))
      await see(scene(chapter) + ' svg[viewBox]')
      await see(marker(chapter, ids(chapter)[0]))
      await see(rail)
    }
    const home = async chapter => {
      await key('[data-home]')
      await settleMap(chapter)
    }
    const rows = chapter => el(scene(chapter) + ' [data-map-id]').evaluateAll(nodes => nodes.map(n => ({
      id: n.getAttribute('data-map-id'),
      main: n.getAttribute('data-required') ?? n.getAttribute('data-main'),
      status: n.getAttribute('data-map-status'),
    })).sort((a, b) => a.id.localeCompare(b.id)))
    const clearance = (chapter, state, completed, next) => {
      assert.deepEqual(state.map(row => row.id), ids(chapter), 'chapter map IDs')
      const expectedMain = new Set(chapter.main)
      for (const row of state) {
        assert.equal(row.main, String(expectedMain.has(row.id)), row.id + ' main/optional marker')
        assert.ok(['locked', 'open', 'assisted', 'solved'].includes(row.status), row.id + ' status ' + row.status)
        if (completed.has(row.id)) assert.equal(row.status, completed.get(row.id), row.id + ' clear type')
        else assert.ok(['locked', 'open'].includes(row.status), row.id + ' unexpectedly cleared')
        if (row.id === next) assert.equal(row.status, 'open', row.id + ' next but locked')
      }
    }
    const railAction = async next => {
      const actions = el(rail + ' [data-next]')
      if (next) {
        await see(rail + ' ' + pick('next', next))
        assert.equal(await actions.count(), 1, 'right rail should offer exactly one next chapter device')
        await hide(rail + ' [data-ending]')
      } else {
        assert.equal(await actions.count(), 0, 'right rail should not send players to optional devices')
        await see(rail + ' [data-ending]')
      }
    }
    const noHorizontalOverflow = async label => {
      const dims = await page.evaluate(() => ({
        w: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }))
      assert.ok(dims.content <= dims.w + 1, label + ' horizontal scroll: ' + JSON.stringify(dims))
    }
    const mapReachability = async chapter => {
      await noHorizontalOverflow(chapter.sector + ' map')
      for (const id of ids(chapter)) {
        const button = el(marker(chapter, id))
        await button.scrollIntoViewIfNeeded()
        const hit = await button.evaluate(n => {
          const b = n.getBoundingClientRect()
          const covering = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
          return {
            contained: b.width > 0 && b.height > 0 && b.left >= -1 && b.right <= innerWidth + 1 &&
              b.top >= -1 && b.bottom <= innerHeight + 1,
            reached: n.contains(covering),
            covering: covering?.closest('[data-map-id]')?.getAttribute('data-map-id') ??
              covering?.classList.value ?? null,
          }
        })
        assert.ok(hit.contained && hit.reached, chapter.sector + ' node ' + id +
          ' clipped or covered: ' + JSON.stringify(hit))
      }
    }
    const progress = async () => {
      const tally = await text('.dc-tally')
      assert.match(tally, /\d+\s*CU\b/, 'Missing compute balance: ' + tally)
      const hints = await text('.dc-hints .dc-row small')
      assert.match(hints, /^\d+\s*\/\s*6$/, 'Missing hint count: ' + hints)
      return [tally, hints]
    }
    const visited = new Set()
    async function inspectLanguage(id, language) {
      phase = id + ' guide ' + language
      await useLanguage(language)
      await see(guide(id))
      const before = await progress()
      assert.match(before[1], /^0\s*\//, id + ' guide must not reveal H1')
      assert.equal(await el(panel(id) + ' [data-result]').count(), 0, id + ' was already cleared')
      const contents = []
      for (const field of ['goal', 'controls', 'pass']) {
        contents.push(await text(guide(id) + ' [data-' + field + ']'))
      }
      await key(guide(id) + ' [data-learn]')
      await see('[data-lesson-close]:visible')
      for (const field of ['concept', 'example']) {
        contents.push(await text('[data-' + field + ']:visible'))
      }
      for (const [i, copy] of contents.entries()) {
        assert.ok(copy.length > 3, id + ' guide field ' + i + ' empty')
        assert.match(copy, language === 'zh' ? han : /[A-Za-z]{2}/,
          id + ' guide field ' + i + ' not ' + language)
      }
      if (language === 'zh') await page.keyboard.press('Escape')
      else await key('[data-lesson-close]:visible')
      await hide('[data-lesson-close]:visible')
      assert.deepEqual(await progress(), before, id + ' lesson changed compute, hint count or progress')
      assert.equal(await el(panel(id) + ' [data-result]').count(), 0, id + ' lesson cleared the puzzle')
      return contents
    }
    async function inspect(id) {
      assert.ok(!visited.has(id), 'Guide visited twice: ' + id)
      await see(panel(id))
      const zh = await inspectLanguage(id, 'zh')
      const en = await inspectLanguage(id, 'en')
      for (let i = 0; i < zh.length; i++) assert.notEqual(zh[i], en[i], id + ' untranslated field ' + i)
      await useLanguage('zh')
      visited.add(id)
    }
    async function assist(id) {
      phase = id + ' H1–H6'
      for (let level = 1; level <= 6; level++) {
        if (await el('[data-refill]').isVisible()) await click('[data-refill]')
        assert.match(await text('[data-hint]'), new RegExp('H' + level + '\\b'))
        await click('[data-hint]')
        assert.match(await text('.dc-hints .dc-row small'), new RegExp('^' + level + '\\s*/\\s*6$'))
      }
      await click('[data-assist]')
      await see('[data-result=assisted]')
      await save()
      return 'assisted'
    }

    await page.goto(entry.href)
    assert.equal(await page.evaluate(() => navigator.onLine), false)
    await see('[data-intro-skip]')
    await key('[data-intro-skip]')
    await hide('[data-intro-skip]')
    await useLanguage('zh')

    for (const [index, chapter] of chapters.entries()) {
      const following = chapters[index + 1]
      phase = chapter.sector + ' opening map'
      await settleMap(chapter)
      await hide('[data-intro-skip]')
      const completed = new Map()
      const initial = await rows(chapter)
      clearance(chapter, initial, completed, chapter.main[0])
      await mapReachability(chapter)
      await useLanguage('en')
      assert.deepEqual(await rows(chapter), initial, chapter.sector + ' map semantics changed in English')
      await mapReachability(chapter)
      await useLanguage('zh')
      await railAction(chapter.main[0])

      for (const [mainIndex, id] of chapter.main.entries()) {
        phase = chapter.sector + ' next ' + id
        clearance(chapter, await rows(chapter), completed, id)
        await railAction(id)
        // Use the spatial node at least once in every chapter, and also test
        // the original right-hand mainline shortcut on later devices.
        if (mainIndex === 0 && chapter.main.length > 1) await key(marker(chapter, id))
        else await key(rail + ' ' + pick('next', id))
        await inspect(id)
        if (id === 'P36') {
          phase = id + ' unassisted actual controls'
          await recovery.solve(page, id)
          await save()
          completed.set(id, 'solved')
        } else completed.set(id, await assist(id))
        await home(chapter)
      }

      phase = chapter.sector + ' ending before any optional guide'
      clearance(chapter, await rows(chapter), completed)
      const finished = await rows(chapter)
      await railAction()
      const optional = finished.filter(row => !chapter.main.includes(row.id))
      for (const row of optional) assert.equal(row.status, 'open', row.id + ' optional access after mainline')
      await key(rail + ' [data-ending]')
      await see(chapter.finale)
      await see('[data-home]')
      if (following) await see(pick('continue', following.sector))
      else assert.equal(await el('[data-continue]').count(), 0)
      await home(chapter)

      for (const [i, { id }] of optional.entries()) {
        phase = chapter.sector + ' optional ' + id
        if (i === 0) await key(marker(chapter, id))
        else await click(marker(chapter, id))
        await inspect(id)
        await home(chapter)
      }
      assert.deepEqual(await rows(chapter), finished, chapter.sector + ' optional tutorial changed map status')
      console.log('PASS', chapter.sector, ids(chapter).length + ' bilingual guides, keyboard, free lessons, clean required-only ending')
      await key(rail + ' [data-ending]')
      await see(chapter.finale)
      if (following) {
        phase = chapter.sector + ' transition to ' + following.sector
        await save()
        await key(pick('continue', following.sector))
        await settleMap(following)
      } else {
        phase = 'final reload'
        await home(chapter)
        await save()
        await page.reload()
        await settleMap(chapter)
        await hide('[data-intro-skip]')
        assert.deepEqual(await rows(chapter), finished, 'required progress did not survive reload')
      }
    }

    assert.deepEqual([...visited].sort(), chapters.flatMap(ids), 'Guide coverage must be exactly P01–P40')
    assert.deepEqual(errors, [], 'Unexpected network requests or browser errors')
    console.log('PASS', browser.version(), '1280×720 offline, 40 Chinese/English guides, all 12 mainline devices, all four endings, progress reloaded')
  } catch (e) {
    throw new Error('Guided route failed during ' + phase + ': ' + e.message, { cause: e })
  } finally {
    await browser.close()
  }
}

run().catch(e => { console.error(e); process.exitCode = 1 })
