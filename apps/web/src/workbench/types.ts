// Shared contract for the offline graph bench. No module can execute user code.
export type Pair=readonly [string,string]
export type Lang='zh'|'en'
export type Kind='Text'|'Int'|'BitArray'|'ByteArray'|'Matrix'|'Grid'|'Bool'|'Sequence'
export type Value=string|number|boolean|number[]|number[][]
export interface Port { id:string; type:Kind|'Any'; label:Pair }
export interface Operation {
  id:string
  title:Pair
  help:Pair
  inputs:readonly Port[]
  outputs:readonly Port[]
  // Undefined for nodes without editable parameters. All parameters are textual.
  defaultParam?:string
  baseCost:number
  // Throw Error on invalid parameters/inputs; never eval. One result per output port.
  run:(inputs:Record<string,Value>,param:string)=>Record<string,Value>
}
export interface Block { id:string; type:string; x:number; y:number; param:string }
export interface Edge { fromNode:string; fromPort:string; toNode:string; toPort:string }
export interface Graph { nodes:Block[]; edges:Edge[]; outputs:string[] }
export interface Failure {ok:false; code:string; message:Pair; node?:string}
export type Result<T>={ok:true; value:T}|Failure
export interface Run { values:Record<string,Record<string,Value>>; outputs:Value[]; cost:number; order:string[] }
export interface TrialCase {label:Pair; feeds:Record<string,string>; expected:Value[]}
export interface Trial {
  id:string; title:Pair; goal:Pair; hints:readonly Pair[]
  start:Graph; solution:Graph; cases:readonly TrialCase[]
}
// ops/index.ts exports ops:Record<string,Operation>. IDs/ports:
// bytes,int,text,bits,matrix,grid,sequence,bool are sources, value in param. byte lists "65,66,67".
// reverse(in:ByteArray), ascii(in:ByteArray -> Text), hex(in:ByteArray -> Text),
// unhex(in:Text -> ByteArray), slice(in:ByteArray,param "start:end"),
// xor(in:ByteArray,key:Int), sort(in:ByteArray), filter(in:ByteArray,param ">=65"),
// concat(a:ByteArray,b:ByteArray), checksum(in:ByteArray -> Int), and(a:Bool,b:Bool),
// not(in:Bool), choose(test:Bool,a:ByteArray,b:ByteArray), transpose(in:Matrix),
// queue(in:ByteArray -> head:Int,rest:ByteArray), output(in:Any -> no ports).
// Non-queue ops return 'out' except output returns {}. Use id 'n1','n2',etc for new blocks.
// Graph.outputs lists all 'output' node IDs, in desired order. Their incoming values form run.outputs.
// graph/index.ts: parseGraph(raw:string):Result<Graph>, exportGraph(g:Graph):string,
// connect(g:Graph,edge:Edge):Result<Graph>, validateGraph(g:Graph):Result<string[]>,
// runGraph(g:Graph,feeds?:Record<string,string>):Result<Run>. feeds = override source params by block ID.
// trials/index.ts: trials:readonly Trial[], checkTrial(g:Graph,trial:Trial):Result<number> (count passed on success).
// session/index.ts: open(id:string,initial:Graph):History, commit(history:History,graph:Graph):History,
// undo(history:History):History, redo(history:History):History, save(id:string,history:History):boolean.
// History={past:Graph[],graph:Graph,future:Graph[],solved:boolean} ; ids 'free','t1','t2','t3'.
// canvas/index.ts: mountCanvas(host,props) returns {update(next),destroy()} ; canvas/style.css imported by shell.
// Coordinates x 0..3000 y 0..2000; default board 720x420 visible at 1280; node width 142, height <=126 with 2 inputs.
// Click outputs -> inputs. data-out="n1:out", data-in="n2:in", data-node="n1".
export interface CanvasProps {
  graph:Graph; lang:Lang; selected:string|null; values:Run['values']|null
  select:(id:string)=>void
  move:(id:string,x:number,y:number)=>void
  connect:(edge:Edge)=>void
  remove:(edge:Edge)=>void
}
