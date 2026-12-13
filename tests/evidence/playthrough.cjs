// node tests/evidence/playthrough.cjs [local Vite homepage]
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {chapters}=require('./chapters.cjs')
const canvas=require('./canvas.cjs')
const width=Number(process.env.DECODE_WIDTH||1280),height=Math.round(width*9/16)
const home=process.argv[2]
if(home)assert.ok(['127.0.0.1','localhost'].includes(new URL(home).hostname))
const entry=home||pathToFileURL(resolve(__dirname,'../../apps/web/offline/evidence.html')).href
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||process.env.ProgramFiles+'\\Google\\Chrome\\Application\\chrome.exe',headless:true})
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',offline:!home,acceptDownloads:true,serviceWorkers:'block'})
  const errors=[]
  const page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  let phase='start'
  const el=s=>page.locator(s)
  const click=s=>el(s).click()
  const visible=s=>el(s).waitFor({state:'visible'})
  const count=()=>el('[data-ev-edge]').count()
  const read=()=>el('[data-book]').evaluateAll(items=>items.map(b=>b.dataset.book))
  const id=()=>el('[data-id]').innerText()
  const choose=(s,v)=>el(s).selectOption(v)
  const shot=async name=>{
    if(process.env.DECODE_SHOTS)await page.screenshot({path:resolve(process.env.DECODE_SHOTS,'evidence-'+name+'-'+width+'.png'),animations:'disabled'})
    if(name!=='error'){
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width,'horizontal overflow '+name)
      if(name!=='landing'){
        const bounds=await el('[data-notice]').boundingBox()
        assert.ok(bounds&&bounds.y+bounds.height<=height+3,'bottom status outside viewport '+name)
      }
    }
  }
  const download=async selector=>{
    const [d]=await Promise.all([page.waitForEvent('download'),click(selector)])
    assert.equal(await d.failure(),null)
    const stream=await d.createReadStream(),parts=[]
    for await(const bytes of stream)parts.push(bytes)
    return Buffer.concat(parts).toString('utf8')
  }
  const importFiles=async (...buffers)=>{
    await click('[data-import]')
    const files=buffers.map((buffer,i)=>({name:'chapter'+i+'.json',mimeType:'application/json',buffer}))
    await el('[data-files]').setInputFiles(files)
  }
  const verify=async()=>{
    await visible('[data-preview=ready]')
    await click('[data-confirm]')
    await visible('[data-slot=case][aria-pressed=true]')
  }
  try{
    console.log('Chrome',browser.version(),width+'x'+height,home||'offline file')
    await ctx.route(/^https?:\/\//,r=>{
      if(home&&new URL(r.request().url()).host===new URL(home).host)return r.continue()
      errors.push(r.request().url());return r.abort()
    })
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>{if(!home||new URL(s.url()).host!==new URL(home).host)errors.push(s.url())})
    await page.goto(entry)
    if(home){await visible('[data-state=online]');await shot('landing');await click('.evidence-link')}
    await visible('[data-book=D01]')
    assert.deepEqual(await read(),['D01','D02','D03','D04','D05'])
    assert.equal(await count(),0)
    await page.evaluate(()=>localStorage.setItem('decode.sentinel','original'))
    await shot('demo')
    phase='connections'
    await canvas.connect(page,'D01','D01')
    await visible('[data-notice=SELF_LINK]')
    await canvas.connect(page,'D01','D02')
    await canvas.connect(page,'D01','D02')
    await visible('[data-notice=DUP_LINK]')
    assert.equal(await count(),1)
    for(const [type,a,b] of [['cause','D01','D02'],['reference','D02','D01'],['depends','D02','D03'],['unknown','D03','D01']]){
      await choose('[data-kind]',type)
      await canvas.connect(page,a,b,{keyboard:true})
      await visible('[data-relation='+type+']')
    }
    assert.equal(await count(),5)
    await canvas.removeEdge(page,await el('[data-ev-edge]').first().getAttribute('data-ev-edge'))
    assert.equal(await count(),4)
    await click('[data-undo]');assert.equal(await count(),5)
    await click('[data-redo]');assert.equal(await count(),4)
    phase='filters and positions'
    const card=canvas.node(page,'D03')
    const previous=await card.boundingBox()
    await canvas.dragNode(page,'D03',-50,145)
    assert.ok((await card.boundingBox()).y>previous.y+50)
    await canvas.select(page,'D03')
    await choose('select[data-group]','2')
    await visible('[data-ev-node=D03][data-group="2"]')
    await shot('links')
    await choose('[data-group-filter]','2')
    assert.deepEqual(await read(),['D03'])
    assert.equal(await count(),0)
    await click('[data-clear-filter]')
    await el('[data-search]').fill('ｅ７')
    assert.deepEqual(await read(),['D03','D04','D05'])
    await click('[data-clear-filter]')
    await click('[data-layout]')
    assert.equal(await count(),4)
    await canvas.fit(page)
    await click('[data-lang]');await visible('html[lang=en]')
    await page.reload();await visible('html[lang=en]')
    await visible('[data-ev-node=D03][data-group="2"]')
    assert.equal(await count(),4)
    await shot('en')
    await click('[data-ledger]')
    assert.equal(await el('[data-remove]').count(),4)
    if(!home){
      const list=await download('[data-report]')
      assert.match(list,/hypotheses/)
      assert.ok(list.includes('D01')&&list.includes('D03'))
    }
    await click('#ledger [data-remove] >> nth=0')
    assert.equal(await el('[data-remove]').count(),3)
    await click('#ledger [data-close]')
    await click('[data-slot=case]')
    assert.deepEqual(await read(),[]);assert.equal(await count(),0)
    assert.equal(await el('[data-download]').isVisible(),false)
    await click('[data-lang]')
    console.log('PASS practice, all five relations, cycles, duplicate/self rejection, movement, groups, bilingual search, layout, undo/redo, deletion, reload')
    if(!home){
      phase='official export'
      const {r01,r02,r03,r04}=await chapters(browser)
      console.log('PASS isolated Chrome solve + export P03 P16 P26 P36')
      phase='archive gate'
      const broken=JSON.parse(r02.toString('utf8'));broken.checksum='invalid'
      for(const bad of [Buffer.from('not-json'),Buffer.from('{"version":1}'),Buffer.from(JSON.stringify(broken)),Buffer.alloc(1048577)]){
        await importFiles(r01,bad)
        await visible('[data-preview=invalid]')
        assert.equal(await el('[data-confirm]').isDisabled(),true)
        await click('#import [data-close]')
        assert.deepEqual(await read(),[])
      }
      await importFiles(r01,r02)
      await visible('[data-preview=ready]')
      assert.deepEqual(await read(),[])
      await click('#import [data-close]')
      assert.deepEqual(await read(),[])
      await importFiles(r01,r02);await verify()
      assert.deepEqual(await read(),['P03','P16'])
      await canvas.connect(page,'P03','P16')
      assert.equal(await count(),1)
      await importFiles(r03,r04,r01);await verify()
      const earned=['P03','P16','P26','P36']
      assert.deepEqual(await read(),earned)
      assert.equal(await count(),1)
      await click('[data-undo]')
      assert.deepEqual(await read(),earned);assert.equal(await count(),0)
      await click('[data-redo]')
      await importFiles(r01,r02,r03,r04)
      await visible('[data-preview=unchanged]')
      assert.equal(await el('[data-confirm]').isDisabled(),true)
      await click('#import [data-close]')
      await choose('[data-chapter]','r02')
      assert.deepEqual(await read(),['P16'])
      assert.equal(await id(),'P16')
      const text=await download('[data-download]')
      assert.ok(text.includes('P16')&&text.includes('先稳压再起吊')&&!text.includes('P03'))
      await click('[data-clear-filter]')
      await el('[data-search]').fill('P40')
      assert.deepEqual(await read(),[])
      assert.equal(await el('[data-download]').isVisible(),false)
      await click('[data-clear-filter]')
      await choose('[data-kind]','reference')
      await canvas.connect(page,'P16','P26')
      await canvas.connect(page,'P26','P36')
      await canvas.select(page,'P16')
      await shot('campaign')
      await page.reload();await visible('[data-slot=case][aria-pressed=true]')
      assert.deepEqual(await read(),earned)
      assert.equal(await count(),3)
      await click('[data-slot=demo]')
      assert.deepEqual(await read(),['D01','D02','D03','D04','D05'])
      assert.equal(await count(),3)
      const storage=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)))
      assert.deepEqual(Object.keys(storage).sort(),['decode.evidence.session.v1.case','decode.evidence.session.v1.demo','decode.evidence.ui.v1','decode.sentinel'])
      assert.ok(!JSON.stringify(storage).includes('tracks')&&!JSON.stringify(storage).includes('先稳压再起吊'))
      assert.deepEqual(await page.evaluate(async()=>await indexedDB.databases()),[])
      console.log('PASS valid and invalid chapter batches, preview cancellation, earned-only scope, TXT downloads, reacquisition is idempotent, isolated saves')
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('decode.sentinel')),'original')
    assert.deepEqual(errors,[])
    console.log('PASS no external requests or page errors')
  }catch(e){
    console.error(phase,errors,(await page.locator('body').innerText().catch(()=>'')).slice(-560))
    await shot('error').catch(()=>{})
    throw e
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
