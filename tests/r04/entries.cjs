// Start pnpm dev and pnpm preview before running this entry smoke test.
const { chromium }=require('playwright')
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const recovery = require('./recovery.cjs')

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
    page.setDefaultTimeout(16000)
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
    await click('.zero-link')
    await wait('[data-map-id=P36]')
    assert.equal(await el('[data-map-status=open]').count(),5)
    await shot('zero')
    await click('[data-next=P36]')
    await wait('[data-device=P36]')
    await shot('restore')
    await recovery.solve(page,'P36')
    await wait('[data-save=saved]')
    await click('[data-ending]')
    await wait('[data-zero-trace=baseline]')
    await shot('finale')
    await click('[data-lang]')
    await wait('html[lang=en]')
    await shot('finale-en')
    await click('[data-home]')
    await wait('[data-save=saved]')
    await page.reload()
    await wait('[data-map-id=P36][data-map-status=solved]')
    await wait('html[lang=en]')
    for(const [chapter,id] of [['r01','P01'],['r02','P16'],['r03','P26'],['r04','P36']]){
      await click('[data-chapter='+chapter+']')
      await wait('[data-map-id='+id+']')
      assert.equal(await el('[data-chapter]').count(),3)
      await shot(chapter+'-en')
    }
    await wait('[data-map-id=P36][data-map-status=solved]')
    assert.deepEqual(errors,[])
    console.log('PASS',url,width+'x'+height,'R04 landing link, no challenges required, P36, ending, language, reload and all four maps')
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
