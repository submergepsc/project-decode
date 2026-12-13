// Usage: node tests/guided/saves.cjs [path to offline guided.html]
// Only disposable browser contexts and test-generated classic backups are used.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { chapters } = require('../evidence/chapters.cjs')

const input = process.argv[2] ?? resolve(__dirname, '../../apps/web/offline/guided.html')
const entry = /^file:\/\//i.test(input) ? new URL(input) : pathToFileURL(resolve(input))
assert.equal(entry.protocol, 'file:', 'Test the delivered offline file')
const puzzle = { r01:'P03', r02:'P16', r03:'P26', r04:'P36' }
const sectors = Object.keys(puzzle)
const oldDb = sectors.map(sector => 'project-decode-' + sector)
const newDb = sectors.map(sector => 'project-decode-guided-' + sector)
const oldLocal = [
  'decode.challenge.ui.v1',
  ...['lights','order','paths'].map(id => 'decode.challenge.progress.v1.' + id),
  'decode.workbench.ui.v1',
  ...['free','t1','t2','t3'].map(id => 'decode.workbench.session.v1.' + id),
  'decode.evidence.ui.v1',
  ...['demo','case'].map(id => 'decode.evidence.session.v1.' + id),
]

async function instrument(context) {
  await context.addInitScript(({ classic }) => {
    const state = { quiet:false, touched:[] }
    window.__guidedSaveAudit = state
    function wrap(host, name, important) {
      const original = host[name]
      host[name] = function(...args) {
        if (!state.quiet && important(...args)) state.touched.push(name + ':' + (args[0] ?? '*'))
        return Reflect.apply(original,this,args)
      }
    }
    for (const op of ['open','deleteDatabase']) wrap(IDBFactory.prototype,op,key => classic.includes(String(key)))
    const legacy = key => /^decode\.(challenge|workbench|evidence)\./.test(String(key))
    for (const op of ['getItem','setItem','removeItem']) wrap(Storage.prototype,op,legacy)
    wrap(Storage.prototype,'clear',()=>true)
  },{classic:oldDb})
}

async function snapshots(page) {
  return page.evaluate(async ({classic,guided}) => {
    const state = window.__guidedSaveAudit
    state.quiet = true
    const open = name => new Promise((resolve,reject) => {
      const request = indexedDB.open(name)
      request.onupgradeneeded = () => {
        request.transaction.abort()
        reject(new Error('Snapshot attempted to create ' + name))
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const names = (await indexedDB.databases()).map(db=>db.name).sort()
      const slots = {}
      for (const name of [...classic,...guided]) {
        if (!names.includes(name)) continue
        const db = await open(name)
        try {
          slots[name] = await new Promise((resolve,reject) => {
            const tx = db.transaction('saves','readonly')
            const request = tx.objectStore('saves').get('single')
            tx.oncomplete = () => resolve(request.result ?? null)
            tx.onabort = tx.onerror = () => reject(tx.error ?? request.error)
          })
        } finally { db.close() }
      }
      const prefs = {}
      for (let i=0; i<localStorage.length; i++) {
        const key = localStorage.key(i)
        if (/^decode\.(challenge|workbench|evidence)\./.test(key)) prefs[key] = localStorage.getItem(key)
      }
      return { names,slots,prefs,touched:[...state.touched] }
    } finally { state.quiet = false }
  },{classic:oldDb,guided:newDb})
}

async function placeClassicCanaries(page,seed,prefs) {
  await page.evaluate(async ({seed,prefs}) => {
    const state = window.__guidedSaveAudit
    state.quiet = true
    try {
      for (const [key,value] of Object.entries(prefs)) localStorage.setItem(key,value)
      for (const [key,value] of Object.entries(seed)) {
        const db = await new Promise((resolve,reject) => {
          const request = indexedDB.open(key,1)
          request.onupgradeneeded = () => request.result.createObjectStore('saves')
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        try {
          await new Promise((resolve,reject) => {
            const tx = db.transaction('saves','readwrite')
            tx.objectStore('saves').put(value,'single')
            tx.oncomplete = resolve
            tx.onabort = tx.onerror = () => reject(tx.error)
          })
        } finally { db.close() }
      }
    } finally { state.quiet = false }
  },{seed,prefs})
}

async function testSaves(browser,backups) {
  const { encodeSave } = await import('../../apps/web/src/campaign/storage/index.ts')
  const seed = Object.fromEntries(sectors.map((sector,i) => {
    const latest = backups[sector].toString('utf8')
    const {payload} = JSON.parse(latest)
    const previous = encodeSave({ ...payload, lang:payload.lang === 'en' ? 'zh' : 'en' },sector)
    assert.notEqual(previous,latest)
    return [oldDb[i],{revision:101+i,latest,previous}]
  }))
  const sentinel = Object.fromEntries(oldLocal.map((key,i) => [key,JSON.stringify({fixture:'classic-canary',i})]))
  const context = await browser.newContext({
    offline:true, serviceWorkers:'block', locale:'zh-CN', viewport:{width:1280,height:720}, reducedMotion:'reduce',
  })
  let phase = 'cold open'
  try {
    await instrument(context)
    const page = await context.newPage()
    page.setDefaultTimeout(12_000)
    const errors = []
    page.on('pageerror', e => errors.push('page: ' + e.message))
    page.on('console', msg => { if(msg.type()==='error') errors.push('console: ' + msg.text()) })
    page.on('request', req => { if(/^https?:/i.test(req.url())) errors.push('network: ' + req.url()) })
    page.on('websocket', ws => errors.push('websocket: ' + ws.url()))
    const loc = selector => page.locator(selector)
    const see = selector => loc(selector).waitFor({state:'visible'})
    const hide = selector => loc(selector).waitFor({state:'hidden'})
    const click = selector => loc(selector).click()
    const saved = () => see('[data-save="saved"]')
    const marker = (sector,state) => '.dc-map-layout [data-map-id="' + puzzle[sector] + '"][data-map-status="' + state + '"]'
    const chapter = sector => see('.dc-shell[data-guided="true"][data-sector="' + sector + '"]')
    let current = 'r01'
    async function switchTo(sector) {
      if(current!==sector) {
        await saved()
        await click('[data-chapter="' + sector + '"]:visible')
        current=sector
      }
      await chapter(sector)
      await saved()
    }
    async function changeLanguage() {
      const before = await loc('html').getAttribute('lang')
      await click('[data-lang]')
      await see('html[lang="' + (before === 'en' ? 'zh-CN' : 'en') + '"] .dc-shell')
      await saved()
    }
    async function checkLegacy(label) {
      const now = await snapshots(page)
      assert.deepEqual(now.touched,[],label + ': guided referenced classic storage')
      assert.deepEqual(Object.fromEntries(oldDb.map(name=>[name,now.slots[name]])),seed,
        label + ': an original IndexedDB slot changed')
      assert.deepEqual(now.prefs,sentinel,label + ': another game mode’s preferences or progress changed')
      return now
    }
    async function upload(data) {
      await saved()
      await click('[data-save="saved"]')
      await see('[data-save-notice]')
      await loc('[data-import]').setInputFiles({name:'classic-fixture.json',mimeType:'application/json',buffer:data})
    }
    async function reject(sector,data) {
      const before = (await snapshots(page)).slots['project-decode-guided-' + sector]
      await upload(data)
      await see('.dc-banner')
      assert.match(await loc('.dc-banner').innerText(),/损坏|不兼容|damaged|incompatible/i)
      assert.equal(await loc('[data-confirm]:visible').count(),0)
      await see(marker(sector,'open'))
      assert.deepEqual((await snapshots(page)).slots['project-decode-guided-' + sector],before,
        'rejected import wrote a guided save')
      await click('.dc-banner button')
    }
    async function useBackup(sector) {
      const key = 'project-decode-guided-' + sector
      const before = (await snapshots(page)).slots[key]
      await upload(backups[sector])
      await see('[data-confirm]')
      await see(marker(sector,'open'))
      assert.deepEqual((await snapshots(page)).slots[key],before,'preview wrote a guided save before confirmation')
      await click('[data-confirm]')
      await see(marker(sector,'solved'))
      await saved()
      const written = (await snapshots(page)).slots[key]
      assert.ok(written?.revision > before?.revision,'confirmed progress was not written to the guided database')
      assert.equal(JSON.parse(written.latest).payload.tracks[puzzle[sector]].best,'solved')
    }

    await page.goto(entry.href)
    await chapter('r01')
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await see('[data-intro-skip]')
    await click('[data-intro-skip]')
    await hide('[data-intro-skip]')
    for (const sector of sectors) {
      await switchTo(sector)
      await see(marker(sector,'open'))
    }
    await switchTo('r01')
    const empty = await snapshots(page)
    assert.deepEqual(empty.touched,[])
    assert.deepEqual(empty.names.filter(name=>oldDb.includes(name)),[],'fresh guided pages created a classic store')
    assert.deepEqual(empty.prefs,{},'fresh guided pages created another mode’s preferences')
    assert.ok(newDb.every(name=>empty.names.includes(name)),'guided did not open all four independent stores')
    assert.ok(newDb.every(name=>empty.slots[name]===null),'clean opening unexpectedly seeded progress')
    console.log('PASS clean offline guided opens no classic database or other-mode preferences')

    phase = 'plant classic canaries'
    await placeClassicCanaries(page,seed,sentinel)
    await checkLegacy('before reload')
    await page.reload()
    await chapter('r01')
    await hide('[data-intro-skip]')
    await checkLegacy('after reload')
    for (const sector of sectors) {
      phase = sector + ' edit and explicit import'
      await switchTo(sector)
      await see(marker(sector,'open')) // Same-origin classic records show this puzzle solved.
      await changeLanguage()
      const edited = await checkLegacy(sector + ' language change')
      assert.ok(edited.slots['project-decode-guided-' + sector]?.revision >= 1,
        sector + ': language change did not save to the independent guided store')
      if (sector === 'r01') {
        await reject(sector,backups.r02) // valid data, wrong chapter
        const broken = JSON.parse(backups.r01.toString('utf8'))
        broken.payload.lang = broken.payload.lang === 'en' ? 'zh' : 'en' // stale checksum
        await reject(sector,Buffer.from(JSON.stringify(broken),'utf8'))
      }
      await useBackup(sector)
      await checkLegacy(sector + ' confirmed import')
    }
    console.log('PASS four user-confirmed classic imports write guided progress only; wrong chapter and damaged checksum rejected')

    phase = 'reset only guided R02, then reload'
    const completed = await checkLegacy('before reset')
    await switchTo('r02')
    await see(marker('r02','solved'))
    await click('[data-save="saved"]')
    await click('[data-restart]')
    await see(marker('r02','solved')) // Reset preview must not change progress.
    await click('[data-confirm]')
    await see(marker('r02','open'))
    await saved()
    const afterReset = await checkLegacy('after guided R02 reset')
    for (const sector of sectors.filter(s=>s!=='r02')) {
      const name = 'project-decode-guided-' + sector
      assert.deepEqual(afterReset.slots[name],completed.slots[name],name + ' changed during R02 reset')
    }
    assert.ok(afterReset.slots['project-decode-guided-r02'].revision > completed.slots['project-decode-guided-r02'].revision)
    await page.reload()
    await chapter('r02')
    await hide('[data-intro-skip]')
    await see(marker('r02','open'))
    for (const sector of sectors.filter(s=>s!=='r02')) {
      await switchTo(sector)
      await see(marker(sector,'solved'))
    }
    await checkLegacy('final')
    assert.deepEqual(errors,[])
    console.log('PASS classic slots and all other-mode sentinels unchanged; guided R02 reset/reload isolated')
  } catch (error) {
    throw new Error('Guided save isolation failed during ' + phase + ': ' + error.message,{cause:error})
  } finally {
    await context.close()
  }
}

async function run() {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    headless:true, args:['--mute-audio'],
  })
  try {
    const backups = await chapters(browser)
    await testSaves(browser,backups)
    console.log('PASS Chrome',browser.version(),'guided save isolation using disposable storage only')
  } finally { await browser.close() }
}

run().catch(error=>{ console.error(error); process.exitCode=1 })
