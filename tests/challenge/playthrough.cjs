// node tests/challenge/playthrough.cjs [http://127.0.0.1:5173/]
// Uses a disposable Chrome context. No user profile, fixed game or challenge save is opened.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const width=Number(process.env.DECODE_WIDTH??1280),height=Math.round(width*9/16)
const homepage=process.argv[2], offline=!homepage
const file=pathToFileURL(resolve(__dirname,'../../apps/web/offline/challenge.html')).href
const boot=homepage||file
const allowed=new URL(boot).host
async function run(){
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH??process.env.ProgramFiles+'\\Google\\Chrome\\Application\\chrome.exe',
    headless:true,
  })
  try{
    console.log(browser.version(),width+'x'+height,offline?'offline file':boot)
    const ctx=await browser.newContext({viewport:{width,height},offline,serviceWorkers:'block',reducedMotion:'reduce'})
    const errors=[]
    await ctx.route(/^https?:\/\//,route=>{
      const url=route.request().url()
      if(!offline&&new URL(url).host===allowed)return route.continue()
      errors.push('request '+url);return route.abort()
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(14000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',ws=>{if(offline||new URL(ws.url()).host!==allowed)errors.push('ws '+ws.url())})
    const el=s=>page.locator(s)
    const click=s=>el(s).click()
    const wait=s=>el(s).waitFor({state:'visible'})
    const ready=async(id,seed,result='playing')=>{
      await wait('main[data-game='+id+'][data-result='+result+'] [data-current="'+seed+'"]')
      await wait('[data-save=saved]')
    }
    const current=()=>el('[data-current]').getAttribute('data-current')
    const panel=async()=> (await el('[data-panel]').innerHTML()).replace(/data-cross="(true|false)"/g,'')
    const score=async()=>[await el('[data-solved]').innerText(),await el('[data-assisted]').innerText()]
    const shot=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width,name+' overflow')
      if(process.env.DECODE_SHOTS)await page.screenshot({path:resolve(process.env.DECODE_SHOTS,name+'-'+width+'.png'),animations:'disabled'})
    }
    const enter=async seed=>{await el('[data-seed]').fill(String(seed));await click('[data-load]')}
    const seen={}
    await page.goto(boot)
    if(homepage){
      await wait('[data-state=online]')
      await shot('landing')
      await click('.challenge-link')
    }
    await wait('main[data-game=lights]')
    await page.evaluate(()=>localStorage.setItem('decode.sentinel','fixed-progress'))
    const first=await current()
    for(const previous of ['0','-1','01','1.5','4294967296','abc','']){
      await enter(previous)
      await wait('[data-error]')
      assert.equal(await current(),first)
    }
    for(const id of ['lights','order','paths']){
      const play=require('./'+id+'.cjs')
      await click('[data-mode='+id+']')
      await wait('main[data-game='+id+']')
      const seed=305441741
      await enter(seed)
      await ready(id,seed)
      await click('[data-restart]')
      const start=await panel()
      await shot(id)
      await click('[data-verify]')
      await wait('[data-message=wrong]')
      await play.solve(page,seed)
      const completed=await panel()
      assert.notEqual(completed,start)
      await click('[data-undo]')
      const partial=await panel()
      assert.notEqual(partial,completed)
      await page.reload()
      await ready(id,seed)
      assert.equal(await panel(),partial,'draft survives reload')
      await click('[data-redo]')
      assert.equal(await panel(),completed,'redo survives reload')
      await click('[data-verify]')
      await ready(id,seed,'solved')
      assert.deepEqual(await score(),['1','0'])
      await click('[data-restart]')
      await ready(id,seed)
      assert.equal(await panel(),start)
      await click('[data-lang]')
      await wait('html[lang=en]')
      await shot(id+'-en')
      for(let h=1;h<=6;h++) {
        await click('[data-hint]')
        await wait('[data-clue="'+h+'"]')
        assert.ok((await el('[data-clue]').innerText()).length>3)
      }
      await click('[data-level="1"]')
      await wait('[data-clue="1"]')
      await click('[data-level="6"]')
      await wait('[data-clue="6"]')
      await page.reload()
      await ready(id,seed)
      await wait('html[lang=en]')
      await wait('[data-clue="6"]')
      await click('[data-assist]')
      await ready(id,seed,'assisted')
      assert.deepEqual(await score(),['1','0'],'assistance cannot downgrade previous manual solve')
      await click('[data-lang]')
      await click('[data-next]')
      await wait('main[data-result=playing] [data-current]:not([data-current="'+seed+'"])')
      assert.notEqual(await panel(),start)
      await enter(seed)
      await ready(id,seed)
      assert.equal(await panel(),start,'same seed reproduces board')
      await click('[data-new]')
      await wait('main[data-result=playing] [data-current]:not([data-current="'+seed+'"])')
      assert.notEqual(await panel(),start)
      if(offline){
        const other=id==='order'?1:4294967295
        await enter(other)
        await ready(id,other)
        assert.notEqual(await panel(),start)
        for(let h=1;h<=6;h++)await click('[data-hint]')
        await play.solve(page,other)
        await click('[data-verify]')
        await ready(id,other,'assisted')
        assert.deepEqual(await score(),['1','1'],'H6 counts even with manual input')
        await click('[data-restart]')
        await play.solve(page,other)
        await click('[data-verify]')
        await ready(id,other,'solved')
        assert.deepEqual(await score(),['2','0'],'manual upgrade')
      }
      seen[id]={seed:await current(),panel:await panel()}
      console.log('PASS',id,'board, invalid seed, undo/redo, reload, solve, H1-H6, shuffle, replay, best')
    }
    for(const [id,remembered] of Object.entries(seen)){
      await click('[data-mode='+id+']')
      await ready(id,remembered.seed,offline?'solved':'playing')
      assert.equal(await panel(),remembered.panel)
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('decode.sentinel')),'fixed-progress')
    if(offline){
      const keys=await page.evaluate(()=>Object.keys(localStorage))
      assert.deepEqual(keys.sort(),['decode.sentinel','decode.challenge.ui.v1',...Object.keys(seen).map(id=>'decode.challenge.progress.v1.'+id)].sort())
      assert.deepEqual(await page.evaluate(async()=>(await indexedDB.databases()).map(db=>db.name)),[])
    }
    assert.deepEqual(errors,[])
    console.log('PASS independent progress, no external requests or page exceptions')
  }finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
