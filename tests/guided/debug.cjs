// Offline browser acceptance for the separate local debug file.
const assert = require('node:assert/strict')
const { existsSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { solve: solveKernel } = require('../r03/kernel.cjs')

const offline = resolve(__dirname, '../../apps/web/offline')
const chrome = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
const ids = Array.from({ length: 40 }, (_, i) => 'P' + String(i + 1).padStart(2, '0'))
const pick = (name, value) => '[data-' + name + '="' + value + '"]'
const url = name => pathToFileURL(join(offline, name + '.html'))
const modal = 'dialog[data-intro][open]'
const forbidden = '[data-archives], [data-save], [data-export], [data-import], [data-assist], [data-result="assisted"]'

function notice(page, log) {
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => log.push('page: ' + error.message))
  page.on('console', item => { if (item.type() === 'error') log.push('console: ' + item.text()) })
  page.on('request', request => { if (/^(https?|wss?):/i.test(request.url())) log.push('network: ' + request.url()) })
}

async function auditStorage(page) {
  await page.addInitScript(() => {
    const calls = []
    Object.defineProperty(window, '__debugStorageAudit', { value: calls })
    function spy(target, name, type) {
      const original = target[name]
      if (typeof original !== 'function') return
      target[name] = function (...args) {
        calls.push(type + '.' + name + '(' + String(args[0] ?? '') + ')')
        return Reflect.apply(original, this, args)
      }
    }
    for (const name of ['setItem', 'removeItem', 'clear']) spy(Storage.prototype, name, 'Storage')
    for (const name of ['open', 'deleteDatabase']) spy(IDBFactory.prototype, name, 'IndexedDB')
    for (const name of ['add', 'put', 'delete', 'clear']) spy(IDBObjectStore.prototype, name, 'IDBObjectStore')
  })
}

async function verifyEphemeral(page, step) {
  const actual = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    indexed: (await indexedDB.databases()).map(db => db.name),
    calls: window.__debugStorageAudit,
  }))
  assert.deepEqual(actual, { local: [], session: [], indexed: [], calls: [] }, step + ': debug cannot write browser storage or open a save database')
  assert.equal(await page.locator(forbidden).count(), 0, step + ': debug should not expose save, archive or assist controls')
}

async function solve(page, id) {
  const click = selector => page.locator(selector).click()
  const panel = (key, value) => '.dc-panel ' + pick(key, value)
  if (id === 'P03') {
    for (const index of [6, 4, 1]) await click(panel('light-index', index))
    // This original device validates automatically when all lamps go dark.
  } else if (id === 'P16') {
    for (const node of 'SPVBHGC') await click(panel('dispatch-node', node))
    await click('[data-verify]')
  } else if (id === 'P26') {
    await solveKernel(page, id)
  } else if (id === 'P36') {
    for (const id of 'ABC') await click(panel('zero-evidence', id))
    for (const id of 'ISHTVRC') await click(panel('zero-node', id))
    for (const place of ['tens', 'ones']) {
      const dial = page.locator(panel('zero-seal', place))
      assert.equal(await dial.getAttribute('data-value'), '0')
      for (let i = 0; i < 3; i++) await dial.locator(pick('zero-turn', 'plus')).click()
      assert.equal(await dial.getAttribute('data-value'), '3')
    }
    await click('[data-verify]')
  } else {
    throw new Error('No mouse solve sequence for ' + id)
  }
  await page.locator('[data-result="solved"]').waitFor({ state: 'visible' })
}

const options = {
  offline: true, viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', locale: 'zh-CN', serviceWorkers: 'block',
}

async function debug(browser) {
  const context = await browser.newContext(options)
  let phase = 'cold boot'
  try {
    const page = await context.newPage()
    const errors = []
    notice(page, errors)
    await auditStorage(page)
    const loc = selector => page.locator(selector)
    const see = selector => loc(selector).waitFor({ state: 'visible' })
    const click = selector => loc(selector).click()
    const menu = '[data-debug-menu]'
    const visibleJumps = () => loc(menu + ' [data-debug-jump]:visible').evaluateAll(nodes => nodes.map(node => node.dataset.debugJump).sort())
    const open = async id => {
      await click(menu + ' ' + pick('debug-jump', id))
      await see(pick('device', id) + ' .dc-panel')
      await see('[data-debug-back]')
      assert.equal(await loc('[data-result]').count(), 0, id + ' must start with no injected completion')
      assert.equal(await loc(forbidden).count(), 0)
    }
    const back = async () => {
      await click('[data-debug-back]')
      await see(menu)
    }
    await page.goto(url('debug').href)
    await see(menu)
    assert.equal(await page.evaluate(() => navigator.onLine), false)
    assert.deepEqual(await visibleJumps(), ids)
    assert.equal(await loc(menu + ' [data-debug-jump]:disabled').count(), 0, 'a debug level must not require earlier progress')
    assert.equal(await loc('[data-result]').count(), 0)
    await verifyEphemeral(page, phase)

    phase = 'menu filters when present'
    const query = loc('[data-debug-search]')
    if (await query.isVisible()) {
      await query.fill('P18')
      assert.deepEqual(await visibleJumps(), ['P18'])
      await query.fill('')
      assert.deepEqual(await visibleJumps(), ids)
    }
    if (await loc(pick('debug-sector', 'r02')).isVisible()) {
      await click(pick('debug-sector', 'r02'))
      assert.deepEqual(await visibleJumps(), ids.slice(15, 25))
      await click(pick('debug-sector', 'all'))
      assert.deepEqual(await visibleJumps(), ids)
    }

    phase = 'each of the 40 direct jumps opens its original unsolved device'
    // Visit out of campaign order, including locked story finales before any prerequisite.
    const first = ['P40', 'P25', 'P15', 'P35', 'P01']
    for (const id of [...first, ...ids.filter(id => !first.includes(id))]) {
      await open(id)
      await back()
    }
    await verifyEphemeral(page, phase)
    console.log('PASS debug menu: 40 enabled jumps, each original unsolved device opens out of order, return works')

    for (const id of ['P36', 'P26', 'P16', 'P03']) {
      phase = id + ' direct entry and independent clear'
      await open(id)
      await solve(page, id)
      await verifyEphemeral(page, phase)
      await back()
    }
    phase = 'reload resets debug results and has no storage'
    await page.reload()
    await see(menu)
    assert.deepEqual(await visibleJumps(), ids)
    for (const id of ['P03', 'P16', 'P26', 'P36']) {
      await open(id)
      await back()
    }
    await verifyEphemeral(page, phase)
    assert.deepEqual(errors, [])
    console.log('PASS debug P03/P16/P26/P36 hand-clears, reload resets results, zero save/archive access or writes, no errors/network')
  } catch (error) {
    throw new Error('Debug offline test failed during ' + phase + ': ' + error.message, { cause: error })
  } finally {
    await context.close()
  }
}

const maps = {
  r01: { stage: '.world-stage', first: 'P01', late: 'P15', attribute: 'data-required' },
  r02: { stage: '.metro-world__stage', first: 'P16', late: 'P25', attribute: 'data-main' },
  r03: { stage: '.lab-world__stage', first: 'P26', late: 'P35', attribute: 'data-main' },
  r04: { stage: '.zero-world__stage', first: 'P36', late: null, attribute: 'data-main' },
}
async function protectedEdition(browser, edition) {
  const context = await browser.newContext(options)
  try {
    const page = await context.newPage()
    const errors = []
    notice(page, errors)
    const loc = selector => page.locator(selector)
    const see = selector => loc(selector).waitFor({ state: 'visible' })
    async function inspectMap(sector, target, hash, firstVisit = false) {
      const entry = url(edition)
      entry.searchParams.set('debug', '1')
      entry.searchParams.set('puzzle', target)
      if (hash) entry.hash = sector
      await page.goto(entry.href)
      await see('.dc-shell' + pick('sector', sector))
      if (firstVisit && edition === 'guided') {
        await see(modal + ' [data-intro-skip]')
        await loc(modal + ' [data-intro-skip]').click()
        await loc(modal).waitFor({ state: 'hidden' })
      }
      const { stage, first, late, attribute } = maps[sector]
      const root = '.dc-map-layout ' + stage
      await see(root + ' svg[viewBox]')
      await see('.dc-map-layout .dc-rail ' + pick('next', first))
      const start = loc(root + ' ' + pick('map-id', first) + pick('map-status', 'open'))
      await start.waitFor({ state: 'visible' })
      assert.equal(await start.getAttribute(attribute), 'true', edition + ' lost the original chapter marker')
      if (late) {
        const locked = loc(root + ' ' + pick('map-id', late) + pick('map-status', 'locked'))
        await locked.waitFor({ state: 'visible' })
        assert.equal(await locked.isDisabled(), true, edition + ' must not unlock ' + late + ' via the query')
      }
      if (sector === 'r04') await see(root + ' ' + pick('map-id', 'P40') + pick('map-status', 'open'))
      assert.equal(await loc('[data-device], [data-debug-jump], [data-debug-menu], [data-debug-back], [data-result]').count(), 0)
      assert.equal(await loc(root + ' [data-map-status="solved"], ' + root + ' [data-map-status="assisted"]').count(), 0)
      await see('[data-save="saved"]')
      await see('[data-archives]')
    }
    await inspectMap(edition === 'guided' ? 'r01' : 'r04', 'P40', false, true)
    for (const sector of ['r01', 'r02', 'r03']) await inspectMap(sector, maps[sector].late, true)
    assert.deepEqual(errors, [])
    console.log('PASS ' + edition + ': debug query ignored, original map and chapter prerequisites intact')
  } finally {
    await context.close()
  }
}

async function main() {
  assert.ok(existsSync(chrome), 'Specify CHROME_PATH for a non-default Chrome installation.')
  for (const name of ['debug', 'guided', 'zero']) assert.ok(existsSync(join(offline, name + '.html')), 'Build the offline file first: ' + name)
  const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--mute-audio'] })
  try {
    await debug(browser)
    await protectedEdition(browser, 'guided')
    await protectedEdition(browser, 'zero')
  } finally {
    await browser.close()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
