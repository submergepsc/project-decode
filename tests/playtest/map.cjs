// Test the actual single-file playtest in an isolated desktop Chrome context.
const assert = require('node:assert/strict')
const { existsSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { solve: solveKernel } = require('../r03/kernel.cjs')
const { solve: solveZero } = require('../r04/recovery.cjs')
const p01 = require('../../fixtures/P01.json')

const chrome = process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
const file = (name, directory='offline')=>pathToFileURL(resolve(__dirname,'../../apps/web',directory,name+'.html')).href
const opts = { offline:true, viewport:{width:1280,height:720}, locale:'zh-CN', serviceWorkers:'block' }
const ids = Array.from({length:40},(_,i)=>'P'+String(i+1).padStart(2,'0'))
const pick=(key,value)=>'[data-'+key+'="'+value+'"]'
const maps = {
  r01:{stage:'.world-stage',first:'P01',late:'P15',walk:'P02',count:15},
  r02:{stage:'.metro-world__stage',first:'P16',late:'P25',walk:'P20',count:10},
  r03:{stage:'.lab-world__stage',first:'P26',late:'P35',walk:'P30',count:10},
  r04:{stage:'.zero-world__stage',first:'P36',walk:'P37',count:5},
}
const chapter=id=>+id.slice(1)<=15?'r01':+id.slice(1)<=25?'r02':+id.slice(1)<=35?'r03':'r04'
const intro='dialog[data-intro][open]'
const picker='dialog[data-playtest-picker][open]'

function monitor(page) {
  const errors=[]
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push('page: '+e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push('console: '+msg.text())})
  page.on('request',req=>{ if (/^(https?|wss?):/i.test(req.url())) errors.push('external: '+req.url()) })
  return errors
}
async function audit(page){
  await page.addInitScript(()=>{
    const calls=[]
    Object.defineProperty(window,'__trialStorageCalls',{value:calls})
    for(const [type,names] of [
      [Storage,['getItem','setItem','clear','removeItem']],
      [IDBFactory,['open','deleteDatabase']],
      [IDBObjectStore,['get','put','add','delete','clear']],
    ]) for(const name of names){
      const fn=type.prototype[name]
      type.prototype[name]=function(...args){calls.push(type.name+'.'+name); return Reflect.apply(fn,this,args)}
    }
  })
}
async function solve(page,id){
  const loc=s=>page.locator(s)
  const click=s=>loc(s).click()
  if(id==='P01'){
    const keys=loc('#editor-keys')
    const damaged=p01.matrix.flat()
    const solution=p01.solutionMatrix.flat()
    for(let i=0;i<damaged.length;i++){
      if(damaged[i]!==null)continue
      const cell=loc(pick('cell',i))
      for(let attempt=0;attempt<3 && await cell.getAttribute('data-value')!==String(solution[i]);attempt++) await cell.click()
      assert.equal(await cell.getAttribute('data-value'),String(solution[i]))
    }
    await click('[data-parity-check]')
    await click('[data-load-keys]')
    assert.equal(await keys.inputValue(),p01.expected)
    await keys.press('Enter')
  }else if(id==='P03'){
    for(const i of [6,4,1])await click('.dc-panel '+pick('light-index',i))
  }else if(id==='P16'){
    for(const part of 'SPVBHGC')await click('.dc-panel '+pick('dispatch-node',part))
    await click('[data-verify]')
  }else if(id==='P26'){
    await solveKernel(page,id)
  }else if(id==='P36'){
    await solveZero(page,id)
  }else throw Error('Missing solve sequence: '+id)
  await loc('[data-result="solved"]').waitFor({state:'visible'})
}
async function acceptance(browser){
  const context=await browser.newContext({...opts,reducedMotion:'no-preference'})
  let phase='opening'
  try {
    const page=await context.newPage()
    const errors=monitor(page)
    await audit(page)
    const loc=s=>page.locator(s)
    const click=s=>loc(s).click()
    const visible=s=>loc(s).waitFor({state:'visible'})
    const status=(id,value)=>visible(pick('map-id',id)+pick('map-status',value))
    async function map(sector,fresh=true){
      const spec=maps[sector], root='.dc-map-layout '+spec.stage
      await visible('.dc-shell'+pick('sector',sector)+pick('playtest','campaign'))
      await visible(root+' svg[viewBox]')
      await visible(root+' [data-moving]')
      await visible('[data-playtest-open]')
      assert.equal(await loc(root+' [data-map-id]').count(),spec.count)
      assert.equal(await loc(picker+', [data-device]').count(),0)
      if(fresh){
        await status(spec.first,'open')
        await visible('.dc-rail '+pick('next',spec.first))
        if(spec.late){
          await status(spec.late,'locked')
          assert.equal(await loc(pick('map-id',spec.late)).isDisabled(),true)
        }
      }
    }
    const jump=async (id,unsolved=true)=>{
      await click('[data-playtest-open]')
      await visible(picker)
      await click(picker+' '+pick('playtest-jump',id))
      await visible('.dc-shell'+pick('sector',chapter(id))+pick('playtest','jump'))
      await visible(pick('device',id)+' .dc-panel')
      await visible(pick('guide',id))
      await visible('[data-playtest-isolated]')
      assert.equal(await loc('[data-debug-menu], [data-playtest-open], [data-saving], [data-save], [data-export], [data-import], [data-archives], [data-assist]').count(),0)
      if(unsolved)assert.equal(await loc('[data-result]').count(),0,'No injected clear: '+id)
    }
    await page.goto(file('playtest')+'?debug=1&puzzle=P40')
    await map('r01')
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    assert.equal(await loc(intro).count(),0,'default opens the original R01 map, not an overlay')
    await click('[data-intro-open]')
    await visible(intro)
    assert.match(await loc(intro+' h2').innerText(),/解码者/)
    await click(intro+' [data-intro-skip]')

    phase='picker search/filter/cancel, and original R03 art/sidebar'
    await click('[data-playtest-open]')
    assert.deepEqual(await loc(picker+' [data-playtest-jump]').evaluateAll(a=>a.map(n=>n.dataset.playtestJump)),ids)
    assert.equal(await loc(picker+' [data-playtest-jump]:disabled').count(),0)
    await click(pick('playtest-sector','r03'))
    assert.equal(await loc(picker+' [data-playtest-jump]').count(),10)
    await loc('[data-playtest-search]').fill('Ｐ３５')
    assert.equal(await loc(picker+' [data-playtest-jump]').count(),1)
    await page.keyboard.press('Escape')
    await loc(picker).waitFor({state:'hidden'})
    await map('r01')
    await click(pick('chapter','r03'))
    await map('r03')
    const lab=loc('.lab-world__stage')
    assert.equal(await loc('.dc-rail h1').innerText(),'追查急停信号')
    assert.equal(await loc('.dc-rail .dc-chain button').count(),3)
    assert.match(await loc('.dc-rail '+pick('next','P26')).innerText(),/接入虚拟网络/)
    assert.match(await lab.locator('svg').textContent(),/科研禁区 \/ 只读仪表图/)
    assert.equal(await lab.locator('svg path[fill*="-fog"]').count(),2)
    assert.ok(await lab.locator('svg .lab-world__corridor polyline').count()>10)
    const left=await lab.boundingBox(), right=await loc('.dc-rail').boundingBox()
    assert.ok(left.width>720 && left.x+left.width<right.x,'wide map must stay on the left of the story panel')
    if(process.env.DECODE_PLAYTEST_SCREENSHOT) await page.screenshot({path:process.env.DECODE_PLAYTEST_SCREENSHOT})

    phase='all 40 fresh jumps, each returning to original chapter'
    const order=['P40','P35','P25','P15','P01',...ids.filter(id=>!['P40','P35','P25','P15','P01'].includes(id))]
    for(const id of order){
      phase='fresh jump '+id
      await jump(id)
      await click('[data-home]')
      await map(chapter(id))
    }
    console.log('PASS first screen R01, original R03 layout/art/fog/story, and all 40 real puzzle jumps returning to their maps')

    for(const id of ['P03','P16','P26','P36']){
      phase='manual direct solve '+id
      await jump(id)
      if(id!=='P03'){
        await click('[data-verify]')
        await visible('[data-error]')
      }
      await solve(page,id)
      await click('[data-playtest-return]')
      await map(chapter(id))
      assert.equal(await loc('[data-map-status="solved"],[data-map-status="assisted"]').count(),0,'direct clear cannot alter normal mainline')
    }
    console.log('PASS direct P03/P16/P26/P36 manual clears and return, wrong drafts rejected, no story gates changed')

    for(const [sector,{stage,first,walk}] of Object.entries(maps)){
      phase='normal campaign movement '+sector
      if((await loc('.dc-shell').getAttribute('data-sector'))!==sector)await click(pick('chapter',sector))
      await map(sector)
      await click(pick('map-id',first))
      await visible(pick('device',first))
      assert.equal(await loc('[data-result]').count(),0,'direct clear must not carry back to normal campaign')
      await solve(page,first)
      await click('[data-home]')
      await map(sector,false)
      await status(first,'solved')
      await status(walk,'open')
      const original=await loc(stage+' [data-moving]').getAttribute('transform')
      await click(pick('map-id',walk))
      await page.waitForFunction(({stage,original})=>{
        const avatar=document.querySelector(stage+' [data-moving="true"]')
        return avatar && avatar.getAttribute('transform')!==original
      },{stage,original})
      await visible(pick('device',walk)+' .dc-panel')
      await click('[data-home]')
      await map(sector,false)
      assert.equal(await loc(pick('map-id',walk)).getAttribute('aria-current'),'location')
    }
    console.log('PASS actual character movement in all four original maps and normal mainline unlocks from real solves')

    phase='English guide/picker, reload resets both lanes, no persistence'
    await click('[data-lang]')
    assert.match(await loc('[data-playtest-open]').innerText(),/Jump to puzzle/)
    await jump('P36',false)
    await visible('[data-result="solved"]')
    await click('[data-playtest-return]')
    await click('[data-playtest-progress]')
    await visible('dialog[open]')
    assert.equal(await loc('[data-export], [data-import]').count(),0)
    assert.match(await loc('dialog[open]').innerText(),/never reads or changes your saves/)
    assert.deepEqual(await page.evaluate(()=>window.__trialStorageCalls),[])
    await page.reload()
    await map('r04')
    await jump('P36')
    assert.deepEqual(await page.evaluate(()=>window.__trialStorageCalls),[])
    assert.deepEqual(errors,[])
    console.log('PASS bilingual picker, same-tab separate drafts, no storage access/no network, refresh resets and no browser errors')
  } catch(error) {
    throw new Error('Playtest acceptance failed at '+phase+': '+error.message, {cause:error})
  } finally { await context.close() }
}

async function legacy(browser){
  const context=await browser.newContext({...opts,reducedMotion:'reduce'})
  try {
    const page=await context.newPage()
    // The fresh normal-build guided output verifies the source switch, not just preserved legacy bytes.
    const editions=[['guided','offline'],['debug','offline'],['zero','offline']]
    if(process.env.DECODE_PLAYTEST_NORMAL_DIR)editions.push(['guided',process.env.DECODE_PLAYTEST_NORMAL_DIR])
    for(const [name,folder] of editions){
      await page.goto(file(name,folder)+'?playtest=1&puzzle=P40')
      await page.locator(name==='debug'?'[data-debug-menu]':'.dc-map-layout svg[viewBox]').first().waitFor({state:'attached'})
      assert.equal(await page.locator('[data-playtest-open], [data-playtest-picker], [data-playtest-jump]').count(),0)
    }
    console.log('PASS guided/classic/debug editions expose no map playtest control even with a URL query')
  } finally { await context.close() }
}

async function main(){
  assert.ok(existsSync(chrome),'Set CHROME_PATH to your Chrome executable')
  const browser=await chromium.launch({headless:true,executablePath:chrome,args:['--mute-audio']})
  try { await acceptance(browser); await legacy(browser) }
  finally { await browser.close() }
}
main().catch(error=>{console.error(error);process.exitCode=1})
