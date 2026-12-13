import Runner from './worker.ts?worker&inline'
import type { Edge,Failure,Graph,Lang,Pair,Result,Run } from './types.ts'
import { ops } from './ops/index.ts'
import { connect,exportGraph,validateGraph } from './graph/index.ts'
import { open,save,commit,undo,redo,storageStatus,type History } from './session/index.ts'
import { trials } from './trials/index.ts'
import { mountCanvas } from './canvas/index.ts'
import { starter,drop,unlink,place,examine,readDraft,pretty,maxFile,tooLarge } from './draft/index.ts'
import './style.css'

const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
const all=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s))
const btn=(s:string)=>$<HTMLButtonElement>('[data-'+s+']')
const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text='')=>{
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
const prefKey='decode.workbench.ui.v1'
const filter=$<HTMLInputElement>('[data-search]')
const input=$<HTMLTextAreaElement>('[data-param]')
const dialog=$<HTMLDialogElement>('#files')
const file=$<HTMLInputElement>('[data-file]')
const json=$<HTMLTextAreaElement>('[data-json]')
const validation=$('[data-validation]')
let lang:Lang='zh',slot='free'
try{
  const pref=JSON.parse(localStorage.getItem(prefKey)??'null')
  if(pref?.lang==='en')lang='en'
  if(trials.some(test=>test.id===pref?.id))slot=pref.id
}catch{/* No browser storage. */}
const t=(zh:string,en:string)=>lang==='zh'?zh:en
const tr=(pair:Pair)=>t(...pair)
const task=()=>trials.find(test=>test.id===slot)
const initial=()=>task()?.start??starter
let history:History=open(slot,initial())
let picked:string|null=history.graph.nodes[0]?.id??null
const selected=()=>history.graph.nodes.find(node=>node.id===picked)
let preview:Run|undefined,hint=0,canvas:ReturnType<typeof mountCanvas>|undefined
let worker:Worker|undefined,timer:number|undefined
let report:Pair=['从节点库添加节点，或执行当前流程。','Add a node or run this graph.']
let state='ready', issueCode=''
let inspected:Graph|undefined,reader=0
const completed=new Set(trials.filter(trial=>open(trial.id,trial.start).solved).map(trial=>trial.id))
const count=(g:Graph)=>t(g.nodes.length+' 节点 · '+g.edges.length+' 连线',g.nodes.length+' nodes · '+g.edges.length+' wires')
const failureText=(e:Failure):Pair=>[0,1].map(i=>(e.node?e.node+' · ':'')+e.message[i]) as [string,string]
const dirty=()=>{const n=selected(); return !!n&&ops[n.type]!.defaultParam!==undefined&&n.param!==input.value}
function persistPref(){
  try{localStorage.setItem(prefKey,JSON.stringify({id:slot,lang}))}catch{/* Temporary-only mode. */}
}
function storage(){
  const status=storageStatus(slot)
  const label=$('[data-save]')
  label.dataset.save=status
  label.textContent=status==='saved'?t('已自动保存','Saved locally'):
    status==='memory'?t('仅本次有效，请导出','Memory only · export to keep'):
    status==='corrupt'?t('存档损坏，已用起始图','Invalid save · loaded starter'):t('本地草稿','Local draft')
}
function stop(){
  clearTimeout(timer);worker?.terminate();worker=undefined
  btn('stop').hidden=true
}
function output(){
  const label=$('[data-status]')
  label.textContent=tr(report)
  label.dataset.status=state
  label.dataset.code=issueCode
  const strip=$('[data-values]')
  strip.replaceChildren()
  if(preview)for(const [i,value] of preview.outputs.entries()){
    const terminal=element('div')
    terminal.append(element('span','OUT '+(i+1)+' · '+history.graph.outputs[i]),element('code',pretty(value)))
    strip.append(terminal)
  }
}
function status(text:Pair,kind='ready',code=''){
  report=text;state=kind;issueCode=code;output()
}
function problem(error:Failure){status(failureText(error),'error',error.code)}
function labels(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en'
  document.title=t('数据流工作台 · 解码协议','Dataflow bench · Project Decode')
  all('[data-w]').forEach(item=>item.textContent=tr(item.dataset.w!.split('|') as [string,string]))
  btn('lang').textContent=t('English','中文')
  filter.placeholder=t('搜索名称或类型','Search nodes')
  filter.setAttribute('aria-label',filter.placeholder)
  $('nav').setAttribute('aria-label',t('工作区','Workspaces'))
}
function palette(){
  const query=filter.value.trim().toLowerCase()
  const list=$('.list')
  list.replaceChildren()
  let size=0
  for(const [category,ids] of [
    [t('常用','Essentials'),['bytes','reverse','ascii','output']],
    [t('数据源','Inputs'),['int','text','bits','matrix','grid','sequence','bool']],
    [t('处理','Process'),['sort','concat','slice','filter','checksum','xor','queue','transpose']],
    [t('转换','Convert'),['hex','unhex','encode-ascii','pack-bits','unpack-bits','sequence-to-bytes']],
    [t('逻辑','Logic'),['and','not','or','int-equal','choose']],
  ] as const){
    let first=true
    for(const id of ids){
      const op=ops[id]!
      if(![id,...op.title,...op.inputs.map(p=>p.type),...op.outputs.map(p=>p.type)].join(' ').toLowerCase().includes(query))continue
      if(first)list.append(element('h3',category))
      first=false;size++
      const option=element('button')
      option.dataset.add=id
      option.title=tr(op.help)
      option.append(element('span',tr(op.title)),element('b','＋'))
      option.onclick=()=>{
        if(!apply())return
        const next=place(history.graph,op)
        if(change(next,next.nodes.at(-1)!.id)){
          const card=Array.from(document.querySelectorAll<HTMLElement>('[data-node]')).find(el=>el.dataset.node===picked)
          card?.scrollIntoView({block:'nearest',inline:'nearest'})
        }
      }
      list.append(option)
    }
  }
  if(!size)list.append(element('p',t('没有匹配的节点','No matches')))
  $('.count').textContent=String(size)
}
function tabs(){
  const nav=$('nav')
  nav.replaceChildren()
  for(const [i,id] of ['free',...trials.map(v=>v.id)].entries()){
    const option=element('button')
    option.dataset.slot=id
    option.setAttribute('aria-pressed',String(slot===id))
    option.append(element('b',i===0?'∞':'0'+i),element('span',i===0?t('自由搭建','Sandbox'):tr(trials[i-1]!.title)))
    if(completed.has(id))option.append(element('em','✓'))
    option.onclick=()=>{if(slot!==id&&apply())switchTo(id)}
    nav.append(option)
  }
}
function mission(){
  const trial=task()
  $('[data-mission]').textContent=trial?t('任务目标','Objective'):t('自由搭建','Sandbox')
  $('[data-best]').textContent=trial&&history.solved?t('✓ 已通过','✓ Cleared'):''
  $('[data-goal]').textContent=trial?tr(trial.goal):t('先试试修改左侧字节输入，应用参数后执行预览。也可清空画布，从节点库自由搭建。','Edit the byte source, apply it and run a preview. Or clear the graph and build your own.')
  const sample=$('.examples')
  sample.replaceChildren()
  if(trial){
    const test=trial.cases[0]!
    sample.append(element('small',t('示例目标','Example target')),element('code',test.expected.map(v=>pretty(v)).join('  /  ')))
  }else sample.append(element('small',t('接线方法','Wiring')),element('p',t('先点输出端，再点输入端。颜色对应数据类型，终端可接收任意类型。','Pick an output, then an input. Match port types; terminals accept any type.')))
  $('.hints').hidden=!trial
  btn('hint').textContent=t('提示 H','Hint H')+(hint===6?1:hint+1)
  $('[data-clue]').hidden=!trial||!hint
  if(trial&&hint)$('[data-clue]').textContent='H'+hint+'  '+tr(trial.hints[hint-1]!)
  btn('check').hidden=!trial
  btn('run').classList.toggle('primary',!trial)
}
function inspect(){
  const n=selected(), op=n?ops[n.type]:null
  $('[data-id]').textContent=n?.id??''
  $('[data-node-name]').textContent=op?tr(op.title):t('尚未选择节点','No node selected')
  $('[data-help]').textContent=op?tr(op.help):t('点节点标题查看详情。','Select a node title to inspect it.')
  $('.edit').hidden=op?.defaultParam===undefined
  input.value=n?.param??''
  btn('apply').disabled=true
  btn('delete').hidden=!n
  btn('promote').hidden=!(n?.type==='output'&&history.graph.outputs.indexOf(n.id)>0)
  const ports=$('[data-ports]')
  ports.replaceChildren()
  if(op)for(const port of [...op.inputs,...op.outputs]){
    const chip=element('code',(op.inputs.includes(port)?'↳ ':'↗ ')+tr(port.label)+' · '+port.type)
    ports.append(chip)
  }
}
function props(){
  return {
    graph:history.graph,lang,selected:picked,values:preview?.values??null,
    select:(id:string)=>{
      if(id===picked||!apply())return
      picked=id;inspect();canvas?.update(props())
    },
    move:(id:string,x:number,y:number)=>{
      if(!apply())return
      change({...history.graph,nodes:history.graph.nodes.map(n=>n.id===id?{...n,x,y}:n)},id)
    },
    connect:(edge:Edge)=>{
      if(!apply())return
      const result=connect(history.graph,edge)
      if(!result.ok)return problem(result)
      change(result.value,edge.toNode)
    },
    remove:(edge:Edge)=>{if(apply())change(unlink(history.graph,edge))},
  }
}
function paint(){
  const g=history.graph
  if(!selected())picked=g.nodes[0]?.id??null
  const canvasProps=props()
  if(!canvas)canvas=mountCanvas($('.canvas'),canvasProps)
  else canvas.update(canvasProps)
  $('.quota').textContent=count(g)
  btn('undo').disabled=!history.past.length&&!dirty()
  btn('redo').disabled=!history.future.length
  btn('clear').disabled=!g.nodes.length
  btn('export').disabled=!g.nodes.length
  inspect();mission();storage();output()
}
function replace(next:History,select=picked){
  stop()
  history=next
  picked=select;preview=undefined
  save(slot,history)
  status(['流程已更改，执行预览以更新结果。','Graph changed. Run a preview to update results.'])
  paint()
  btn('undo').disabled=!history.past.length
}
function change(g:Graph,select=picked){
  const valid=examine(g)
  if(!valid.ok){problem(valid);return false}
  const next=commit(history,valid.value)
  if(next===history&&JSON.stringify(valid.value)!==JSON.stringify(history.graph)){
    status(['无法保存：流程超出限制。','Could not edit: this graph is too large.'],'error');return false
  }
  replace(next,select)
  return true
}
function apply(){
  const n=selected()
  if(!dirty()||!n)return true
  const param=input.value
  return change({...history.graph,nodes:history.graph.nodes.map(item=>item.id===n.id?{...item,param}:item)})
}
function switchTo(id:string){
  stop();canvas?.destroy();canvas=undefined
  slot=id;persistPref()
  history=open(slot,initial())
  picked=history.graph.nodes[0]?.id??null;preview=undefined;hint=0
  filter.value=''
  status(task()?['补全缺失的连线，再验证全部用例。','Complete the missing wires and check all cases.']:
    ['从节点库添加节点，或执行当前流程。','Add a node or run this graph.'])
  tabs();palette();paint()
  if(id==='free'&&storageStatus(id)==='new')execute(false)
}
function execute(check:boolean){
  if(!apply())return
  stop();preview=undefined
  const plan=validateGraph(history.graph)
  canvas?.update(props())
  if(!plan.ok)return problem(plan)
  try {
    const running=new Runner()
    worker=running
    btn('stop').hidden=false
    status(['正在执行…','Running…'],'running')
    timer=window.setTimeout(()=>{
      if(worker!==running)return
      stop();status(['超过 5 秒，已停止。','Stopped at the five-second deadline.'],'error','TIMEOUT')
    },5000)
    running.onmessage=({data}:{data:Result<Run>&{checks?:Result<number>}})=>{
      if(worker!==running)return
      stop()
      if(!data.ok)return problem(data)
      preview=data.value
      canvas?.update(props())
      if(data.checks){
        if(!data.checks.ok)return problem(data.checks)
        const total=data.checks.value
        history={...history,solved:true};completed.add(slot)
        save(slot,history);tabs();mission();storage()
        status(['✓ 全部 '+total+' 个用例通过','✓ All '+total+' cases passed'],'passed')
      }else{
        status([preview.order.length+' 个节点执行完成',preview.order.length+' nodes completed'],'ran')
      }
    }
    running.onerror=e=>{
      e.preventDefault()
      if(worker!==running)return
      stop();status(['执行失败，已安全停止。','Execution failed and stopped.'],'error')
    }
    running.postMessage({graph:history.graph,trial:check?slot:undefined})
  } catch {stop();status(['无法启动本地运算线程。','Cannot start the local worker.'],'error')}
}
function validateImport(){
  inspected=undefined;btn('adopt').disabled=true
  const result=readDraft(json.value)
  if(!result.ok){
    validation.dataset.validation='invalid'
    validation.textContent=tr(failureText(result))
    return
  }
  const complete=validateGraph(result.value)
  inspected=result.value
  validation.dataset.validation=complete.ok?'valid':'draft'
  validation.textContent=count(result.value)+' · '+(complete.ok?t('连线完整','Ready to run'):
    t('未完成草稿：','Unfinished draft: ')+tr(failureText(complete)))
  btn('adopt').disabled=false
}
function clearImport(){
  reader++
  inspected=undefined;btn('adopt').disabled=true
  validation.dataset.validation=''
  validation.textContent=''
}
btn('import').onclick=()=>{
  if(!apply())return
  file.value='';json.value='';clearImport();dialog.showModal()
}
file.onchange=async()=>{
  clearImport();json.value=''
  const next=file.files?.[0]
  if(!next)return
  const epoch=reader
  if(next.size>maxFile){validation.dataset.validation='invalid';validation.textContent=tr(tooLarge);return}
  try{
    const raw=await next.text()
    if(reader!==epoch)return
    json.value=raw;validateImport()
  }catch{validation.textContent=t('读取失败。','Could not read file.')}
}
json.oninput=()=>{clearImport();file.value=''}
btn('parse').onclick=validateImport
btn('adopt').onclick=()=>{
  if(!inspected)return
  const next=inspected
  if(change(next,next.nodes[0]?.id??null)){
    dialog.close();$('.canvas [data-wb-fit]').click()
    status(['流程已导入。可撤销此次更改。','Graph imported. This edit can be undone.'])
  }
}
btn('export').onclick=()=>{
  if(!apply())return
  try{
    const text=exportGraph(history.graph)
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
    const a=element('a')
    a.download='decode-'+slot+'.json';a.href=url
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch{status(['流程过大或结构无效。','The graph is too large or invalid.'],'error')}
}
all('[data-close]').forEach(item=>item.onclick=()=>item.closest('dialog')!.close())
btn('cases').onclick=()=>{
  const trial=task()
  if(!trial)return
  const list=$('[data-tests]')
  list.replaceChildren()
  trial.cases.forEach(test=>{
    const holder=element('div')
    holder.append(element('strong',tr(test.label)),
      element('code',Object.entries(test.feeds).map(([k,v])=>k+' = '+(v||'[]')).join('   /   ')),
      element('code','→  '+test.expected.map(v=>pretty(v)).join('   /   ')))
    list.append(holder)
  })
  $<HTMLDialogElement>('#details').showModal()
}
btn('hint').onclick=()=>{hint=hint%6+1;mission()}
btn('lang').onclick=()=>{
  const wasDirty=dirty(),text=input.value
  lang=lang==='zh'?'en':'zh'
  labels();persistPref();tabs();palette();paint()
  if(wasDirty){input.value=text;btn('apply').disabled=false}
}
btn('run').onclick=()=>execute(false)
btn('check').onclick=()=>execute(true)
btn('stop').onclick=()=>{stop();status(['已停止执行。','Run cancelled.'])}
btn('undo').onclick=()=>{
  if(dirty()){inspect();btn('undo').disabled=!history.past.length;return}
  replace(undo(history))
}
btn('redo').onclick=()=>replace(redo(history))
btn('clear').onclick=()=>change({nodes:[],edges:[],outputs:[]},null)
btn('reset').onclick=()=>{if(change(initial(),initial().nodes[0]!.id))$('.canvas [data-wb-fit]').click()}
btn('delete').onclick=()=>{if(picked)change(drop(history.graph,picked),null)}
btn('promote').onclick=()=>{
  if(picked)change({...history.graph,outputs:[picked,...history.graph.outputs.filter(id=>id!==picked)]})
}
filter.oninput=palette
input.oninput=()=>{btn('apply').disabled=!dirty();btn('undo').disabled=!history.past.length&&!dirty()}
$('.edit').onsubmit=e=>{e.preventDefault();apply()}
labels()
switchTo(slot)
