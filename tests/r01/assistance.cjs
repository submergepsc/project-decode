const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function run() {
  const root = resolve(__dirname, '../..')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe', headless:true,
  })
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1280,height:720}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
    page.setDefaultTimeout(5000)
    const el=s=>page.locator(s)
    const click=s=>el(s).click()
    const open=id=>click('[data-map-id='+id+']')
    const noOverflow=async id=>{
      const actual=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(actual<=1280,id+' overflow: '+actual)
    }
    await page.goto(pathToFileURL(resolve(root,'apps/web/offline/play.html')).href)
    await click('[data-lang]')
    await open('P02')
    const target=JSON.parse(readFileSync(resolve(root,'fixtures/P02.json'),'utf8')).matrix.join('')
    await click('[data-fill]')
    for(let i=0;i<32;i++){
      const cell=el('[data-cell="'+i+'"]')
      for(let step=0;step<3 && (await cell.getAttribute('data-value'))!==target[i];step++)await cell.click()
      assert.equal(await cell.getAttribute('data-value'),target[i])
    }
    await click('[data-verify]')
    await el('[data-result=solved]').waitFor()
    await page.getByRole('button',{name:'Route',exact:true}).click()
    assert.match(await el('.in-box').innerText(),/B2 → C2 → C1 → A1 → A3 → B3/)
    await click('[data-home]')
    let refills=0
    for(let i=1;i<=15;i++){
      const id='P'+String(i).padStart(2,'0')
      await open(id)
      if(id==='P02')await click('[data-reset]')
      if(id==='P03')await click('[data-light-index="0"]')
      await noOverflow(id)
      for(let n=1;n<=6;n++){
        if(await el('[data-refill]').isVisible()){await click('[data-refill]');refills++}
        await click('[data-hint]')
      }
      assert.equal(await el('.dc-hints p').count(),6)
      await click('[data-assist]')
      await el('[data-result=assisted]').waitFor()
      await noOverflow(id+' assisted')
      await click('[data-home]')
      await el('[data-map-id='+id+'][data-map-status='+(i===2?'solved':'assisted')+']').waitFor()
    }
    assert.ok(refills>=2)
    await click('[data-ending]')
    await el('[data-restart]').waitFor()
    await noOverflow('ending')
    assert.deepEqual(errors,[])
    console.log('PASS matrix solution, all 15 assisted completions, preserved independent P02, refills='+refills+', no horizontal overflow or network on 1280x720 EN')
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
