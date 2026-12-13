export type Pair=readonly [string,string]
export type Lang='zh'|'en'
export type Sector='demo'|'r01'|'r02'|'r03'|'r04'
export type Slot='demo'|'case'
export interface Archive {id:string; sector:Sector; title:Pair; description:Pair; tags:readonly string[]}
export const links=['related','cause','reference','depends','unknown'] as const
export type Relation=typeof links[number]
export const relations:Record<Relation,Pair>={
 related:['相关','Related'],cause:['导致','Causes'],reference:['引用','References'],depends:['依赖','Depends on'],unknown:['待定','Unclear'],
}
export type Group=0|1|2|3
export interface Pin {id:string;x:number;y:number;group:Group}
export interface Wire {id:string;from:string;to:string;type:Relation}
export interface Graph {nodes:Pin[];edges:Wire[]}
export type Result<T>={ok:true;value:T}|{ok:false;code:string;message:Pair}
export interface CanvasProps {
  graph:Graph; archives:readonly Archive[]; selected:string|null; lang:Lang; type:Relation
  select:(id:string)=>void; move:(id:string,x:number,y:number)=>void
  connect:(from:string,to:string)=>void; remove:(edgeId:string)=>void
}
// bridge/index.ts: parseChapter(raw:string):Result<{sector:Sector;archives:Archive[]}>,
// catalog():readonly Archive[] (trusted internal lookup for previously awarded IDs, not exposed to player).
// Archive id = P01...P40 for real chapters; D01..D05 in demo. No answer leakage.
// tests/evidence/chapters.cjs exports async chapters(browser) => {r01:Buffer,r02:Buffer,r03:Buffer,r04:Buffer}
// archive/index.ts: sample:readonly Archive[], synopsis:Pair, search(rows:readonly Archive[],query:string,sector?:Sector):Archive[],
// downloadText(item:Archive,lang:Lang):string
// graph/index.ts: create(ids:readonly string[]):Graph; validate(raw:unknown,ids:readonly string[]):Result<Graph> (all nodes exactly once);
// add(g:Graph,from:string,to:string,type:Relation):Result<Graph>; remove(g:Graph,edgeId:string):Graph;
// move(g:Graph,id:string,x:number,y:number):Graph; group(g:Graph,id:string,value:Group):Graph;
// arrange(g:Graph):Graph; extend(g:Graph,ids:readonly string[]):Graph (only add missing IDs; preserve positions).
// Integer x 0..3000, y 0..2400; 150x96 cards start in 3-column blocks, leaving space for link labels.
// session/index.ts: interface History {past:Graph[];graph:Graph;future:Graph[]};
// open(slot:Slot,allowedIds:readonly string[]):History (demo=all sample, case=only previously acquired subset);
// commit(h:History,next:Graph):History; undo(h:History):History; redo(h:History):History;
// acquire(h:History,ids:readonly string[]):History (union all new awarded IDs and preserve existing links; reset undo chain if needed);
// save(slot:Slot,h:History):boolean; storageStatus(slot:Slot):'new'|'saved'|'memory'|'corrupt'.
// canvas/index.ts: mountCanvas(host:HTMLElement,props:CanvasProps) => {update(next:CanvasProps):void;destroy():void}
// canvas gets only visible graph nodes + edges; import canvas/style.css inside component. Provide tests/evidence/canvas.cjs helpers.
