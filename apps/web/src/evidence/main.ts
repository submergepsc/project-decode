import type {Archive,Graph,Group,Lang,Pair,Relation,Sector,Slot,Wire} from './types.ts'
import {links,relations} from './types.ts'
import {sample,synopsis,caseTitle,downloadText} from './archive/index.ts'
import {parseChapter,catalog} from './bridge/index.ts'
import {add,remove,group,arrange,move} from './graph/index.ts'
import {commit,save,open,storageStatus,acquire,undo,redo,rememberedIds,storageKeyPrefix,type History} from './session/index.ts'
import {mountCanvas} from './canvas/index.ts'
import {visible,linkText,report,groupLabel,sectorLabels} from './room/index.ts'
import './style.css'

const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
const all=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s))
const btn=(s:string)=>$<HTMLButtonElement>('[data-'+s+']')
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='')=>{
  const node=document.createElement(tag);node.textContent=text;return node
}
const preference='decode.evidence.ui.v1'
const archiveIds=(rows:readonly Archive[])=>rows.map(row=>row.id)
const query=$<HTMLInputElement>('[data-search]')
const chapter=$<HTMLSelectElement>('[data-chapter]')
const category=$<HTMLSelectElement>('[data-group-filter]')
const grouping=$<HTMLSelectElement>('select[data-group]')
const kind=$<HTMLSelectElement>('[data-kind]')
const chooser=$<HTMLInputElement>('[data-files]')
const modal=$<HTMLDialogElement>('#import')
const ledger=$<HTMLDialogElement>('#ledger')
const summary=$('[data-summary]')
const preview=$('[data-preview]')
let lang:Lang='zh',slot:Slot='demo'
try{
  const data=JSON.parse(localStorage.getItem(preference)??'null')
  if(data?.lang==='en')lang='en'
  if(data?.slot==='case')slot='case'
}catch{/* The room also works in memory. */}
const t=(zh:string,en:string)=>lang==='zh'?zh:en
const tr=(p:Pair)=>t(...p)
function restoreCase(){
  const acquired=new Set(rememberedIds('case'))
  return open('case',archiveIds(catalog().filter(row=>acquired.has(row.id))))
}
const book={case:restoreCase(),demo:open('demo',archiveIds(sample))}
const current=()=>book[slot]
const available=()=>slot==='demo'?sample:catalog()
function issued(){
  const ids=new Set(current().graph.nodes.map(n=>n.id))
  return available().filter(a=>ids.has(a.id))
}
const title=()=>slot==='demo'?tr(caseTitle):t('四章档案总览','Campaign archive')
let selected:string|null=null,canvas:ReturnType<typeof mountCanvas>|undefined
let notice:Pair|null=null,code='',epoch=0,staged:string[]=[]
const stale=new Set<Slot>()
const dirty=new Set<Slot>()
function remember(){
  try{localStorage.setItem(preference,JSON.stringify({slot,lang}))}catch{/* optional preference */}
}
function showNotice(text:Pair|null,error=''){
  notice=text;code=error
  const line=$('[data-notice]')
  line.textContent=text?tr(text):t('先选关系类型，再依次点两张卡片的「连线」和「接入」。拖动标题可移动卡片。','Choose a relationship. Click Link on one card, then Link here on another. Drag a card by its title.')
  line.dataset.notice=error||'info'
}
function persist(){
  if(stale.has(slot)||!save(slot,current()))dirty.add(slot)
  else dirty.delete(slot)
}
function storage(){
  const status=storageStatus(slot)
  const label=$('[data-save]')
  label.dataset.save=stale.has(slot)?'stale':dirty.has(slot)?'memory':status
  switch(label.dataset.save){
    case 'stale': label.textContent=t('其他窗口已更新，刷新后继续','Changed in another tab · reload');break
    case 'memory': label.textContent=t('仅本页有效，请下载清单','Memory only · save a list');break
    case 'corrupt':label.textContent=t('关系图损坏，已安全重置','Invalid board · reset');break
    case 'saved':label.textContent=t('已自动保存','Saved locally');break
    default:label.textContent=t('仅保存在本机','Local only')
  }
}
function options(select:HTMLSelectElement,items:[string,string][]){
  const old=select.value
  select.replaceChildren(...items.map(([value,text])=>{const item=el('option',text);item.value=value;return item}))
  if(items.some(([value])=>value===old))select.value=old
}
function labels(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en'
  document.title=t('证据室 · 解码协议','Evidence room · Project Decode')
  all('[data-word]').forEach(node=>node.textContent=tr(node.dataset.word!.split('|') as [string,string]))
  btn('lang').textContent=t('English','中文')
  all('[data-slot]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.slot===slot)))
  $('[data-name]').textContent=title()
  $('[data-sector-title]').textContent=slot==='demo'?'CASE / 00':'CASE / R01 – R04'
  $('[data-synopsis]').textContent=slot==='demo'?tr(synopsis):t(
    '从原章节「本地存档」导出 JSON，再点「导入章节存档」。本页只合并已获得的档案，不改写章节进度。连线只代表你的推测。',
    'Export a JSON backup from a chapter’s Local save panel and read it here. Only earned records are added. This does not change campaign saves. Your links are hypotheses.')
  query.placeholder=t('搜编号、标题或标签','Search ID, title, tags')
  query.setAttribute('aria-label',query.placeholder)
  chapter.setAttribute('aria-label',t('按章节筛选','Filter by chapter'))
  category.setAttribute('aria-label',t('按分组筛选','Filter by group'))
  const groups:[string,string][]=[0,1,2,3].map(i=>[String(i),groupLabel(i,lang)])
  options(grouping,groups)
  options(category,[['',t('所有分组','All groups')],...groups])
  options(kind,links.map(id=>[id,tr(relations[id])]))
  const sectors:Sector[]=['r01','r02','r03','r04']
  options(chapter,[['',t('全部章节','All chapters')],...sectors.map(id=>[id,tr(sectorLabels[id])] as [string,string])])
  chapter.hidden=slot==='demo'
}
function textFile(name:string,content:string){
  const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/plain;charset=utf-8'}))
  const a=el('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),20000)
}
function change(next:History){
  if(stale.has(slot)){storage();return}
  if(next===current())return
  book[slot]=next
  persist();notice=null;code='';paint()
}
const edit=(next:Graph)=>change(commit(current(),next))
function beginLink(from:string,to:string){
  const result=add(current().graph,from,to,kind.value as Relation)
  if(!result.ok){showNotice(result.message,result.code);return}
  selected=to
  edit(result.value)
}
function pick(id:string,center=false){
  selected=id;paint()
  if(center)all('[data-ev-node]').find(item=>item.dataset.evNode===id)?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function details(row?:Archive){
  $('[data-id]').textContent=row?.id??''
  $('[data-title]').textContent=row?tr(row.title):t('没有选中的档案','No record selected')
  $('[data-description]').textContent=row?tr(row.description):
    slot==='case'&&!current().graph.nodes.length?t('导入章节存档后，已获档案会出现在这里。','Read a chapter save to see the records you have earned.'):
    t('清除筛选以显示其他档案。','Clear filters to see other records.')
  const tags=row?.tags.filter(tag=>tag!==row.id&&tag!==row.sector.toUpperCase()&&
    (row.sector!=='demo'||/[\u4e00-\u9fff]/.test(tag)===(lang==='zh')||tag==='E7'))??[]
  $('.tags').replaceChildren(...tags.map(tag=>el('small',tag==='mainline'?t('主线','Mainline'):tag==='optional'?t('支线','Optional'):tag)))
  $('.edit').hidden=btn('download').hidden=!row
  const graph=current().graph
  const pin=graph.nodes.find(n=>n.id===row?.id)
  if(pin)grouping.value=String(pin.group)
  const wires=graph.edges.filter(e=>row&&(e.from===row.id||e.to===row.id))
  $('[data-related]').textContent=String(wires.length)
  const box=$('[data-neighbors]')
  box.replaceChildren()
  if(!wires.length)box.append(el('p',t('暂无关系。可自行推测并连线。','No links yet. Add one to explore a hypothesis.')))
  for(const edge of wires){
    const other=edge.from===row?.id?edge.to:edge.from
    const option=el('button',(edge.from===row?.id?'↗ ':'↙ ')+tr(relations[edge.type])+' · '+other)
    option.dataset.neighbor=other
    option.onclick=()=>{clear();pick(other,true)}
    box.append(option)
  }
}
function paint(){
  const h=current(),g=h.graph
  const filtered=visible(g,available(),{query:query.value,category:category.value,sector:(chapter.value||undefined) as Sector|undefined})
  const rows=filtered.archives
  if(!rows.some(row=>row.id===selected))selected=rows[0]?.id??null
  $('[data-count]').textContent=rows.length+' / '+g.nodes.length
  btn('clear-filter').hidden=!query.value&&!chapter.value&&!category.value
  const shelf=$('.books')
  shelf.replaceChildren()
  for(const row of rows){
    const card=el('button')
    card.dataset.book=row.id
    card.setAttribute('aria-pressed',String(selected===row.id))
    card.append(el('code',row.id),el('span',tr(row.title)))
    if(row.sector!=='demo')card.append(el('small',tr(sectorLabels[row.sector])))
    card.onclick=()=>pick(row.id,true)
    shelf.append(card)
  }
  if(!rows.length)shelf.append(el('p',g.nodes.length?t('无匹配结果','No matches'):t('本案还没有档案。','No records yet.')))
  const props={
    ...filtered,lang,selected,type:kind.value as Relation,
    select:(id:string)=>pick(id),
    move:(id:string,x:number,y:number)=>{ selected=id;edit(move(current().graph,id,x,y)) },
    connect:beginLink,
    remove:(id:string)=>edit(remove(current().graph,id)),
  }
  if(canvas)canvas.update(props)
  else canvas=mountCanvas($('.chart'),props)
  btn('undo').disabled=!h.past.length
  btn('redo').disabled=!h.future.length
  btn('layout').disabled=!g.nodes.length
  btn('ledger').disabled=!g.nodes.length
  storage();details(rows.find(item=>item.id===selected));showNotice(notice,code)
}
function clear(){
  query.value='';category.value='';chapter.value='';notice=null;code=''
}
function switchTo(id:Slot){
  slot=id
  canvas?.destroy();canvas=undefined;selected=null
  clear();labels();remember();paint()
}
function renderLedger(){
  const lookup=new Map(issued().map(a=>[a.id,a]))
  summary.replaceChildren()
  const wires=current().graph.edges
  btn('report').disabled=!wires.length
  if(!wires.length)summary.append(el('p',t('尚未建立关系。','No links yet.')))
  for(const wire of wires){
    const a=lookup.get(wire.from),b=lookup.get(wire.to)
    if(!a||!b)continue
    const line=el('div')
    const button=el('button',t('移除','Remove'))
    button.className='action'
    button.dataset.remove=wire.id
    button.onclick=()=>{edit(remove(current().graph,wire.id));renderLedger()}
    line.append(el('span',linkText(a,b,wire.type,lang)),button)
    summary.append(line)
  }
}
function resetPreview(){
  epoch++;staged=[]
  btn('confirm').disabled=true
  preview.dataset.preview='idle'
  preview.replaceChildren()
}
function reject(message:Pair){
  staged=[];btn('confirm').disabled=true
  preview.dataset.preview='invalid';preview.textContent=tr(message)
}
async function inspectFiles(){
  resetPreview()
  const batch=Array.from(chooser.files??[])
  const ticket=epoch
  if(!batch.length)return
  if(batch.length>4)return reject(['一次最多选择 4 份章节存档。','Choose up to four chapter saves at a time.'])
  preview.textContent=t('正在核对已获档案…','Checking earned records…')
  const known=new Set(book.case.graph.nodes.map(n=>n.id))
  const next=new Set<string>()
  const lines:HTMLElement[]=[]
  try {
    for(const f of batch){
      if(f.size>1024*1024)return reject(['单份存档不得超过 1 MiB。','Each backup must be 1 MiB or smaller.'])
      const raw=await f.text()
      if(epoch!==ticket)return
      const parsed=parseChapter(raw)
      if(!parsed.ok)return reject(parsed.message)
      const {sector,archives}=parsed.value
      lines.push(el('p',tr(sectorLabels[sector])+' · '+(archiveIds(archives).join(', ')||t('暂无已获档案','No records earned'))))
      for(const row of archives)if(!known.has(row.id))next.add(row.id)
    }
    staged=[...next].sort()
    preview.dataset.preview=staged.length?'ready':'unchanged'
    preview.replaceChildren(...lines,el('strong',staged.length?
      t('确认后新增 '+staged.length+' 份档案，保留已有关系。','Add '+staged.length+' new records without changing your links.'):
      t('没有新档案，已保留原图。','No new records. Your board is unchanged.')))
    btn('confirm').disabled=!staged.length||stale.has('case')
  }catch{
    if(ticket===epoch)reject(['无法读取章节存档，未作更改。','Could not read the backup. Nothing changed.'])
  }
}
btn('import').onclick=()=>{resetPreview();chooser.value='';modal.showModal()}
modal.onclose=()=>{chooser.value='';resetPreview()}
chooser.onchange=()=>void inspectFiles()
btn('confirm').onclick=()=>{
  if(!staged.length||stale.has('case'))return
  const updated=acquire(book.case,staged)
  if(updated===book.case)return reject(['未能加入新档案。','Could not add records.'])
  const id=staged[0]!
  book.case=updated
  modal.close()
  switchTo('case');persist();storage();pick(id,true)
}
btn('lang').onclick=()=>{lang=lang==='zh'?'en':'zh';remember();labels();paint()}
all('[data-slot]').forEach(node=>node.onclick=()=>switchTo(node.dataset.slot as Slot))
all('[data-close]').forEach(node=>node.onclick=()=>node.closest('dialog')!.close())
btn('undo').onclick=()=>change(undo(current()))
btn('redo').onclick=()=>change(redo(current()))
btn('layout').onclick=()=>{edit(arrange(current().graph));$('[data-ev-fit]').click()}
btn('clear-filter').onclick=()=>{clear();paint()}
btn('ledger').onclick=()=>{renderLedger();ledger.showModal()}
btn('report').onclick=()=>textFile('Decode-Links-'+slot+'.txt',report(current().graph,issued(),title(),lang))
btn('download').onclick=()=>{
  const item=issued().find(a=>a.id===selected)
  if(item)textFile('Decode-Archive-'+item.id+'.txt',downloadText(item,lang))
}
grouping.onchange=()=>{if(selected)edit(group(current().graph,selected,Number(grouping.value) as Group))}
query.oninput=category.onchange=chapter.onchange=kind.onchange=()=>{notice=null;code='';paint()}
window.addEventListener('storage',e=>{
  for(const key of ['case','demo'] as const)if(e.key===storageKeyPrefix+key){
    stale.add(key)
    if(key===slot)storage()
    if(key==='case')btn('confirm').disabled=true
  }
})
switchTo(slot)
