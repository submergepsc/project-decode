type Pair = readonly [zh: string, en: string]
type Verdict = true | Pair

export const switchNodes = ['A','B','C','D','E','F','G','H'] as const
export type SwitchNode = (typeof switchNodes)[number]
type Color = 0 | 1
export type Wire = readonly [from: SwitchNode, to: SwitchNode]
export const switchWires: readonly Wire[] = [
  ['A','C'], ['A','E'], ['B','D'], ['B','F'], ['C','E'], ['C','G'],
  ['D','G'], ['D','H'], ['E','G'], ['F','H'],
]
export const switchInitial = '00000000'
export const switchGoal = '11010101'
export const switchLimit = 3
export type Shot = Readonly<{ node: SwitchNode; color: Color }>

export function downstream(start: SwitchNode): ReadonlySet<SwitchNode> {
  const seen = new Set<SwitchNode>([start])
  const pending = [start]
  for (let head = 0; head < pending.length; head++) {
    for (const [from, to] of switchWires) {
      if (from !== pending[head] || seen.has(to)) continue
      seen.add(to)
      pending.push(to)
    }
  }
  return seen
}

export function readSwitch(draft: string): { color: string; shots: readonly Shot[] } | null {
  if (draft.length > switchLimit * 2 || draft.length % 2 !== 0 || /[^A-H01]/.test(draft)
    || !/^(?:[A-H][01])*$/.test(draft)) return null
  let color = switchInitial
  const shots: Shot[] = []
  for (let i = 0; i < draft.length; i += 2) {
    const node = draft[i] as SwitchNode
    const bit = Number(draft[i + 1]) as Color
    const visited = downstream(node)
    color = switchNodes.map((candidate, index) => visited.has(candidate) ? bit : color[index]).join('')
    shots.push({ node, color: bit })
  }
  return { color, shots }
}

function checkSwitch(draft: string): Verdict {
  const state = readSwitch(draft)
  if (!state) return ['脉冲记录无效，最多发射三次。', 'The pulse sequence is invalid. At most three pulses are allowed.']
  return state.color === switchGoal ? true
    : ['尚有节点与目标颜色不符。注意：后发脉冲会覆盖先前颜色。', 'Some nodes still differ. A later pulse overwrites earlier colors.']
}

export const energyBudget = 9
export const energyNodes = ['S','A','B','C','D','E','F','G'] as const
export type EnergyNode = (typeof energyNodes)[number]
export type Conduit = readonly [from: EnergyNode, to: EnergyNode, cost: number]
export const energyWires: readonly Conduit[] = [
  ['S','A',2], ['S','B',3], ['A','C',4], ['A','D',1], ['B','D',2], ['B','E',2],
  ['C','F',1], ['C','G',5], ['D','E',2], ['D','F',3], ['D','G',8],
  ['E','F',2], ['E','G',6], ['F','G',2],
]
export const energyRelays = ['C','E'] as const
type Route = { readonly path: readonly EnergyNode[]; readonly cost: number; readonly relay: boolean }

export function readRoute(draft: string): Route | null {
  if (draft.length > energyNodes.length || !/^S[A-G]*$/.test(draft) || /[^A-GS]/.test(draft)) return null
  const path = Array.from(draft) as EnergyNode[]
  let cost = 0
  for (let i = 1; i < path.length; i++) {
    const edge = energyWires.find(([from, to]) => from === path[i - 1] && to === path[i])
    if (!edge) return null
    cost += edge[2]
  }
  return { path, cost, relay: energyRelays.some(node => path.includes(node)) }
}

function checkEnergy(draft: string): Verdict {
  const route = readRoute(draft)
  if (!route) return ['路径包含未连接的节点。', 'The draft contains a nonexistent conduit.']
  if (route.path.at(-1) !== 'G') return ['供电路线还没有抵达 G。', 'The cable route has not reached G.']
  if (route.cost > energyBudget) return ['超出 9 EU 预算，试着避开昂贵的直连。', 'Over the 9 EU limit. Try avoiding expensive direct links.']
  if (!route.relay) return ['必须先经过至少一个供电中继 C 或 E。', 'The route must visit at least one power relay: C or E.']
  return true
}

export const rotationGoal = '123456789'
export const rotationZones = ['a','b','c','d'] as const
export type RotationZone = (typeof rotationZones)[number]
export const rotationSquares = {
  a: [0,1,4,3], b: [1,2,5,4], c: [3,4,7,6], d: [4,5,8,7],
} as const
export const rotationLimit = 128

export function rotateTiles(board: string, zone: RotationZone, clockwise: boolean): string {
  const cells = [...board]
  const ring = rotationSquares[zone]
  for (const [index, old] of ring.entries()) {
    cells[ring[(index + (clockwise ? 1 : 3)) % 4]!] = board[old]!
  }
  return cells.join('')
}

const scramble = 'adbc'
export const rotationStart = Array.from(scramble).reduce((board, zone) =>
  rotateTiles(board, zone as RotationZone, true), rotationGoal)

export function readRotation(draft: string): string | null {
  if (draft.length > rotationLimit || /[^a-dA-D]/.test(draft)) return null
  return Array.from(draft).reduce((board, step) => rotateTiles(board, step.toLowerCase() as RotationZone, step === step.toLowerCase()), rotationStart)
}

function checkRotation(draft: string): Verdict {
  const board = readRotation(draft)
  if (!board) return ['无效的旋转日志；请撤回或重置。', 'The rotation log is invalid. Undo or reset to recover.']
  return board === rotationGoal ? true : ['还有编号不在目标插槽。', 'Some numbered tiles are still off their target slots.']
}

export const gridRules = {
  P18: { initial: '', solution: 'A1B1C0', check: checkSwitch },
  P21: { initial: 'S', solution: 'SACFG', check: checkEnergy },
  P24: { initial: '', solution: 'CBDA', check: checkRotation },
}
