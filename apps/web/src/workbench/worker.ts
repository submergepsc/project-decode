import { runGraph } from './graph/index.ts'
import { trials,checkTrial } from './trials/index.ts'
import type { Graph } from './types.ts'

// No graph code or loaded modules are obtained from imported data.
self.onmessage=({data}:{data:{graph:Graph;trial?:string}})=>{
  const {graph,trial}=data
  const current=runGraph(graph)
  if (!current.ok) {self.postMessage(current);return}
  const task=trials.find(item=>item.id===trial)
  const checks=task?checkTrial(graph,task):undefined
  self.postMessage({ok:true,value:current.value,checks})
}
