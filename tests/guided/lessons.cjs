// Browser acceptance for the shipped guided file. This only uses an isolated profile.
const assert = require('node:assert/strict')
const { existsSync, mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { solve: solveGrid } = require('../r02/grid.cjs')

const app = resolve(__dirname, '../../apps/web/offline/guided.html')
const chrome = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
const shots = process.env.DECODE_SHOTS ? resolve(process.env.DECODE_SHOTS) : null
const pick = (name, value) => '[data-' + name + '="' + value + '"]'

async function run() {
  assert.ok(existsSync(app), 'Build the guided offline file before running this acceptance test.')
  assert.ok(existsSync(chrome), 'Set CHROME_PATH if Chrome is not installed in the default location.')
  if (shots) mkdirSync(shots, { recursive: true })
  const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--mute-audio'] })
  let phase = 'launch'
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 }, offline: true, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'zh-CN',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(7500)
    const errors = []
    const requests = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
    page.on('request', request => { if (/^(https?|wss?):/i.test(request.url())) requests.push(request.url()) })
    const loc = selector => page.locator(selector)
    const click = selector => loc(selector).click()
    const show = selector => loc(selector).waitFor({ state: 'visible' })
    const hide = selector => loc(selector).waitFor({ state: 'hidden' })
    const photo = async name => { if (shots) await page.screenshot({ path: join(shots, 'gd-' + name + '.png'), animations: 'disabled' }) }
    const home = async sector => {
      await click('[data-home]')
      await show(pick('guide-map', sector))
      await saved()
    }
    const saved = () => show('[data-save="saved"]')
    const device = id => show(pick('device', id) + ' ' + pick('guide', id))
    const example = 'dialog.gd-example[open]'
    const intro = 'dialog[data-intro][open]'
    const verify = () => click('[data-verify]')
    const budget = async () => ({
      cu: await loc('.dc-tally > strong').last().innerText(),
      levels: await loc('.dc-hints .dc-row small').innerText(),
      open: await loc('.dc-ruler [data-lit=true]').count(),
    })
    async function assist(id) {
      await device(id)
      for (let hint = 0; hint < 6; hint++) {
        if (await loc('[data-refill]').count()) await click('[data-refill]')
        await click('[data-hint]')
      }
      await click('[data-assist]')
      await show('[data-result="assisted"]')
      await saved()
    }

    phase = 'first briefing and bilingual switch'
    await page.goto(pathToFileURL(app).href)
    assert.equal(await page.evaluate(() => navigator.onLine), false)
    await show(intro + ' [data-intro-start]')
    await show('html[lang="zh-CN"]')
    assert.match(await loc(intro + ' h2').innerText(), /解码者/)
    await click(intro + ' [data-intro-lang]')
    await show('html[lang="en"]')
    assert.match(await loc(intro + ' h2').innerText(), /Decoder/i)
    assert.match(await loc(intro + ' [data-intro-start]').innerText(), /Start here/i)
    await click(intro + ' [data-intro-lang]')
    await show('html[lang="zh-CN"]')
    await photo('intro')
    await click(intro + ' [data-intro-start]')
    await hide(intro)
    await device('P01')

    phase = 'P01 briefing reopen and lesson disclosure'
    const beforeFirst = await budget()
    await show('[data-guide="P01"] [data-goal]')
    await photo('first')
    await click('[data-intro-open]')
    await show(intro)
    assert.equal(await loc(intro + ' [data-intro-start]').count(), 0, 'reopening a briefing in a puzzle must not offer restart')
    await click(intro + ' [data-intro-skip]')
    await hide(intro)
    assert.equal(await loc('[data-intro-open]:focus').count(), 1)
    await click('[data-guide="P01"] [data-fold]')
    await show('[data-guide="P01"] [data-fold][aria-expanded="false"]')
    await hide('[data-guide="P01"] [data-controls]')
    await click('[data-guide="P01"] [data-fold]')
    await show('[data-guide="P01"] [data-fold][aria-expanded="true"]')
    await show('[data-guide="P01"] [data-controls]')
    assert.deepEqual(await budget(), beforeFirst)
    console.log('PASS offline guided first briefing, language switch, return to P01, fold and reopen')

    phase = 'P01, P04 and P08 prerequisites'
    await assist('P01')
    for (const id of ['P04', 'P08']) {
      await click('.dc-result ' + pick('next', id))
      await assist(id)
    }
    await click('.dc-result ' + pick('next', 'P12'))
    await device('P12')

    phase = 'P12 free toy, inclusive start and exclusive end'
    await click(pick('story-device', 'RX-04'))
    await click(pick('story-log', 'M-26'))
    await saved()
    const chosen = () => loc('.dc-panel button[aria-pressed="true"]').evaluateAll(nodes =>
      nodes.map(node => [node.dataset.storyDevice, node.dataset.storyLog, node.dataset.storyIndex]))
    const beforeP12 = { picks: await chosen(), budget: await budget() }
    await click('[data-guide="P12"] [data-learn]')
    await show(example)
    const checkClock = async (time, row, slot) => {
      await click(example + ' ' + pick('clock-show', time))
      const toy = example + ' ' + pick('clock', time)
      await show(toy)
      assert.deepEqual(await loc(toy + ' .gd-links b').allTextContents(), ['Q', 'U', row, slot])
      assert.equal(await loc(toy + ' [data-log][data-used="true"]').count(), row === '—' ? 0 : 1)
    }
    await checkClock('08:59', 'JUNO', '△')
    await checkClock('09:00', 'MOSS', '☆')
    await photo('P12')
    await checkClock('09:30', '—', '—')
    await click(example + ' [data-back-to-task]')
    await hide(example)
    assert.deepEqual({ picks: await chosen(), budget: await budget() }, beforeP12)
    await click(pick('story-index', 'A-19'))
    await verify()
    await show('.dc-controls [data-error]')
    assert.equal(await loc('[data-result]').count(), 0, 'ending boundary must not close the wrong maintenance record')
    await click(pick('story-log', 'M-35'))
    await verify()
    await show('[data-result="solved"]')
    assert.deepEqual(await budget(), beforeP12.budget)
    await home('r01')
    await show(pick('map-id', 'P12') + pick('map-status', 'solved'))
    await photo('map')
    console.log('PASS P12 three toy time checks without touching draft, hints or CU; rejected wrong record and hand-solved real tables')

    phase = 'R02 entry and P18 optional unlock'
    await click(pick('chapter', 'r02'))
    await show(pick('guide-map', 'r02'))
    await hide(intro)
    await click(pick('next', 'P16'))
    await assist('P16')
    await home('r02')
    await show(pick('map-id', 'P18') + pick('map-status', 'open') + pick('main', 'false'))
    await click(pick('map-id', 'P18'))
    await device('P18')

    phase = 'P18 free pulse progression and independent solve'
    await click(pick('grid-node', 'B'))
    await saved()
    const board = async () => ({
      active: await loc('.dc-panel [data-grid-node][aria-pressed="true"]').getAttribute('data-grid-node'),
      colors: await loc('.dc-panel [data-grid-node] i[data-ink]').evaluateAll(items => items.map(item => item.dataset.ink)),
      shots: await loc('.dc-panel .mxg-history code').allTextContents(),
    })
    const beforeP18 = { board: await board(), budget: await budget() }
    await click('[data-guide="P18"] [data-learn]')
    await show(example)
    const checkPulse = async (step, current) => {
      await click(example + ' ' + pick('pulse-show', step))
      const toy = example + ' ' + pick('pulse-step', step)
      await show(toy)
      assert.deepEqual(await loc(toy + ' [data-teach-node]').evaluateAll(items => items.map(item => item.dataset.teachNode)), ['X', 'Y', 'Z'])
      assert.deepEqual(await loc(toy + ' i[data-current]').evaluateAll(items => items.map(item => item.dataset.current)), current)
      assert.deepEqual(await loc(toy + ' i[data-target]').evaluateAll(items => items.map(item => item.dataset.target)), ['1', '0', '0'])
    }
    await checkPulse(0, ['0', '0', '0'])
    await checkPulse(1, ['1', '1', '1'])
    await checkPulse(2, ['1', '0', '0'])
    await photo('P18')
    await click(example + ' [data-lesson-close]')
    await hide(example)
    assert.deepEqual({ board: await board(), budget: await budget() }, beforeP18)
    await solveGrid(page, 'P18')
    assert.deepEqual(await budget(), beforeP18.budget)
    await saved()
    assert.deepEqual(requests, [], 'no external requests are needed')
    assert.deepEqual(errors, [], 'no page or console errors expected')
    console.log('PASS P18 X/Y/Z propagation and overwrite without touching draft, hints or CU; original board hand-solved')
  } catch (error) {
    throw new Error('Guided lessons failed during ' + phase + ': ' + error.message, { cause: error })
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
