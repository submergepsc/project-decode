import type { Completion, Device, Language } from '../device'

export const story = ['P01', 'P04', 'P08', 'P12', 'P15']
export interface Route {
  readonly sector: 'r01' | 'r02' | 'r03' | 'r04'
  readonly story: readonly string[]
  // Each tier names all devices opened by the preceding story checkpoints.
  readonly tiers: readonly (readonly string[])[]
}
export const ruinsRoute: Route = {
  sector:'r01', story, tiers:[
    ['P01','P02','P03'], ['P04'], ['P05','P06','P07','P08'],
    ['P09','P10','P11','P12'], ['P13','P14','P15'],
  ],
}
export const cityRoute: Route = {
  sector:'r02', story:['P16','P20','P25'], tiers:[
    ['P16'], ['P17','P18','P19','P20'], ['P21','P22','P23','P24','P25'],
  ],
}
export const labRoute: Route = {
  sector:'r03', story:['P26','P30','P35'], tiers:[
    ['P26'], ['P27','P28','P29','P30'], ['P31','P32','P33','P34','P35'],
  ],
}
// Only P36 closes the story. The four challenge rooms are independent
// of both the restore sequence and one another, including on a fresh save.
export const zeroRoute: Route = {
  sector:'r04', story:['P36'], tiers:[['P36','P37','P38','P39','P40']],
}
export const fees = [5, 10, 20, 30, 50, 80]
export const historyDepth = 128
export interface Track {
  history: string[]
  cursor: number
  hints: number
  result: Completion | null
  best: Completion | null
  witness: string | null
}
export interface Run {
  version: 1
  lang: Language
  current: string
  cu: number
  tracks: Record<string, Track>
}
export function start(devices: readonly Device[], lang: Language = 'zh', route: Route = ruinsRoute): Run {
  return {
    version: 1, lang, current: route.story[0]!, cu: 1000,
    tracks: Object.fromEntries(devices.map(d => [d.id, {
      history:[d.initial], cursor:0, hints:0, result:null, best:null, witness:null,
    }])),
  }
}
export function unlocked(run: Run, id: string, route: Route = ruinsRoute) {
  // Branches can always be left for later. Only earlier story relays gate a destination.
  const needed = route.tiers.findIndex(group => group.includes(id))
  return needed !== -1 && Object.hasOwn(run.tracks,id) &&
    route.story.slice(0,needed).every(key => !!run.tracks[key]?.best)
}
export function update(run: Run, track: Track): Run {
  return { ...run, tracks: { ...run.tracks, [run.current]:track } }
}
export function unlockHint(run: Run): Run {
  const t = run.tracks[run.current]!
  const price = fees[t.hints]
  if (price === undefined || price > run.cu || t.result) return run
  return update({...run,cu:run.cu-price}, {...t,hints:t.hints+1})
}
export function edit(t: Track, value: string): Track {
  if (t.result || t.history[t.cursor] === value) return t
  const history = [...t.history.slice(0,t.cursor + 1),value].slice(-historyDepth)
  return {...t,history,cursor:history.length-1}
}
export function reset(t: Track, initial: string): Track {
  return { ...t, history:[initial],cursor:0,result:null }
}
export function settle(t: Track, draft: string, result: Completion): Track {
  if (t.result) return t
  const improve = !t.best || t.best === 'assisted' && result === 'solved'
  return { ...edit(t,draft),result, best:improve ? result : t.best, witness:improve ? draft : t.witness }
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (v: unknown,max:number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max
const result = (v: unknown): v is Completion | null => v === null || v === 'solved' || v === 'assisted'
const invalid = (): never => {throw new Error('INVALID_CHAPTER_SAVE')}

export function restore(payload: unknown, devices: readonly Device[], route: Route = ruinsRoute): Run {
  if (!record(payload) || payload.version !== 1 || !record(payload.tracks)
      || Object.keys(payload.tracks).length !== devices.length || !integer(payload.cu,1000)
      || (payload.lang !== 'zh' && payload.lang !== 'en') || typeof payload.current !== 'string') return invalid()
  const run = start(devices, payload.lang, route)
  run.current = payload.current
  run.cu = payload.cu
  for (const d of devices) {
    if (!Object.hasOwn(payload.tracks, d.id)) return invalid()
    const t = payload.tracks[d.id]
    if (!record(t) || !Array.isArray(t.history) || !t.history.length || t.history.length > historyDepth
        || !t.history.every(v => typeof v === 'string' && v.length <= 32768)
        || !integer(t.cursor,t.history.length-1) || !integer(t.hints,6) || !result(t.best) || !result(t.result)
        || (t.witness !== null && (typeof t.witness !== 'string' || t.witness.length > 32768))) return invalid()
    const current = t.history[t.cursor]
    if (t.best ? typeof t.witness !== 'string' || d.check(t.witness) !== true : t.witness !== null) return invalid()
    if (t.result && (!t.best || d.check(current) !== true || (t.result === 'solved' && t.best !== 'solved'))) return invalid()
    if ((t.best === 'assisted' || t.result === 'assisted') && t.hints !== 6) return invalid()
    run.tracks[d.id] = { history:[...t.history], cursor:t.cursor, hints:t.hints, result:t.result,
      best:t.best, witness:t.witness }
  }
  if (!unlocked(run, run.current, route)) return invalid()
  for (const d of devices) {
    const t = run.tracks[d.id]!
    if (!unlocked(run,d.id,route) && (t.best || t.hints || t.history.length !== 1 || t.history[0] !== d.initial)) return invalid()
  }
  return run
}
