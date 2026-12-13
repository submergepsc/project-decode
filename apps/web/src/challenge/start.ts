import { parseSeed } from '@decode/core'
import Solver from './worker.ts?worker&inline'
import type { Engine, Lang, Pair, View } from './types.ts'
import { engines } from './engines.ts'
import { view as lights } from './lights/panel.ts'
import { view as order } from './order/panel.ts'
import { view as paths } from './paths/panel.ts'
import { request, type Ticket } from './gate/broker.ts'
import { act, active, save, resume, stats, type Session, type Action } from './progress/index.ts'
import './style.css'
import './lights/style.css'
import './order/style.css'
import './paths/style.css'

const views:Record<string,View>={lights,order,paths}
const pref='decode.challenge.ui.v1'
const $=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const many=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s))
const button=(name:string)=>$<HTMLButtonElement>('[data-'+name+']')
const seedInput=$<HTMLInputElement>('[data-seed]')
const t=(zh:string,en:string)=>lang==='zh'?zh:en
const tr=(words:Pair)=>t(...words)
let lang:Lang='zh'
let engine:Engine=engines[0]
try {
  const stored=JSON.parse(localStorage.getItem(pref)??'null')
  if(stored?.lang==='en')lang='en'
  engine=engines.find(item=>item.id===stored?.id)??engine
} catch { /* A fresh board is safe with no storage. */ }
let current:Session | undefined, ticket:Ticket | undefined
let answer='', classification='', hint=0, issue:Pair|null=null
const view=()=>views[engine.id]!
function store() {
  if(!current)return
  let saved=save(engine.id,current)
  try {localStorage.setItem(pref,JSON.stringify({lang,id:engine.id}))} catch { saved=false }
  const label=$('[data-save]')
  label.dataset.save=saved?'saved':'memory'
  label.textContent=saved?t('已自动保存','Saved locally'):t('仅本次有效，刷新会丢失','Memory only · reload loses progress')
}
function labels() {
  document.documentElement.lang=lang==='zh'?'zh-CN':'en'
  document.title=t('随机挑战 · 解码协议','Random challenges · Project Decode')
  many('[data-words]').forEach(el=>el.textContent=tr(el.dataset.words!.split('|') as [string,string]))
  for (const item of many('[data-mode]')) {
    const mode=item.dataset.mode!
    item.querySelector('span')!.textContent=tr(views[mode]!.title)
    item.setAttribute('aria-pressed',String(engine.id===mode))
    item.querySelector('svg')!.setAttribute('aria-hidden','true')
  }
  document.body.dataset.theme=engine.id
  $('nav').setAttribute('aria-label',t('挑战题型','Challenge type'))
  button('lang').textContent=t('English','中文')
  $('[data-loading]').textContent=t('正在生成并校验题目…','Generating and verifying this board…')
}
function message(error?:Pair) {
  const el=$('[data-error]')
  el.hidden=!error
  el.textContent=error?tr(error):''
}
function update(action:Action, error?:Pair) {
  if (!current||ticket)return
  current=act(engine,current,action)
  if (action.type==='restart' || action.type==='hint')hint=current.hints
  issue=error??null
  message()
  store()
  draw()
}
function hints(s:Session) {
  const list=view().hints(s.spec,answer)
  const rack=$('.hint-steps')
  rack.replaceChildren()
  list.forEach((pair,i)=>{
    const step=document.createElement('button')
    const level=i+1
    step.dataset.level=String(level)
    step.textContent='H'+level
    step.disabled=level>s.hints
    step.setAttribute('aria-pressed',String(hint===level))
    step.onclick=()=>{hint=level;hints(s)}
    rack.append(step)
  })
  const text=$('[data-clue]')
  text.dataset.clue=String(hint)
  text.textContent=hint?tr(list[hint-1]!):t('需要一点思路？H1–H5 只给线索。查看 H6 完整解法后，本局记为辅助通关。','H1–H5 give clues. Viewing the full H6 solution marks this run as assisted.')
  button('hint').hidden=!!s.result||s.hints>=6
  button('hint').textContent=s.hints===5?t('查看 H6 完整解法（计辅助）','Show H6 solution · assisted'):t('查看提示 H','Reveal H')+(s.hints+1)
  button('assist').hidden=!!s.result||s.hints!==6
}
function draw() {
  const s=current
  if(!s)return
  const panel=$('[data-panel]')
  const focused=document.activeElement
  const index=focused instanceof HTMLButtonElement && panel.contains(focused)
    ? [...panel.querySelectorAll('button')].indexOf(focused) : -1
  const keyboard=index!==-1 && focused?.matches(':focus-visible')
  const done=!!s.result
  const main=$('main')
  main.hidden=false
  main.dataset.game=engine.id
  main.dataset.result=s.result??'playing'
  $('[data-title]').textContent=tr(view().title)
  $('[data-goal]').textContent=tr(view().goal)
  $('[data-current]').textContent='#'+s.seed
  $('[data-current]').dataset.current=String(s.seed)
  $('[data-proof]').textContent=classification==='UNIQUE'?t('唯一解','Unique'):t('有多解','Multiple solutions')
  panel.replaceChildren(view().render({
    lang,spec:s.spec,draft:s.history[s.cursor]!,disabled:done,
    setDraft:value=>update({type:'edit',value})
  }))
  if(keyboard) {
    const candidates=[...panel.querySelectorAll('button')]
    const control=candidates.slice(index).concat(candidates.slice(0,index)).find(b=>!b.disabled)
    ;(control??button('verify')).focus({preventScroll:true})
  }
  $('[data-rules]').replaceChildren(...view().rules.map(pair=>{
    const li=document.createElement('li')
    li.textContent=tr(pair)
    return li
  }))
  button('undo').disabled=done||s.cursor===0
  button('redo').disabled=done||s.cursor>=s.history.length-1
  button('verify').hidden=done
  button('next').hidden=!done
  const note=$('[data-message]')
  note.dataset.message=issue?'wrong':s.result??'playing'
  note.textContent=done
    ? s.result==='solved'?t('✓ 手解通过，可以挑战下一题。','✓ Solved. Ready for the next board.'):t('✓ 辅助通关，重玩本题可以改写为手解。','✓ Assisted clear. Replay to earn a manual solve.')
    : issue?tr(issue):t('操作记录 ','History ')+s.cursor+t('  ·  验证失误 ','  ·  Errors ')+s.errors
  hints(s)
  const count=stats(engine.id)
  $('[data-solved]').textContent=String(count.solved)
  $('[data-assisted]').textContent=String(count.assisted)
}
function roll(other?:number) {
  const bytes=new Uint32Array(1)
  do {crypto.getRandomValues(bytes)} while(!bytes[0]||bytes[0]===other)
  return bytes[0]!
}
async function load(kind:Engine,seed:number,shuffle=false) {
  message()
  ticket?.cancel()
  $('main').hidden=true
  $('[data-loading]').hidden=false
  seedInput.value=String(seed)
  const req=request(()=>new Solver(),kind.id,seed)
  ticket=req
  const outcome=await req.pending
  if(req!==ticket)return
  ticket=undefined
  $('[data-loading]').hidden=true
  if(!outcome.ok){
    message(outcome.reason==='TIMEOUT'
      ? ['校验超时，请重试或换一题。','Verification timed out. Retry or shuffle.']
      : ['该题未通过校验，请重试或换一题。','Could not verify this board. Retry or shuffle.'])
    if(current){ $('main').hidden=false;seedInput.value=String(current.seed) }
    return
  }
  if(shuffle&&engine===kind&&outcome.spec===current?.spec)return load(kind,roll(seed),true)
  engine=kind
  current=resume(engine,seed,outcome.spec)
  answer=outcome.solution
  classification=outcome.status
  hint=current.hints
  seedInput.value=String(seed)
  issue=null
  labels()
  store()
  draw()
}
$('form').onsubmit=event=>{
  event.preventDefault()
  const input=seedInput.value.trim()
  if(!/^[1-9][0-9]{0,9}$/.test(input)||Number(input)>4294967295) {
    message(['种子须为 1 到 4294967295 的整数，不能有前导零。','Enter 1 to 4294967295 as an integer without leading zeros.'])
    seedInput.focus()
    return
  }
  void load(engine,parseSeed(Number(input)))
}
many('[data-mode]').forEach(node=>node.onclick=()=>{
  const next=engines.find(candidate=>candidate.id===node.dataset.mode)!
  void load(next,active(next.id)??roll())
})
button('lang').onclick=()=>{
  lang=lang==='zh'?'en':'zh'
  labels();message();store()
  if(!ticket)draw()
}
button('new').onclick=button('next').onclick=()=>void load(engine,roll(current?.seed),true)
button('undo').onclick=()=>update({type:'undo'})
button('redo').onclick=()=>update({type:'redo'})
button('restart').onclick=()=>{if(current)seedInput.value=String(current.seed);update({type:'restart'})}
button('hint').onclick=()=>update({type:'hint'})
button('assist').onclick=()=>update({type:'assist',value:answer})
button('verify').onclick=()=>{
  if(!current||ticket)return
  const check=engine.check(current.spec,current.history[current.cursor]!)
  if(check===true)update({type:'solved'})
  else update({type:'wrong'},check)
}
labels()
void load(engine,active(engine.id)??roll())
