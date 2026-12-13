// Optional local integration test. Requires Playwright with an installed Chrome
// (CHROME_PATH override supported), and a previously built prototype HTML.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const ts = require(resolve('apps/web/node_modules/typescript'))

async function main() {
  const source = readFileSync(resolve(__dirname, 'index.ts'), 'utf8')
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const code = 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
  const file = pathToFileURL(resolve('prototype/dist/index.html')).href
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? resolve(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
    headless: true,
  })
  try {
    const context = await browser.newContext({ offline: true })
    const a = await context.newPage()
    const b = await context.newPage()
    const bind = async (page, navigate = true) => {
      if (navigate) await page.goto(file)
      await page.evaluate(async moduleUrl => { window.testStore = await import(moduleUrl) }, code)
    }
    await Promise.all([bind(a), bind(b)])
    assert.equal(await a.evaluate(() => navigator.onLine), false)
    assert.equal(await a.evaluate(() => testStore.loadSave()), null)
    assert.equal(await a.evaluate(() => testStore.saveGame({ room: '入口' }, 0)), 1)
    assert.deepEqual(await b.evaluate(() => testStore.loadSave()), { revision: 1, payload: { room: '入口' } })
    const write = (page, value) => page.evaluate(payload =>
      testStore.saveGame(payload, 1).catch(error => error.message), value)
    const result = await Promise.all([write(a, { room: 'A' }), write(b, { room: 'B' })])
    const winner = result[0] === 2 ? 'A' : 'B'
    assert.deepEqual([...result].sort(), [2, 'CONFLICT'])
    await b.reload()
    await bind(b, false)
    assert.deepEqual(await b.evaluate(() => testStore.loadSave()), { revision: 2, payload: { room: winner } })
    await b.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('project-decode-r01', 1)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('saves', 'readwrite')
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onabort = () => { db.close(); reject(tx.error) }
        const store = tx.objectStore('saves')
        const request = store.get('single')
        request.onsuccess = () => store.put({ ...request.result, latest: 'damaged' }, 'single')
      }
    }))
    assert.deepEqual(await a.evaluate(() => testStore.loadSave()), { revision: 2, payload: { room: '入口' }, recovered: true })
    assert.equal(await a.evaluate(() => testStore.saveGame({ room: 'REBUILT' }, 2)), 3)
    assert.deepEqual(await b.evaluate(() => testStore.loadSave()), { revision: 3, payload: { room: 'REBUILT' } })
    const noIDB = await context.newPage()
    await bind(noIDB)
    assert.equal(await noIDB.evaluate(async () => {
      Object.defineProperty(window, 'indexedDB', { value: undefined })
      try { await testStore.loadSave(); return false } catch { return true }
    }), true)
    console.log('PASS Chrome', browser.version(), 'offline file: empty slot, reload, atomic two-tab CAS, backup recovery, write after recovery, unavailable storage')
  } finally {
    await browser.close()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
