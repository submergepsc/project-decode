/*
 * Windows PowerShell, from the project root:
 * Make Playwright resolvable from Node first.
 * node tests/r01/playthrough.cjs [file-or-local-loopback-url]
 *
 * Default: apps/web/offline/play.html, in fresh Chrome with no network.
 * For a running dev/preview URL only that loopback origin is allowed.
 * The script never starts a server or changes the project or Chrome profile.
 */
const assert = require('node:assert/strict')
const { existsSync, readFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { pathToFileURL, fileURLToPath } = require('node:url')
const { chromium } = require('playwright')

const project = resolve(__dirname, '../..')
const pick = (key, value) => '[data-' + key + '="' + String(value) + '"]'
const fixture = name => JSON.parse(readFileSync(join(project, 'fixtures', name + '.json'), 'utf8'))
const p01 = fixture('P01')
const p02 = fixture('P02')
const p03 = fixture('P03')
const mainline = ['P01', 'P04', 'P08', 'P12', 'P15']
const ids = Array.from({ length: 15 }, (_, n) => 'P' + String(n + 1).padStart(2, '0'))
const requestIsRemote = url => /^(https?|wss?):/.test(url)

function targetOf(value) {
  const defaultFile = join(project, 'apps/web/offline/play.html')
  const url = /^https?:\/\/|^file:\/\//i.test(value ?? '')
    ? new URL(value)
    : pathToFileURL(value ? resolve(value) : defaultFile)
  if (url.protocol === 'file:') {
    assert.ok(existsSync(fileURLToPath(url)), 'Offline artifact not built: ' + url.href)
  } else {
    assert.ok(['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname), 'Only file or a loopback URL is supported')
  }
  return url
}

async function campaign(browser, url) {
  const offline = url.protocol === 'file:'
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    locale: 'zh-CN',
    reducedMotion: 'reduce',
    offline,
    serviceWorkers: 'block',
  })
  const external = []
  const errors = []
  let phase = 'boot'
  try {
    await context.route(/^(https?|wss?):\/\//, route => {
      const requestUrl = route.request().url()
      if (!offline && new URL(requestUrl).origin === url.origin) return route.continue()
      external.push(requestUrl)
      return route.abort('blockedbyclient')
    })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('request', request => {
      const value = request.url()
      if (requestIsRemote(value) && (offline || new URL(value).origin !== url.origin)) external.push(value)
    })
    await page.goto(url.href)
    if (offline) assert.equal(await page.evaluate(() => navigator.onLine), false, 'file opened with network disconnected')

    const find = selector => page.locator(selector)
    const click = selector => find(selector).click()
    const seen = selector => find(selector).waitFor({ state: 'visible' })
    const notSeen = selector => find(selector).waitFor({ state: 'hidden' })
    const node = id => pick('map-id', id)
    const nodeIs = (id, status) => seen(node(id) + pick('map-status', status))
    const series = async (key, values) => {
      for (const value of values) await click(pick(key, value))
    }
    const noClear = () => notSeen('[data-result]')
    const verify = () => click('[data-verify]')
    const rejected = async () => {
      await verify()
      await seen('[data-error]')
      await noClear()
    }
    const goMap = async () => {
      if (!await find(node('P01')).isVisible()) await click('[data-home]')
      await seen(node('P01'))
    }
    const open = async id => {
      await goMap()
      await nodeIs(id, 'open')
      await click(node(id))
      await notSeen(node('P01'))
    }
    const result = state => seen(pick('result', state))
    const reset = async () => {
      await click('[data-reset]')
      if (await find('[data-confirm]').isVisible()) await click('[data-confirm]')
    }
    const switchLang = async language => {
      await click('[data-lang]')
      await seen('html[lang^="' + language + '"]')
    }
    const setCell = async (index, bit) => {
      const cell = find(pick('cell', index))
      for (let attempt = 0; attempt < 3 && await cell.getAttribute('data-value') !== String(bit); attempt++) {
        await cell.click()
      }
      assert.equal(await cell.getAttribute('data-value'), String(bit), 'parity cell ' + index)
    }
    const restart = async () => {
      await click('[data-restart]')
      await click('[data-confirm]')
      await seen(node('P01'))
      await nodeIs('P01', 'open')
      await nodeIs('P04', 'locked')
      await nodeIs('P15', 'locked')
    }

    const solve = {
      async P01() {
        const damaged = p01.matrix.flat()
        const correct = p01.solutionMatrix.flat()
        const gaps = damaged.map((bit, i) => bit === null ? i : -1).filter(i => i !== -1)
        await click('[data-parity-check]')
        await notSeen('#editor-keys')
        for (const i of gaps) await setCell(i, i === gaps[0] ? 1 - correct[i] : correct[i])
        await click('[data-parity-check]')
        await notSeen('#editor-keys')
        await setCell(gaps[0], correct[gaps[0]])
        await click('[data-parity-check]')
        const keys = find('#editor-keys')
        await keys.fill(p01.rejected[0])
        await keys.press('Enter')
        await seen('.in-box [role="status"].in-bad')
        await noClear()
        await click('[data-load-keys]')
        assert.equal(await keys.inputValue(), p01.expected)
        await keys.press('Enter')
      },
      async P02() {
        await rejected()
        await click('[data-fill]')
        assert.equal(await find(pick('cell', 6)).getAttribute('data-value'), '0', 'the zero-count row is deduced')
        await page.getByRole('button', { name: '路径', exact: true }).click()
        const moves = p02.path.slice(1).map(([r, c]) => r * 3 + c)
        await click(pick('route-index', moves[0]))
        await rejected()
        await switchLang('en')
        assert.equal(await find(pick('route-index', moves[0])).getAttribute('aria-pressed'), 'true', 'language switch preserved the chosen step')
        await series('route-index', moves.slice(1))
        await verify()
        await result('solved')
        await find('.in-box code').filter({ hasText: p02.expected }).first().waitFor()
        await page.getByRole('button', { name: 'Matrix', exact: true }).click()
        const bits = await find('[data-cell]').evaluateAll(cells => cells.map(cell => cell.dataset.value).join(''))
        assert.equal(bits, p02.matrix.join(''), 'route and matrix converge on the same frame')
      },
      async P03() {
        await click(pick('light-index', 0))
        await noClear()
        await reset()
        const expected = p03.initialState.join('')
        const readLights = () => find('[data-light-index]').evaluateAll(cells => cells.map(cell => cell.dataset.on === 'true' ? '1' : '0').join(''))
        assert.equal(await readLights(), expected)
        const moves = p03.replay.map(key => (Number(key[1]) - 1) * 3 + key.charCodeAt(0) - 65)
        await series('light-index', moves)
        await result('solved')
        assert.equal(await readLights(), '000000000')
      },
      async P04() {
        await series('story-bit', ['A', 'B', 'C'])
        await rejected()
        await click(pick('story-bit', 'B'))
        await verify()
      },
      async P05() {
        await rejected()
        const solved = '0123230110323210'
        for (const [index, value] of [...solved].entries()) {
          const tile = find(pick('sudoku-cell', index))
          if (await tile.getAttribute('data-fixed') === 'false') {
            await click(pick('sudoku-paint', value))
            await tile.click()
          }
        }
        await verify()
      },
      async P06() {
        await rejected()
        assert.ok(await find(pick('memory-block', 'SYS')).isDisabled(), 'protected block cannot move')
        await click(pick('memory-block', 'B'))
        await click(pick('memory-slot', 1))
        await click(pick('memory-block', 'C'))
        await click(pick('memory-slot', 6))
        await verify()
      },
      async P07() {
        for (const [index, value] of [...'00100101'].entries()) {
          await click(pick('cache-event', index) + pick('cache-mark', value))
        }
        for (const [index, value] of [...'DC'].entries()) {
          await click(pick('cache-select', index))
          await click(pick('cache-page', value))
        }
        await verify()
      },
      async P08() {
        await series('story-packet', ['K-35', 'K-76', 'K-63', 'K-42', 'K-19'])
        await rejected()
        await reset()
        await series('story-packet', ['K-76', 'K-35', 'K-63', 'K-42', 'K-19'])
        await verify()
      },
      async P09() {
        await click(pick('knight-cell', 1))
        assert.equal(await find(pick('knight-cell', 1)).getAttribute('data-visited'), 'false')
        await series('knight-cell', [7, 4, 13, 24])
        await verify()
      },
      async P10() {
        await click(pick('pixel', 'A1'))
        await series('glyph', ['RN', 'GE', 'BX'])
        await rejected()
        await click(pick('pixel', 'B2'))
        await series('glyph', ['RN', 'GE', 'BX'])
        await verify()
      },
      async P11() {
        const flip = (frame, position) => click(pick('frame', frame) + ' ' + pick('hamming-bit', position))
        await flip(1, 3)
        await flip(2, 6)
        await flip(3, 1)
        await rejected()
        await flip(3, 0)
        await verify()
      },
      async P12() {
        await click(pick('story-device', 'RX-04'))
        await click(pick('story-log', 'M-26'))
        await click(pick('story-index', 'A-19'))
        await rejected()
        await click(pick('story-log', 'M-35'))
        await verify()
      },
      async P13() {
        await series('edge', ['SA','AD','DE','EG'])
        await rejected()
        await reset()
        await series('edge', ['SA','AC','CE','EG'])
        await verify()
      },
      async P14() {
        await click(pick('pipe-card', 'first2'))
        await rejected()
        await reset()
        await series('pipe-card', ['even','positive','unique','ascending','first2'])
        await verify()
      },
      async P15() {
        await click(pick('story-channel', 'R01-ENTRY'))
        await click(pick('story-bank', '11'))
        await click(pick('story-direction', 'forward'))
        await rejected()
        await series('story-slot', [3,1,4,2])
        await verify()
      },
    }

    await seen('html[lang^="zh"]')
    await goMap()
    assert.equal(await find('[data-map-id]').count(), 15)
    await nodeIs('P01','open')
    await nodeIs('P02','open')
    await nodeIs('P03','open')
    await nodeIs('P04','locked')
    await nodeIs('P15','locked')
    for (const id of ids) {
      phase = 'manual ' + id
      await open(id)
      await solve[id]()
      await result('solved')
      await goMap()
      await nodeIs(id, 'solved')
      if (id === 'P09') {
        phase = 'save and reload after P09'
        await seen(pick('save', 'saved'))
        await page.reload()
        await goMap()
        await nodeIs('P01','solved')
        await nodeIs('P09','solved')
        await nodeIs('P15','locked')
      }
      console.log('PASS manual', id)
    }
    phase = 'manual ending and restart'
    assert.equal(await find(pick('map-status', 'solved')).count(), 15)
    await click('[data-ending]')
    await seen('[data-restart]')
    await restart()
    assert.equal(await find(pick('map-status','solved')).count(), 0)
    assert.equal(await find(pick('map-status','assisted')).count(), 0)
    if (!await find('html[lang^="zh"]').isVisible()) await switchLang('zh')
    console.log('PASS independent ending and clean restart')

    for (const id of mainline) {
      phase = 'H6 mainline ' + id
      await open(id)
      for (let level = 1; level <= 6; level++) await click('[data-hint]')
      await click('[data-assist]')
      await result('assisted')
      await goMap()
      await nodeIs(id, 'assisted')
      console.log('PASS assisted', id)
    }
    phase = 'assisted ending without side quests'
    assert.equal(await find(pick('map-status','assisted')).count(), mainline.length)
    assert.equal(await find(pick('map-status','solved')).count(), 0)
    await click('[data-ending]')
    await seen('[data-restart]')
    assert.deepEqual(external, [], 'no network request escaped the local entry')
    assert.deepEqual(errors, [], 'no browser or page errors')
    console.log('PASS R01 15 manual clears, save/reload, dual-language draft, restart, five H6 mainline clears, ending; no external requests/errors')
  } catch (error) {
    throw new Error('R01 campaign failed during ' + phase + ': ' + error.message, { cause: error })
  } finally {
    await context.close()
  }
}

async function main() {
  const url = targetOf(process.argv[2])
  const executablePath = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
  assert.ok(existsSync(executablePath), 'Specify CHROME_PATH for a non-default Chrome installation')
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    console.log('Chrome', browser.version(), url.href)
    await campaign(browser, url)
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
