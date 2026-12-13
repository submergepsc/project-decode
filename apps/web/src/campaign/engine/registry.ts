import { createPuzzleRegistry } from '@decode/puzzle-sdk'
import type { PuzzleModule } from '@decode/puzzle-sdk'
import type { Device, Pair } from '../device'
import type { Route } from './run'

type Meta = PuzzleModule<string,string,null>['meta']
const profiles: readonly Meta['profile'][] = [
  [3,3,3,4,2,4,4,0], [4,3,5,5,4,5,4,0], [1,1,4,2,4,3,3,0], [2,1,3,2,1,2,2,0],
  [2,2,5,3,3,4,3,0], [2,2,3,3,3,3,3,0], [2,1,2,2,2,2,2,0], [3,2,4,4,2,3,3,1],
  [1,2,4,2,3,2,3,0], [3,3,3,4,3,4,3,0], [3,2,4,4,3,3,3,0], [2,2,4,4,2,4,2,1],
  [3,3,5,3,4,5,3,0], [3,3,4,4,4,4,4,0], [3,4,5,4,3,6,4,7],
  [3,2,5,4,4,4,3,0], [2,2,4,4,3,4,4,0], [2,3,5,4,4,4,3,0], [3,3,5,5,4,4,3,0],
  [3,2,5,5,4,4,5,0], [2,3,5,4,4,4,3,0], [3,2,5,4,4,3,5,0], [4,4,6,5,5,6,5,0],
  [2,2,5,4,4,3,5,0], [4,5,7,6,5,6,5,7],
  [3,3,4,5,3,4,4,0], [2,2,3,4,2,3,4,0], [3,3,4,4,4,4,5,0], [3,3,5,4,4,4,4,0],
  [4,5,6,6,5,6,5,0], [3,3,5,5,5,4,4,0], [3,2,4,5,4,4,4,0], [3,3,5,4,4,4,3,0],
  [4,3,6,6,5,5,6,0], [4,5,7,6,5,6,5,8],
  [5,6,7,7,5,7,5,9], [6,5,8,6,7,7,6,0], [6,6,7,6,8,8,7,0],
  [7,7,9,7,8,9,7,0], [7,8,9,9,7,9,8,0],
]
function text(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 32768) throw new Error('INVALID_DRAFT')
  return raw
}
export function register(devices: readonly Device[], route: Route) {
  const registry = createPuzzleRegistry()
  const ids = route.tiers.flat()
  if (new Set(ids).size !== ids.length || ids.length !== devices.length ||
      route.story.length !== route.tiers.length ||
      route.story.some((id,i)=>!route.tiers[i]!.includes(id)) ||
      devices.some(d=>!ids.includes(d.id))) throw new Error('INVALID_CHAPTER_ROUTE')
  for (const d of devices) {
    if (d.hints.length !== 6 || d.check(d.initial) === true || d.check(d.solution) !== true) {
      throw new Error('Invalid puzzle contract: ' + d.id)
    }
    const meta: Meta = {
      id:d.id, type:route.sector + '.' + d.id, title:{zh:d.title[0],en:d.title[1]},
      difficulty:d.difficulty as Meta['difficulty'], profile:profiles[Number(d.id.slice(1))-1]!,
      required:route.story.includes(d.id), ruleArchiveIds:['rules.' + d.id], knowledgeIds:[], solutionPolicy:'any',
    }
    registry.register<string,string,null>({
      meta,
      parseParams(raw) { if (raw !== null) throw new Error('FIXED_PUZZLE'); return null },
      initialize: () => d.initial, parseState:text, parseAction:text,
      reduce: (_state,action) => ({state:action,cost:{}}),
      validate(_initial,state,answer) {
        if (answer.kind !== 'state' || answer.value !== state) return {ok:false,code:'STALE',feedbackKey:'stale'}
        const checked = d.check(state)
        return checked === true ? {ok:true,code:'OK',feedbackKey:'ok'}
          : {ok:false,code:'INCOMPLETE',feedbackKey:d.id+'.feedback',args:{zh:checked[0],en:checked[1]}}
      },
    })
  }
  // Each submit is a single transaction over the visible arrangement. Draft
  // history lives outside the session; seeking it never triggers settlement.
  function verify(id: string, draft: string): true | Pair {
    const session = registry.createInstance(id,{instanceId:'local.'+id,seed:20261212,params:null})
    const action = session.dispatchAction(draft)
    if (!action.ok) return ['设备拒绝了这次操作。','The device rejected this action.']
    const {validation} = session.submitAnswer({kind:'state',value:draft})
    return validation.ok ? true : [String(validation.args?.zh),String(validation.args?.en)]
  }
  return { verify, meta:registry.get }
}
