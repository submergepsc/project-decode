// Usage: node tests/r02/playthrough.cjs [file path or local URL]
// Exercises the actual controls, without injecting a save or reading game state.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const foundry = require('./foundry.cjs')
const grid = require('./grid.cjs')

const fallback = resolve(__dirname,'../../apps/web/offline/metro.html')
const uri = process.argv[2] || fallback
const entry = /^https?:\/\/|^file:\/\//i.test(uri) ? new URL(uri) : pathToFileURL(resolve(uri))
const offline = entry.protocol === 'file:'
if (!offline) assert.ok(['localhost','127.0.0.1','[::1]'].includes(entry.hostname))
const path = ['P16','P20','P25']
const branches = ['P17','P18','P19','P21','P22','P23','P24']
const pick = (name,value) => '[data-'+name+'="'+value+'"]'

async function run() {
  const browser = await chromium.launch({
    headless:true, executablePath:process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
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
    const home=async()=>{await click('[data-home]');await see(node('P16'))}
    const switchChapter=async sector=>{await saved();await click(pick('chapter',sector));await see(node(sector==='r01'?'P01':'P16'))}
    const snapshot=async name=>{
      const width=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(width<=1280,name+' horizontal overflow: '+width)
      if(process.env.DECODE_SHOTS) await page.screenshot({
        path:resolve(process.env.DECODE_SHOTS,name+'.png'),animations:'disabled',
      })
    }
    const entries=async (key,items)=>{for (const id of items) await click(pick(key,id))}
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
      if (['P17','P22','P23'].includes(id)) await foundry.solve(page,id)
      else if (['P18','P21','P24'].includes(id)) await grid.solve(page,id)
      else {
        if(id==='P16') {
          await entries('dispatch-node','SP')
          await click('[data-lang]')
          await see('html[lang=en]')
          assert.equal(await el('[data-dispatch-slot="1"] strong').innerText(),'S')
          await click('[data-lang]')
          await entries('dispatch-node','VBHGC')
        } else if(id==='P20') {
          for (const [i,segment] of [...'dbfagce'].entries()) {
            await click(pick('display-wire',i+1))
            await click(pick('display-segment',segment))
            if(i===2) {
              await saved()
              await page.reload()
              await open('P20')
              assert.match(await el('[data-display-wire="3"]').innerText(),/f/)
            }
          }
          await see('[data-display-digit=L][data-on=abcdg]')
          await see('[data-display-digit=R][data-on=acdfg]')
        } else if (id==='P19') await entries('deadlock-job','ADBCE')
        else if (id==='P25') {
          for (const [job,lane] of ['SR','BR','HL','CR','TR']) {
            await click(pick('control-job',job)+pick('control-lane',lane))
          }
        } else throw new Error(id)
        await click('[data-verify]')
      }
      await see('[data-result=solved]')
      await saved()
      console.log('PASS',phase)
    }
    async function ending(trace){
      phase = 'ending '+trace
      await click('[data-ending]')
      await see(pick('metro-trace',trace))
      await snapshot('ending-'+trace)
      await home()
      console.log('PASS',phase)
    }
    await page.goto(entry.href)
    if(offline) assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await status('P16','open')
    assert.equal(await el('[data-map-id]').count(),10)
    assert.equal(await el('[data-map-status=locked]').count(),9)
    await snapshot('map')
    await click('[data-lang]')
    await see('html[lang=en]')
    await snapshot('map-en')
    await click('[data-lang]')
    for (const id of path) {
      if(id==='P16') await click(pick('next',id))
      else await click('.dc-result '+pick('next',id))
      await manual(id)
      if(id==='P16') {
        await home()
        for (const side of branches.slice(0,3)) await status(side,'open')
        await status('P20','open')
        await status('P21','locked')
        await status('P25','locked')
        await open('P16')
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
      if(id==='P17') await ending('corroborated')
    }
    phase = 'full archive'
    await click('[data-archives]')
    assert.equal(await el('dialog section').count(),10)
    await page.keyboard.press('Escape')
    await snapshot('map-full')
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
    assert.equal(await el('[data-map-status=solved]').count(),10)
    await click('[data-ending]')
    await click('[data-restart]')
    await click('[data-confirm]')
    await status('P16','open')
    await status('P20','locked')
    assert.equal(await el('[data-map-status=solved]').count(),0)
    await switchChapter('r01')
    await status('P15','assisted')
    assert.deepEqual(errors,[])
    console.log('PASS',browser.version(),'R02: 10 manual clears, 3 ending traces, travel, language, draft reload, R01 continuation, replay; no external requests/page errors')
  } catch(e) {
    throw new Error('R02 failed during '+phase+': '+e.message,{cause:e})
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
