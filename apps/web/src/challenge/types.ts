export type Pair = readonly [string,string]
export type Lang = 'zh'|'en'
export type SolveStatus = 'UNIQUE'|'MULTIPLE'|'SAT'|'UNSAT'|'UNKNOWN'|'TIMEOUT'
export type Admission =
  | { ok:true; spec:string; initial:string; solution:string; status:'UNIQUE'|'MULTIPLE'|'SAT' }
  | { ok:false; reason:'INVALID'|'UNSAT'|'UNKNOWN'|'TIMEOUT' }
export interface Engine {
  id:string
  generate(seed:number):string
  initial(spec:string):string
  isDraft(spec:string,draft:string):boolean
  check(spec:string,draft:string):true|Pair
  solve(spec:string,expired:()=>boolean):{status:SolveStatus; witnesses:readonly string[]}
  canonicalize?(spec:string,draft:string):string
}
export interface PanelProps {
  spec:string
  draft:string
  lang:Lang
  disabled:boolean
  setDraft:(value:string)=>void
}
export interface View {
  title:Pair
  goal:Pair
  rules:readonly Pair[]
  hints:(spec:string,solution:string)=>readonly Pair[]
  render:(props:PanelProps)=>HTMLElement
}
