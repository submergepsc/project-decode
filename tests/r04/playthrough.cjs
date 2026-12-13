// Usage: node tests/r04/playthrough.cjs [file path or local URL]
// Exercises the actual controls, without injecting a save or reading game state.
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const recovery = require('./recovery.cjs')
const logic = require('./logic.cjs')
const grid = require('./grid.cjs')
const evidence = require('./evidence.cjs')
const devices={P36:recovery,P37:grid,P38:logic,P39:logic,P40:evidence}

const fallback = resolve(__dirname,'../../apps/web/offline/zero.html')
const uri = process.argv[2] || fallback
const entry = /^https?:\/\/|^file:\/\//i.test(uri) ? new URL(uri) : pathToFileURL(resolve(uri))
const offline = entry.protocol === 'file:'
if (!offline) assert.ok(['localhost','127.0.0.1','[::1]'].includes(entry.hostname))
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
    page.setDefaultTimeout(16000)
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
    const home=async()=>{await click('[data-home]');await see(node('P36'))}
    const switchChapter=async sector=>{await saved();await click(pick('chapter',sector));await see(node({r01:'P01',r02:'P16',r03:'P26',r04:'P36'}[sector]))}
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
      phase='manual '+id
      await panel(id)
      await snapshot(id)
      await emptyReject()
      if (id==='P36') {
        await recovery.draft(page)
        await click('[data-lang]')
        await see('html[lang=en]')
        await recovery.assertDraft(page)
        await saved()
        await page.reload()
        await open(id)
        await recovery.assertDraft(page)
        await click('[data-lang]')
        await click('[data-reset]')
      }
      await devices[id].solve(page,id)
      await see('[data-result=solved]')
      await saved()
      console.log('PASS',phase)
    }
    async function ending(trace) {
      phase='ending '+trace
      await click('[data-ending]')
      const selector=pick('zero-trace',trace)
      await see(selector)
      const narrative=await el(selector).innerText()
      assert.match(narrative,/ZERO-OK/)
      assert.match(narrative,/19:42:08/)
      assert.match(narrative,/19:42:22/)
      assert.match(narrative,/G4/)
      assert.match(narrative,/G5/)
      assert.equal(await el('[data-continue]').count(),0)
      await snapshot('ending-'+trace)
      await click('[data-lang]')
      await see('html[lang=en]')
      await snapshot('ending-en-'+trace)
      await click('[data-lang]')
      await see('html[lang^=zh]')
      await home()
      console.log('PASS',phase)
    }
    await page.goto(entry.href)
    if(offline) assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await status('P36','open')
    assert.equal(await el('[data-map-id]').count(),5)
    assert.equal(await el('[data-map-status=open]').count(),5)
    assert.equal(await el('[data-ending]').count(),0)
    await snapshot('map')
    await click('.zero-world-log summary')
    await see('.zero-world-log__body')
    await click('.zero-world-log summary')
    await click('[data-lang]')
    await see('html[lang=en]')
    await snapshot('map-en')
    await click('[data-lang]')
    await click('[data-next=P36]')
    await manual('P36')
    await ending('baseline')
    for(const id of ['P40','P38','P39','P37']) {
      await status(id,'open')
      await open(id)
      await manual(id)
      await home()
      await status(id,'solved')
      if(id==='P40'||id==='P39') await ending('corroborated')
    }
    phase='all archives'
    await click('[data-archives]')
    assert.equal(await el('dialog section').count(),5)
    await page.keyboard.press('Escape')
    await snapshot('map-full')
    await click('[data-lang]')
    await see('html[lang=en]')
    await snapshot('map-full-en')
    await click('[data-lang]')
    await see('html[lang^=zh]')
    await ending('complete')
    await saved()
    await page.reload()
    await status('P36','solved')
    assert.equal(await el('[data-map-status=solved]').count(),5)
    await click('[data-ending]')
    await see('[data-zero-trace=complete]')
    await click('[data-restart]')
    await click('[data-confirm]')
    await status('P36','open')
    assert.equal(await el('[data-map-status=open]').count(),5)
    await saved()
    // Replay the whole story using the genuine six hints for earlier chapters.
    // The companion 01/02/03 scripts solve those 35 stations unassisted.
    await switchChapter('r01')
    for(const [chapter,ids,after] of [
      ['r01',['P01','P04','P08','P12','P15'],'r02'],
      ['r02',['P16','P20','P25'],'r03'],
      ['r03',['P26','P30','P35'],'r04'],
    ]) {
      phase='mainline '+chapter
      await see(pick('sector',chapter)+'.dc-shell')
      for (const id of ids) {
        await click(pick('next',id))
        await panel(id)
        for(let i=0;i<6;i++) await click('[data-hint]')
        await click('[data-assist]')
        await see('[data-result=assisted]')
      }
      await click('[data-ending]')
      await saved()
      await click(pick('continue',after))
      await see(pick('sector',after)+'.dc-shell')
    }
    phase='P36 after full story'
    await status('P36','open')
    await click('[data-next=P36]')
    await recovery.solve(page,'P36')
    await click('[data-ending]')
    await see('[data-zero-trace=baseline]')
    await switchChapter('r01')
    await status('P15','assisted')
    await switchChapter('r02')
    await status('P25','assisted')
    await switchChapter('r03')
    await status('P35','assisted')
    await switchChapter('r04')
    await status('P36','solved')
    assert.deepEqual(errors,[])
    console.log('PASS',browser.version(),'R04 5 manual, traces 0/1/3/4, archives, reload, restart; all 12 story checkpoints across 4 regions in one session; no requests outside entry or page errors')
  } catch(e) {
    throw new Error('R04 failed during '+phase+': '+e.message,{cause:e})
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
