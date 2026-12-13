// node tests/workbench/playthrough.cjs [http://127.0.0.1:5173/]
const assert = require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const canvas=require('./canvas.cjs')
const {solve}=require('./trials.cjs')
const width=Number(process.env.DECODE_WIDTH||1280),height=Math.round(width*9/16)
const home=process.argv[2]
const entry=home||pathToFileURL(path.resolve(__dirname,'../../apps/web/offline/workbench.html')).href
const offline=!home
if(home) assert.ok(['127.0.0.1','localhost'].includes(new URL(home).hostname))
const link=(a,b,inPort='in',outPort='out')=>({fromNode:a,fromPort:outPort,toNode:b,toPort:inPort})
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.ProgramFiles+'\\Google\\Chrome\\Application\\chrome.exe',headless:true})
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',offline,acceptDownloads:true,serviceWorkers:'block'})
  const page=await ctx.newPage()
  const errors=[]
  let phase='boot'
  const el=s=>page.locator(s)
  const click=s=>el(s).click()
  const wait=s=>el(s).waitFor({state:'visible'})
  const shot=async name=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width,name+' overflow')
    if(name!=='landing'&&name!=='error'){
      const bounds=await el('.console').boundingBox()
      assert.ok(bounds&&bounds.y+bounds.height<=height,name+' results below the fold')
    }
    if(process.env.DECODE_SHOTS)await page.screenshot({path:path.join(process.env.DECODE_SHOTS,'bench-'+name+'-'+width+'.png'),animations:'disabled'})
  }
  const runNow=async (flag='ran')=>{await click('[data-run]');await wait('[data-status='+flag+']')}
  const nodeCount=()=>el('[data-node]').count()
  const edgeCount=()=>el('[data-wb-edge]').count()
  const visibleOutput=()=>el('[data-values] code').allTextContents()
  const wire=(a,b,port='in')=>canvas.connect(page,link(a,b,port))
  async function download(){
    const [d]=await Promise.all([page.waitForEvent('download'),click('[data-export]')])
    assert.equal(await d.failure(),null)
    const stream=await d.createReadStream(),out=[]
    for await(const bytes of stream)out.push(bytes)
    return Buffer.concat(out).toString('utf8')
  }
  try{
    console.log('Chrome',browser.version(),width+'x'+height,offline?'offline file':home)
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>{if(offline||new URL(s.url()).host!==new URL(home).host)errors.push(s.url())})
    await ctx.route(/^https?:\/\//,r=>{
      if(home&&new URL(r.request().url()).host===new URL(home).host)return r.continue()
      errors.push(r.request().url());return r.abort()
    })
    await page.goto(entry)
    if(home){
      await wait('[data-state=online]');await shot('landing')
      await click('.bench-link')
    }
    await wait('[data-status=ran]')
    await shot('free')
    assert.deepEqual(await visibleOutput(),['ggVG"+y'])
    assert.equal(await el('[data-add]').count(),30)
    await page.evaluate(()=>localStorage.setItem('decode.sentinel','untouched'))
    phase='parameters/undo/redo'
    await el('[data-param]').fill('256')
    await click('[data-apply]')
    await wait('[data-code=PARAM]')
    await el('[data-param]').fill('65,66,67')
    await click('[data-apply]');await runNow()
    assert.deepEqual(await visibleOutput(),['ABC'])
    await click('[data-undo]');await runNow()
    assert.deepEqual(await visibleOutput(),['ggVG"+y'])
    await click('[data-redo]');await runNow()
    assert.deepEqual(await visibleOutput(),['ABC'])
    await page.reload();await wait('[data-save=saved]')
    await runNow()
    assert.deepEqual(await visibleOutput(),['ABC'])
    phase='drag and removal'
    const n=canvas.node(page,'n2')
    const before=await n.boundingBox()
    await canvas.dragNode(page,'n2',28,48)
    assert.ok((await n.boundingBox()).y>before.y+10,'drag is recorded')
    await click('[data-undo]')
    assert.ok(Math.abs((await n.boundingBox()).y-before.y)<2,'drag undo')
    await canvas.removeEdge(page,link('n2','n3'))
    assert.equal(await edgeCount(),1)
    await runNow('error')
    await canvas.connect(page,link('n2','n3'),{keyboard:true})
    await runNow()
    assert.deepEqual(await visibleOutput(),['ABC'])
    console.log('PASS sample, invalid parameters, edits, reload, undo/redo, drag, wire removal and keyboard reconnection')
    phase='construct'
    await click('[data-clear]')
    assert.equal(await nodeCount(),0)
    for(const name of ['bytes','reverse','ascii','output'])await click('[data-add='+name+']')
    await canvas.fit(page)
    await wire('n3','n2');await wait('[data-code=TYPE]')
    assert.equal(await edgeCount(),0)
    await wire('n1','n2')
    await wire('n2','n3')
    await wire('n3','n4')
    await runNow()
    assert.deepEqual(await visibleOutput(),['CBA'])
    await shot('made')
    if(offline){
      phase='export-import'
      const raw=await download()
      const model=JSON.parse(raw)
      assert.deepEqual(Object.keys(model).sort(),['edges','nodes','outputs'])
      assert.equal(model.nodes.length,4)
      await click('[data-clear]')
      await click('[data-import]')
      for(const text of [
        '{', '{"nodes":[],"nodes":[],"edges":[],"outputs":[]}',
        JSON.stringify({...model,extra:'field'}),
        JSON.stringify({...model,nodes:model.nodes.map((n,i)=>i? n:{...n,type:'unknown'})}),
        JSON.stringify({...model,nodes:model.nodes.map((n,i)=>i? n:{...n,param:'300'})}),
        JSON.stringify({...model,edges:[link('n2','n2')]}),
        JSON.stringify({...model,edges:[link('n3','n2')]}),
        JSON.stringify({...model,edges:[...model.edges,model.edges[0]]}),
      ]) {
        await el('[data-json]').fill(text);await click('[data-parse]')
        await wait('[data-validation=invalid]')
        assert.equal(await el('[data-adopt]').isDisabled(),true)
        assert.equal(await nodeCount(),0)
      }
      const pending={...model,edges:[]}
      await el('[data-json]').fill(JSON.stringify(pending));await click('[data-parse]')
      await wait('[data-validation=draft]')
      await el('[data-file]').setInputFiles({name:'decode-free.json',mimeType:'application/json',buffer:Buffer.from(raw)})
      await wait('[data-validation=valid]')
      await click('[data-adopt]');await runNow()
      assert.deepEqual(await visibleOutput(),['CBA'])
      await click('[data-undo]');assert.equal(await nodeCount(),0)
      await click('[data-redo]');await runNow()
      assert.equal(await download(),raw)
      console.log('PASS real download/import, invalid JSON/parameters/types/cycles/duplicate edges refused, unfinished draft flagged')
    }
    await click('[data-lang]');await wait('html[lang=en]')
    await shot('en')
    for(const id of ['t1','t2','t3']){
      phase=id
      await click('[data-slot='+id+']')
      await click('[data-cases]')
      assert.equal(await el('[data-tests]>div').count(),4)
      await click('#details [data-close]')
      for(let h=1;h<=6;h++){
        await click('[data-hint]')
        assert.match(await el('[data-clue]').innerText(),new RegExp('^H'+h))
      }
      await click('[data-check]');await wait('[data-status=error]')
      await solve(page,id)
      await click('[data-check]');await wait('[data-status=passed]')
      assert.match(await el('[data-status]').innerText(),/4/)
      assert.equal(await el('[data-slot='+id+'] em').count(),1)
      await shot(id)
      await page.reload()
      await wait('html[lang=en]');await wait('[data-slot='+id+'][aria-pressed=true] em')
      await click('[data-check]');await wait('[data-status=passed]')
      if(id==='t3'){
        await canvas.title(page,'n6').click()
        await click('[data-promote]')
        await click('[data-check]');await wait('[data-code=TRIAL_OUTPUT]')
        await click('[data-undo]');await click('[data-check]');await wait('[data-status=passed]')
      }
      await click('[data-reset]')
      await click('[data-check]');await wait('[data-status=error]')
      assert.equal(await el('[data-slot='+id+'] em').count(),1)
      await click('[data-undo]')
      await click('[data-check]');await wait('[data-status=passed]')
      console.log('PASS',id,'starter fails, 6 hints, 4 cases, manual wiring, reload and reset/undo')
    }
    await click('[data-slot=free]');await runNow()
    assert.deepEqual(await visibleOutput(),['CBA'])
    assert.equal(await el('.trays em').count(),3)
    assert.equal(await page.evaluate(()=>localStorage.getItem('decode.sentinel')),'untouched')
    if(offline){
      assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),
        ['decode.sentinel','decode.workbench.ui.v1',...['free','t1','t2','t3'].map(id=>'decode.workbench.session.v1.'+id)].sort())
      assert.deepEqual(await page.evaluate(async()=>(await indexedDB.databases()).map(db=>db.name)),[])
    }
    assert.deepEqual(errors,[])
    console.log('PASS independent sessions, no external requests or page errors')
  }catch(error){
    console.error(phase,errors,(await page.locator('body').innerText().catch(()=>'')).slice(-600))
    await shot('error').catch(()=>{})
    throw error
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
