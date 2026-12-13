import { ops } from '../ops/index.ts'
import { parseGraph,validateDraft,graphLimits } from '../graph/index.ts'
import type { Edge, Graph, Operation, Result, Value, Pair } from '../types.ts'
import { OperationError } from '../ops/values.ts'

export const starter:Graph={
  nodes:[
    {id:'n1',type:'bytes',x:55,y:108,param:'103,103,86,71,34,43,121'},
    {id:'n2',type:'ascii',x:276,y:108,param:''},
    {id:'n3',type:'output',x:497,y:108,param:''},
  ],
  edges:[ {fromNode:'n1',fromPort:'out',toNode:'n2',toPort:'in'},
          {fromNode:'n2',fromPort:'out',toNode:'n3',toPort:'in'} ],
  outputs:['n3'],
}
export function drop(g:Graph,id:string):Graph {
  return {nodes:g.nodes.filter(n=>n.id!==id), edges:g.edges.filter(e=>e.fromNode!==id&&e.toNode!==id),
    outputs:g.outputs.filter(o=>o!==id)}
}
export function unlink(g:Graph,e:Edge):Graph {
  return {...g,edges:g.edges.filter(other=>other.toNode!==e.toNode||other.toPort!==e.toPort)}
}
export function place(g:Graph,op:Operation):Graph {
  let i=1
  while(g.nodes.some(n=>n.id==='n'+i))i++
  const id='n'+i
  // Keep the first few cards in the initial viewport and avoid existing cards.
  let x=0,y=0,placed=false
  for(const columns of [4,17]){
    for(let row=0;row<14&&!placed;row++)for(let col=0;col<columns;col++){
      x=16+col*177;y=14+row*150
      if(g.nodes.every(n=>Math.abs(n.x-x)>=150 || Math.abs(n.y-y)>=136)){placed=true;break}
    }
    if(placed)break
  }
  return {...g,nodes:[...g.nodes,{id,type:op.id,x,y,param:op.defaultParam??''}],
    outputs:op.id==='output'?[...g.outputs,id]:g.outputs}
}

export function checkDraft(candidate:Result<Graph>):Result<Graph> {
  if(!candidate.ok)return candidate
  const graph=candidate.value
  for(const node of graph.nodes){
    const op=ops[node.type]!
    if(node.type==='output'&&!graph.outputs.includes(node.id))return {
      ok:false,code:'OUTPUT',node:node.id,message:['输出端缺少编号。','An output terminal is missing from the outputs list.']}
    if(op.defaultParam===undefined)continue
    // Parameterized nodes are sources or byte operators with a well-defined empty input.
    try { op.run(op.inputs.length?{in:[]}: {},node.param) }
    catch(e){return {ok:false,code:'PARAM',node:node.id,
      message:e instanceof OperationError?e.messagePair:['参数错误。','Invalid parameter.']}}
  }
  return candidate
}
export const readDraft=(text:string)=>checkDraft(parseGraph(text))
export const examine=(graph:Graph)=>checkDraft(validateDraft(graph))
export function pretty(value:Value,max=220){
  const text=typeof value==='string'?(value===''?'""':value):JSON.stringify(value)
  return text.length>max?text.slice(0,max)+'…':text
}

export const tooLarge:Pair=['JSON 文件超出限制。','This JSON file is too large.']
export const maxFile=graphLimits.textBytes
