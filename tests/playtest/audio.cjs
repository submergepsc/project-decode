const assert = require('node:assert/strict')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

async function main() {
  const file = process.argv[2] ?? resolve(__dirname, '../../apps/web/offline/playtest.html')
  const chrome = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  try {
    const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    const failures = []
    page.on('pageerror', error => failures.push(error.message))
    await page.addInitScript(() => {
      const Native = window.AudioContext
      const probe = window.probe = { contexts: [], loops: [], rms: () => 0 }
      window.AudioContext = class extends Native {
        constructor() { super(); probe.contexts.push(this) }
        createBufferSource() {
          const source = super.createBufferSource()
          const start = source.start.bind(source)
          source.start = (...args) => {
            if (source.loop) {
              probe.loops.push(source)
              const analyser = this.createAnalyser()
              source.connect(analyser)
              const data = new Float32Array(analyser.fftSize)
              probe.rms = () => {
                analyser.getFloatTimeDomainData(data)
                return Math.sqrt(data.reduce((n,v)=>n + v*v,0)/data.length)
              }
            }
            return start(...args)
          }
          return source
        }
      }
    })
    await page.goto(pathToFileURL(file).href)
    const intro = page.locator('dialog[data-intro][open] [data-intro-skip]')
    const audio = page.locator('[data-audio]')
    await audio.waitFor({state:'attached'})
    assert.equal(await audio.getAttribute('aria-pressed'), 'false')
    assert.equal(await page.evaluate(() => window.probe.contexts.length), 0)
    if (await intro.isVisible()) await intro.click()
    else {
      await page.locator('[data-playtest-open]').click()
      await page.keyboard.press('Escape')
    }
    await page.waitForFunction(() => window.probe.loops.length === 1 && window.probe.rms() > 0.025)
    assert.equal(await audio.getAttribute('aria-pressed'), 'true')
    await page.locator('[data-chapter="r03"]').click()
    if (await intro.isVisible()) await intro.click()
    await page.waitForFunction(() => window.probe.loops.length === 2 && window.probe.rms() > 0.025)
    assert.equal(await audio.getAttribute('aria-pressed'), 'true')
    await page.locator('[data-map-id="P26"]').click()
    await page.locator('[data-device="P26"]').waitFor()
    const course = page.locator('[data-course-background]')
    assert.match(await course.innerText(), /CIDR/)
    const brief = await page.locator('.gd-lesson').boundingBox()
    const work = await page.locator('.dc-work').boundingBox()
    const side = await page.locator('.dc-guide').boundingBox()
    assert.ok(Math.abs(brief.x-work.x)<2 && brief.y<work.y && side.x>brief.x+brief.width)
    await page.setViewportSize({width:390,height:844})
    const mobileWork = await page.locator('.dc-work').boundingBox()
    const mobileSide = await page.locator('.dc-guide').boundingBox()
    assert.ok(Math.abs(mobileWork.x-mobileSide.x)<2 && mobileSide.y>mobileWork.y)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390)
    await page.setViewportSize({width:1280,height:720})
    await page.locator('[data-home]').click()
    await page.locator('[data-map-id="P27"]').click()
    await page.locator('[data-device="P27"]').waitFor()
    await page.waitForFunction(() => window.probe.rms() === 0)
    assert.equal(await audio.getAttribute('aria-pressed'), 'true')
    await page.locator('[data-home]').click()
    await page.waitForFunction(() => window.probe.loops.length === 3 && window.probe.rms() > 0.025)
    await audio.click()
    await page.waitForFunction(() => window.probe.contexts[0]?.state === 'closed')
    assert.equal(await audio.getAttribute('aria-pressed'), 'false')
    await page.locator('[data-chapter="r04"]').click()
    await page.waitForSelector('.dc-shell[data-sector=r04]')
    assert.equal(await audio.getAttribute('aria-pressed'), 'false')
    assert.equal(await page.evaluate(() => window.probe.contexts.length), 1)
    assert.deepEqual(failures, [])
    console.log('PASS offline Chrome: first-interaction audible BGM, visible course context and responsive layout, quiet P27, and persistent tab mute')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
