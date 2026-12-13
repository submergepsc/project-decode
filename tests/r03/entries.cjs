// Start pnpm dev and pnpm preview before running this entry smoke test.
const { chromium }=require('playwright')
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const kernel = require('./kernel.cjs')
const records = require('./records.cjs')

async function check(browser,port,width,height) {
  const url = 'http://127.0.0.1:'+port+'/'
  const context = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
  const errors = []
  try {
    await context.route(/^https?:\/\//,route=>{
      if(route.request().url().startsWith(url))return route.continue()
      errors.push(route.request().url())
      return route.abort()
    })
    const page=await context.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>{if (new URL(s.url()).host!==new URL(url).host) errors.push(s.url())})
    const el=s=>page.locator(s)
    const wait=s=>el(s).waitFor()
    const click=s=>el(s).click()
    const shot=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width, name+' overflow')
      if(process.env.DECODE_SHOTS)await page.screenshot({path:resolve(process.env.DECODE_SHOTS,name+'-'+width+'.png'),animations:'disabled'})
    }
    await page.goto(url)
    await wait('[data-state=online]')
    await shot('landing')
    await click('.lab-link')
    await wait('[data-map-id=P26]')
    assert.equal(await el('[data-map-id]').count(),10)
    await shot('lab')
    for (const id of ['P26','P30','P35']){
      await click('[data-next='+id+']')
      await wait('[data-device='+id+']')
      await (id==='P35'?records:kernel).solve(page,id)
      await wait('[data-result=solved]')
      await wait('[data-save=saved]')
    }
    await click('[data-ending]')
    await wait('[data-lab-trace=baseline]')
    await shot('clock')
    const metrics=await el('.lab-finale__metrics').boundingBox()
    for(const clock of await el('.lab-finale__timestamp').all()){
      const rect=await clock.boundingBox()
      assert.ok(rect.y+rect.height < metrics.y, 'completion statistics obscure a clock')
    }
    await click('[data-home]')
    await click('[data-lang]')
    await wait('html[lang=en]')
    await wait('[data-save=saved]')
    await page.reload()
    await wait('[data-map-id=P35][data-map-status=solved]')
    await wait('html[lang=en]')
    await shot('unlocked-en')
    for(const [chapter,id] of [['r01','P01'],['r02','P16'],['r03','P26']]){
      await click('[data-chapter='+chapter+']')
      await wait('[data-map-id='+id+']')
      await shot(chapter+'-en')
    }
    await wait('[data-map-id=P35][data-map-status=solved]')
    assert.deepEqual(errors,[])
    console.log('PASS',url,width+'x'+height,'R03 link, three manual clears, ending, saved language, reload and all three pages')
  } finally {await context.close()}
}
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',headless:true})
  try {
    await check(browser,5173,1280,720)
    await check(browser,4173,1920,1080)
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
