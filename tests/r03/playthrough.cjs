// Usage: node tests/r03/playthrough.cjs [file path or local URL]
// Exercises the actual controls, without injecting a save or reading game state.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const kernel = require('./kernel.cjs')
const records = require('./records.cjs')
const spectra = require('./spectra.cjs')
const syntax = require('./syntax.cjs')

const fallback = resolve(__dirname,'../../apps/web/offline/lab.html')
const uri = process.argv[2] || fallback
const entry = /^https?:\/\/|^file:\/\//i.test(uri) ? new URL(uri) : pathToFileURL(resolve(uri))
const offline = entry.protocol === 'file:'
if (!offline) assert.ok(['localhost','127.0.0.1','[::1]'].includes(entry.hostname))
const path = ['P26','P30','P35']
const branches = ['P27','P28','P29','P31','P32','P33','P34']
const pick = (name,value) => '[data-'+name+'="'+value+'"]'

async function run() {
  const browser = await chromium.launch({
    headless:true, args:['--mute-audio'], executablePath:process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
  })
  let phase = 'boot'
  try {
    const context = await browser.newContext({
      viewport: {width:1280,height:720}, offline, serviceWorkers:'block', locale:'zh-CN', reducedMotion:'no-preference',
    })
    const errors = []
    await context.route(/^https?:\/\//, route=>{
      const target = new URL(route.request().url())
      if (!offline && target.origin === entry.origin) return route.continue()
      errors.push(target.href)
      return route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(8500)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{ if(e.type()==='error') errors.push(e.text()) })
    page.on('websocket',s=>{ if(offline || new URL(s.url()).host!==entry.host) errors.push(s.url()) })
    const el=s=>page.locator(s)
    const see=s=>el(s).waitFor({state:'visible'})
    const click=s=>el(s).click()
    const saved=()=>see('[data-save=saved]')
    const node=id=>pick('map-id',id)
    const status=(id,state)=>see(node(id)+pick('map-status',state))
    const panel=id=>see(pick('device',id))
    const open=async id=>{await click(node(id));await panel(id)}
    const home=async()=>{await click('[data-home]');await see(node('P26'))}
    const switchChapter=async sector=>{await saved();await click(pick('chapter',sector));await see(node({r01:'P01',r02:'P16',r03:'P26'}[sector]))}
    const snapshot=async name=>{
      const width=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(width<=1280,name+' horizontal overflow: '+width)
      if(process.env.DECODE_SHOTS) await page.screenshot({
        path:resolve(process.env.DECODE_SHOTS,name+'.png'),animations:'disabled',
      })
    }
    async function emptyReject() {
      await click('[data-verify]')
      await see('[data-error]')
      assert.equal(await el('[data-result]').count(),0)
    }
    async function manual(id) {
      phase = 'manual '+id
      await panel(id)
      await snapshot(id)
      await emptyReject()
      if(id==='P26') {
        await click('[data-kernel-packet=B]')
        await click('[data-kernel-port=V]')
        await click('[data-lang]')
        await see('html[lang=en]')
        assert.equal(await el('[data-kernel-packet=B]').getAttribute('data-port'),'V')
        await click('[data-lang]')
        await click('[data-reset]')
      }
      if(id==='P30') {
        await click('[data-kernel-stage=lex]')
        await click('[data-kernel-card=L]')
        await saved()
        await page.reload()
        await open('P30')
        await see('[data-kernel-stage=lex][data-card=L]')
        await click('[data-reset]')
      }
      if(id==='P27') {
        await click('[data-spectra-capture=K4]')
        assert.ok(await el('[data-spectra-play]').isDisabled())
        await click('[data-audio]')
        await see('[data-audio][aria-pressed=true]')
        await click('[data-spectra-play]')
        await click('[data-audio]')
        await see('[data-audio][aria-pressed=false]')
        assert.ok(await el('[data-spectra-play]').isDisabled())
        await click('[data-reset]')
      }
      const group=['P26','P30'].includes(id) ? kernel : ['P31','P35'].includes(id) ? records
        : ['P27','P32','P33'].includes(id) ? spectra : syntax
      await group.solve(page,id)
      await see('[data-result=solved]')
      await saved()
      console.log('PASS',phase)
    }
    async function ending(trace){
      phase = 'ending '+trace
      await click('[data-ending]')
      await see(pick('lab-trace',trace))
      const metrics=await el('.lab-finale__metrics').boundingBox()
      assert.equal(await el('.lab-finale__timestamp').count(),2)
      for (const clock of await el('.lab-finale__timestamp').all()) {
        const rect = await clock.boundingBox()
        assert.ok(rect.y+rect.height < metrics.y, 'clock obscured by completion statistics')
      }
      await snapshot('ending-'+trace)
      await home()
      console.log('PASS',phase)
    }
    await page.goto(entry.href)
    if(offline) assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await status('P26','open')
    assert.equal(await el('[data-map-id]').count(),10)
    assert.equal(await el('[data-map-status=locked]').count(),9)
    await snapshot('map')
    await click('.lab-world-log summary')
    await see('.lab-world-log__body')
    await click('.lab-world-log summary')
    await click('[data-lang]')
    await see('html[lang=en]')
    await snapshot('map-en')
    await click('[data-lang]')
    for (const id of path) {
      if(id==='P26') await click(pick('next',id))
      else await click('.dc-result '+pick('next',id))
      await manual(id)
      if(id==='P26') {
        await home()
        for (const side of branches.slice(0,3)) await status(side,'open')
        await status('P30','open')
        await status('P31','locked')
        await status('P35','locked')
        await open('P26')
      }
    }
    await ending('baseline')
    assert.equal(await el('[data-map-status=solved]').count(),3)
    for (const id of branches) {
      await status(id,'open')
      await open(id)
      await manual(id)
      await home()
      await status(id,'solved')
      if(id==='P27') await ending('corroborated')
    }
    phase = 'full archive'
    await click('[data-archives]')
    assert.equal(await el('dialog section').count(),10)
    await page.keyboard.press('Escape')
    await snapshot('map-full')
    await click('[data-lang]')
    await see('html[lang=en]')
    await snapshot('map-full-en')
    await click('[data-lang]')
    await see('html[lang^=zh]')
    await ending('complete')
    phase = 'chapter continuity'
    await switchChapter('r01')
    for (const id of ['P01','P04','P08','P12','P15']) {
      await click(pick('next',id))
      await panel(id)
      for (let count=0;count<6;count++)await click('[data-hint]')
      await click('[data-assist]')
      await see('[data-result=assisted]')
    }
    await click('[data-ending]')
    await see('.world-finale')
    await switchChapter('r02')
    for(const id of ['P16','P20','P25']){
      await click(pick('next',id))
      await panel(id)
      for(let i=0;i<6;i++) await click('[data-hint]')
      await click('[data-assist]')
      await see('[data-result=assisted]')
    }
    await click('[data-ending]')
    await see('[data-metro-trace=baseline]')
    await switchChapter('r03')
    assert.equal(await el('[data-map-status=solved]').count(),10)
    await click('[data-ending]')
    await click('[data-restart]')
    await click('[data-confirm]')
    await status('P26','open')
    await status('P30','locked')
    assert.equal(await el('[data-map-status=solved]').count(),0)
    await switchChapter('r01')
    await status('P15','assisted')
    await switchChapter('r02')
    await status('P25','assisted')
    assert.deepEqual(errors,[])
    console.log('PASS',browser.version(),'R03: 10 manual clears, 3 ending traces, travel, language, draft reload, R01 + R02 continuation, replay; no external requests/page errors')
  } catch(e) {
    throw new Error('R03 failed during '+phase+': '+e.message,{cause:e})
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
