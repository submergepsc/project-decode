// R04 的离线 Chrome 回归：在项目根目录运行 node tests/r04/assistance.cjs。
// NODE_PATH 需能找到已安装的 playwright；可用 CHROME_PATH 指定非默认 Chrome。
const {chromium}=require('playwright')
const {resolve,join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {solve}=require('./grid.cjs')

const chapters=['P36','P37','P38','P39','P40']
const initial='0001101100101111101111010'
const alternative=['10001','01010','00010','10001','00110'].join('')
const canonical=['01001','10010','00010','10001','00110'].join('')
const unreachable=['10010','01010','00001','10100','00011'].join('')
const corner=[...initial].map((value,index)=>[0,1,5].includes(index) ? String(1-Number(value)) : value).join('')
const attr=(name,value)=>'['+name+'="'+value+'"]'

async function run() {
  const root=resolve(__dirname,'../..')
  const executablePath=process.env.CHROME_PATH ?? join(process.env.ProgramFiles ?? 'C:\\Program Files','Google/Chrome/Application/chrome.exe')
  const browser=await chromium.launch({executablePath,headless:true})
  let phase='offline entry'
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1280,height:720}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
    page.on('request',request=>{if(/^(https?|wss?):/i.test(request.url()))errors.push(request.url())})
    page.setDefaultTimeout(8000)
    const el=selector=>page.locator(selector)
    const visible=selector=>el(selector).waitFor({state:'visible'})
    const click=selector=>el(selector).click()
    const mapStatus=(id,state)=>visible(attr('data-map-id',id)+attr('data-map-status',state))
    const open=async id=>{
      await click(attr('data-map-id',id))
      await visible(attr('data-device',id))
    }
    const checkWidth=async label=>{
      const width=await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(width<=1280,label+' horizontal overflow: '+width)
    }
    const live='.dc-panel [data-loom-board]'
    const board=()=>el(live).getAttribute('data-loom-board')
    let refills=0
    async function assist(id,best='assisted') {
      phase=id+' H1–H6'
      await open(id)
      if(best==='solved') {
        await visible('[data-result="solved"]')
        await click('[data-reset]')
        await visible('[data-verify]')
        assert.equal(await board(),initial)

        // A complete nonogram sketch can still fail the reachability criterion.
        await click(live+' [data-loom-mode="plan"]')
        for(const [i,value] of [...unreachable].entries()) {
          const at=live+' '+attr('data-loom-note',i)
          await click(at)
          if(value==='0')await click(at)
        }
        await visible(live+' [data-loom-plan-status="unreachable"]')
        assert.equal(await board(),initial,'drawing a target cannot change the real board')
        await click(live+' [data-loom-mode="board"]')
      }
      await checkWidth(id+' open')
      const hints=el('.dc-hints p')
      assert.equal(await hints.count(),0)
      for(let h=1;h<=6;h++){
        if(await el('[data-refill]').isVisible()){
          assert.match(await el('[data-refill]').innerText(),/refill|free/i)
          await click('[data-refill]')
          refills++
        }
        const button=el('[data-hint]')
        assert.match(await button.innerText(),new RegExp('\\bH'+h+'\\b'))
        await button.click()
        await hints.nth(h-1).waitFor({state:'visible'})
        const text=await hints.nth(h-1).innerText()
        assert.match(text,new RegExp('^H'+h+'\\b'))
        assert.doesNotMatch(text,/\p{Script=Han}/u,id+' hint must be English')
      }
      assert.equal(await hints.count(),6)
      await click('[data-assist]')
      await visible('[data-result="assisted"]')
      if(id==='P37')assert.equal(await board(),canonical,'H6 and manual solutions reach distinct legal boards')
      await checkWidth(id+' assisted')
      await click('[data-home]')
      await mapStatus(id,best)
    }

    await page.goto(pathToFileURL(resolve(root,'apps/web/offline/zero.html')).href)
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    await visible('[data-map-id="P36"]')
    assert.match(await el('html').getAttribute('lang'),/^zh(?:-|$)/i)
    await click('[data-lang]')
    await visible('html[lang="en"] [data-map-id="P36"]')
    for(const id of chapters)await mapStatus(id,'open')
    await checkWidth('English R04 map')

    phase='P37 manual validation and undo/redo'
    await open('P37')
    assert.equal(await board(),initial)
    await click('[data-verify]')
    await visible('[data-error]')
    assert.match(await el('[data-error]').innerText(),/runs do not match/i)
    await click(live+' [data-loom-press="0"]')
    assert.equal(await board(),corner)
    await click('[data-undo]')
    assert.equal(await board(),initial)
    await click('[data-redo]')
    assert.equal(await board(),corner)
    await click('[data-undo]')
    await solve(page,'P37')
    assert.equal(await board(),alternative)
    await checkWidth('P37 alternate solution')

    phase='P37 read-only replay'
    await click('.dc-replay summary')
    const replay=el('.dc-replay input[type="range"]')
    const read=()=>el('.dc-replay [data-loom-board]').getAttribute('data-loom-board')
    await replay.waitFor({state:'visible'})
    assert.equal(await read(),initial)
    await replay.press('ArrowRight')
    assert.equal(await read(),corner)
    await replay.press('End')
    assert.equal(await read(),alternative)
    assert.equal(await board(),alternative,'the historical view must not mutate the live board')
    assert.equal(await el('.dc-replay [data-loom-press="0"]').isDisabled(),true)
    await checkWidth('P37 read-only replay')
    await click('[data-home]')
    await mapStatus('P37','solved')

    await assist('P37','solved')
    for(const id of ['P38','P39','P40','P36'])await assist(id)
    await mapStatus('P37','solved')
    phase='R04 ending and all extreme trials'
    await click('[data-ending]')
    await visible('[data-zero-trace="complete"]')
    await checkWidth('English R04 ending')
    assert.deepEqual(errors,[])
    console.log('PASS R04 1280x720 EN offline: all 5 available, P37 alternate pattern + unreachable sketch, undo/redo and read-only replay, H1–H6 for 5, P37 best rank retained, '+refills+' refill(s), ending trace complete; no horizontal overflow, errors, or network')
  } catch(error) {
    throw new Error('R04 assistance failed during '+phase+': '+error.message,{cause:error})
  } finally {
    await browser.close()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
