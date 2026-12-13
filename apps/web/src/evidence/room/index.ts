import type { Archive,Graph,Lang,Pair,Relation,Sector } from '../types.ts'
import { relations } from '../types.ts'
import { search } from '../archive/index.ts'
export type Filter={query:string;sector?:Sector;category:string}
export const groupLabel=(group:number,lang:Lang)=>group===0?(lang==='zh'?'未分组':'No group'):
   (lang==='zh'?'组 ':'Group ')+'ABC'[group-1]
export const sectorLabels:Record<Sector,Pair>={
  demo:['独立演练','Practice'],r01:['R01 数字废墟','R01 Digital Ruins'],r02:['R02 机械都市','R02 Mechanical City'],
  r03:['R03 科研禁区','R03 Research Lab'],r04:['R04 零号空间','R04 Zero Space'],
}
// Only nodes already present in the verified history can reach search, canvas or report.
export function visible(graph:Graph,available:readonly Archive[],filter:Filter){
  const eligible = new Set(graph.nodes.filter(n=>!filter.category||String(n.group)===filter.category).map(n=>n.id))
  const archives=search(available.filter(a=>eligible.has(a.id)),filter.query,filter.sector)
  const ids=new Set(archives.map(row=>row.id))
  const view:Graph={
    nodes:graph.nodes.filter(n=>ids.has(n.id)),
    edges:graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)),
  }
  return {archives,graph:view}
}
export function linkText(from:Archive,to:Archive,kind:Relation,lang:Lang){
  const i=lang==='zh'?0:1
  return from.id+' '+from.title[i]+'  →  '+relations[kind][i]+'  →  '+to.id+' '+to.title[i]
}
export function report(graph:Graph,available:readonly Archive[],title:string,lang:Lang){
  const deck=visible(graph,available,{query:'',category:''}).archives
  const lookup=new Map(deck.map(a=>[a.id,a]))
  const output=[title,lang==='zh'?'玩家推测（未判定对错）':'Player hypotheses (not assessed)','']
  for(const wire of graph.edges){
    const left=lookup.get(wire.from),right=lookup.get(wire.to)
    if(left&&right)output.push(linkText(left,right,wire.type,lang))
  }
  return output.join('\n')+'\n'
}
