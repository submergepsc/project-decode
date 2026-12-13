import { links } from '../types.ts'
import type { Graph, Group, Pair, Pin, Relation, Result, Wire } from '../types.ts'

const xMax=3000, yMax=2400
// Three cards fit the compact desktop board, leaving a full label between them.
const columns=3, rows=8, left=24, top=24, stepX=240, stepY=154
const cardWidth=150, cardHeight=96
const maxNodes=80, maxEdges=800
type Failure=Extract<Result<never>,{ok:false}>
type Code='FORMAT'|'LIMIT'|'ARCHIVE_ID'|'UNAVAILABLE'|'DUP_NODE'|'MISSING_NODE'|'ENDPOINT'|'SELF_LINK'|'DUP_LINK'|'DUP_EDGE_ID'|'RELATION'

const explanations:Record<Code,Pair>={
  FORMAT:['图谱记录格式不正确。','The evidence graph has an invalid record.'],
  LIMIT:['当前图谱超过容量上限。','This evidence graph exceeds its size limit.'],
  ARCHIVE_ID:['档案编号格式不正确。','An archive identifier is not valid.'],
  UNAVAILABLE:['只能加入已取得的档案。','Only acquired archives can be added.'],
  DUP_NODE:['同一份档案不能出现两次。','Each archive may appear only once.'],
  MISSING_NODE:['图谱缺少一份已取得的档案。','An acquired archive is missing from the graph.'],
  ENDPOINT:['连线的两端都必须是图谱中的档案。','Both endpoints must be archives on this graph.'],
  SELF_LINK:['不能将档案连到自身。','An archive cannot be linked to itself.'],
  DUP_LINK:['已存在方向与类型完全相同的连线。','A link with the same direction and type already exists.'],
  DUP_EDGE_ID:['图谱有重复的连线编号。','The graph contains a duplicate link identifier.'],
  RELATION:['此关系类型不可用。','This relationship type is unavailable.'],
}

const fail=(code:Code):Failure=>({ok:false,code,message:explanations[code]})
const ok=<T>(value:T):Result<T>=>({ok:true,value})

function archiveId(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=64
    && /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._-]/.test(value)
}

function wireId(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=160
    && /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._:~-]/.test(value)
}

function relation(value:unknown):value is Relation {
  return links.some(type=>type===value)
}

function groupValue(value:unknown):value is Group { return value===0||value===1||value===2||value===3 }
function coordinate(value:unknown,max:number):value is number {
  return typeof value==='number' && Number.isInteger(value) && value>=0 && value<=max
}

function exactRecord(value:unknown,fields:readonly string[]):value is Record<string,unknown> {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false
  const prototype:unknown=Object.getPrototypeOf(value)
  if (prototype!==Object.prototype && prototype!==null) return false
  const keys=Reflect.ownKeys(value)
  if (keys.length!==fields.length) return false
  return fields.every(field=>{
    const property=Object.getOwnPropertyDescriptor(value,field)
    return Boolean(property?.enumerable && 'value' in property)
  })
}

function acquiredIds(ids:readonly string[]):Result<Set<string>> {
  if (!Array.isArray(ids) || ids.length>maxNodes) return fail('LIMIT')
  const set=new Set<string>()
  for (const id of ids) {
    if (!archiveId(id)) return fail('ARCHIVE_ID')
    set.add(id)
  }
  return ok(set)
}

const identity=(from:string,to:string,type:Relation)=>from+'~'+type+'~'+to

export function validate(raw:unknown,ids:readonly string[]):Result<Graph> {
  const allowed=acquiredIds(ids)
  if (!allowed.ok) return allowed
  if (!exactRecord(raw,['nodes','edges']) || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return fail('FORMAT')
  if (raw.nodes.length>maxNodes || raw.edges.length>maxEdges) return fail('LIMIT')
  const nodes:Pin[]=[]
  const found=new Set<string>()
  for (const node of raw.nodes as unknown[]) {
    if (!exactRecord(node,['id','x','y','group'])) return fail('FORMAT')
    if (!archiveId(node.id)) return fail('ARCHIVE_ID')
    if (!allowed.value.has(node.id)) return fail('UNAVAILABLE')
    if (found.has(node.id)) return fail('DUP_NODE')
    if (!coordinate(node.x,xMax) || !coordinate(node.y,yMax) || !groupValue(node.group)) return fail('FORMAT')
    found.add(node.id)
    nodes.push({id:node.id,x:node.x===0?0:node.x,y:node.y===0?0:node.y,group:node.group===0?0:node.group})
  }
  if (found.size!==allowed.value.size) return fail('MISSING_NODE')

  const edges:Wire[]=[]
  const edgeIds=new Set<string>(), keys=new Set<string>()
  for (const wire of raw.edges as unknown[]) {
    if (!exactRecord(wire,['id','from','to','type']) || !wireId(wire.id)) return fail('FORMAT')
    if (!archiveId(wire.from) || !archiveId(wire.to) || !found.has(wire.from) || !found.has(wire.to)) return fail('ENDPOINT')
    if (wire.from===wire.to) return fail('SELF_LINK')
    if (!relation(wire.type)) return fail('RELATION')
    const key=identity(wire.from,wire.to,wire.type)
    if (keys.has(key)) return fail('DUP_LINK')
    if (edgeIds.has(wire.id)) return fail('DUP_EDGE_ID')
    edgeIds.add(wire.id)
    keys.add(key)
    edges.push({id:wire.id,from:wire.from,to:wire.to,type:wire.type})
  }
  return ok({nodes,edges})
}

export function add(g:Graph,from:string,to:string,type:Relation):Result<Graph> {
  if (!relation(type)) return fail('RELATION')
  if (!archiveId(from) || !archiveId(to) || !g.nodes.some(node=>node.id===from) || !g.nodes.some(node=>node.id===to)) {
    return fail('ENDPOINT')
  }
  if (from===to) return fail('SELF_LINK')
  if (g.edges.some(edge=>edge.from===from && edge.to===to && edge.type===type)) return fail('DUP_LINK')
  if (g.edges.length>=maxEdges) return fail('LIMIT')
  const prefix=identity(from,to,type)
  const ids=new Set(g.edges.map(edge=>edge.id))
  let id=prefix, sequence=1
  while(ids.has(id))id=prefix+'~'+sequence++
  return ok({nodes:g.nodes,edges:[...g.edges,{id,from,to,type}]})
}

export function remove(g:Graph,edgeId:string):Graph {
  if (!wireId(edgeId) || !g.edges.some(edge=>edge.id===edgeId)) return g
  return {nodes:g.nodes,edges:g.edges.filter(edge=>edge.id!==edgeId)}
}

function updatePin(g:Graph,id:string,update:(pin:Pin)=>Pin):Graph {
  const index=g.nodes.findIndex(pin=>pin.id===id)
  if (index<0) return g
  const old=g.nodes[index]!
  const pin=update(old)
  if (pin===old) return g
  const nodes=g.nodes.slice()
  nodes[index]=pin
  return {nodes,edges:g.edges}
}

export function move(g:Graph,id:string,x:number,y:number):Graph {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return g
  const a=Math.min(xMax,Math.max(0,Math.round(x)))
  const b=Math.min(yMax,Math.max(0,Math.round(y)))
  return updatePin(g,id,pin=>pin.x===a && pin.y===b ? pin : {...pin,x:a,y:b})
}

export function group(g:Graph,id:string,value:Group):Graph {
  if (!groupValue(value)) return g
  return updatePin(g,id,pin=>pin.group===value ? pin : {...pin,group:value})
}

function slot(index:number):{x:number;y:number} {
  const block=Math.floor(index/(columns*rows))
  return {x:left+(block*columns+index%columns)*stepX,y:top+Math.floor(index/columns)%rows*stepY}
}

export function arrange(g:Graph):Graph {
  const rank=new Map(g.nodes.slice().sort((a,b)=>a.group-b.group).map((pin,index)=>[pin.id,index]))
  let changed=false
  const nodes=g.nodes.map(pin=>{
    const pos=slot(rank.get(pin.id)!)
    if (pin.x===pos.x && pin.y===pos.y) return pin
    changed=true
    return {...pin,...pos}
  })
  return changed?{nodes,edges:g.edges}:g
}

// Existing cards keep the player's chosen positions. Try standard slots
// first, then pack at card size if a hand-arranged board fills those slots.
function freeSpot(nodes:readonly Pin[]):{x:number;y:number} {
  const open=(x:number,y:number) => !nodes.some(pin=>
    Math.abs(pin.x-x)<cardWidth && Math.abs(pin.y-y)<cardHeight)
  for(let i=0;i<maxNodes;i++){
    const pos=slot(i)
    if(open(pos.x,pos.y))return pos
  }
  for(let y=top;y+cardHeight<=yMax;y+=cardHeight)
    for(let x=left;x+cardWidth<=xMax;x+=cardWidth)
      if(open(x,y))return {x,y}
  // With at most 79 existing cards there are more candidates than occupied
  // slots even when each card overlaps four candidates.
  throw new RangeError('EVIDENCE_LAYOUT_LIMIT')
}

export function extend(g:Graph,ids:readonly string[]):Graph {
  const incoming=acquiredIds(ids)
  if (!incoming.ok) throw new RangeError(incoming.code)
  const seen=new Set(g.nodes.map(pin=>pin.id))
  const missing=[...incoming.value].filter(id=>!seen.has(id))
  if(!missing.length)return g
  if(g.nodes.length+missing.length>maxNodes)throw new RangeError('LIMIT')
  const nodes=g.nodes.slice()
  for(const id of missing)nodes.push({id,...freeSpot(nodes),group:0})
  return {nodes,edges:g.edges}
}

export function create(ids:readonly string[]):Graph {
  return extend({nodes:[],edges:[]},ids)
}
