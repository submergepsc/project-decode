import type { Pair } from '../../campaign/device'

type Check = true | Pair
export type Read<T> = { ok: true; value: T } | { ok: false; issue: Pair }
const pass = <T,>(value: T): Read<T> => ({ ok: true, value })
const fail = (zh: string, en: string): Read<never> => ({ ok: false, issue: [zh, en] })
const malformed = () => fail('操作记录无效。', 'The action record is invalid.')

export type Input = 'A' | 'B'
export type Lane = 'U' | 'V'
export const factoryInputs = { A: [1, 6, 2], B: [3, 1, 7] } as const
export const factoryTarget = [2, 4, 6, 1, 2, 1] as const
export const factoryBudget = 10
export const factoryInitial = ''
export const factorySolution = 'AU;BU;BV;V;U;AU;AV;U;BU;U;U;V'
export const laneCosts = { U: 1, V: 2 } as const
const capacity = 2

interface Packet { id: string; raw: number; value: number; lane: Lane }
export interface FactoryState {
  readonly cursors: Readonly<Record<Input, number>>
  readonly lanes: Readonly<Record<Lane, readonly Packet[]>>
  readonly output: readonly Packet[]
  readonly spent: number
}
export const emptyFactory = (): FactoryState => ({ cursors: { A: 0, B: 0 }, lanes: { U: [], V: [] }, output: [], spent: 0 })
export const process = (lane: Lane, raw: number): number => lane === 'U' ? (raw + 3) % 8 : raw ^ 3

export function factoryStep(state: FactoryState, action: string): Read<FactoryState> {
  if (action === 'U' || action === 'V') {
    const front = state.lanes[action][0]
    if (!front) return fail('此缓冲队列是空的。', 'This buffer queue is empty.')
    return pass({
      ...state, lanes: { ...state.lanes, [action]: state.lanes[action].slice(1) }, output: [...state.output, front],
    })
  }
  if (action.length !== 2 || !/^[AB][UV]$/.test(action)) return malformed()
  const source: Input = action[0] === 'A' ? 'A' : 'B'
  const lane: Lane = action[1] === 'U' ? 'U' : 'V'
  const cursor = state.cursors[source]
  const raw = factoryInputs[source][cursor]
  if (raw === undefined) return fail('此输入队列已全部送出。', 'This source has dispatched all its packets.')
  if (state.lanes[lane].length >= capacity) return fail('该路缓冲已满，先放行队首。', 'This buffer is full. Release its head packet first.')
  const spent = state.spent + laneCosts[lane]
  if (spent > factoryBudget) return fail('加工会超出总能量预算，须撤销或重排。', 'This processing step exceeds the energy budget. Undo or reschedule.')
  const packet = { id: source + (cursor + 1), raw, value: process(lane, raw), lane }
  return pass({
    ...state, cursors: { ...state.cursors, [source]: cursor + 1 },
    lanes: { ...state.lanes, [lane]: [...state.lanes[lane], packet] }, spent,
  })
}

export function readFactory(draft: string): Read<FactoryState> {
  if (draft.length > 40) return malformed()
  let state = emptyFactory()
  for (const action of draft ? draft.split(';') : []) {
    const next = factoryStep(state, action)
    if (!next.ok) return next
    state = next.value
  }
  return pass(state)
}

export function checkFactory(draft: string): Check {
  const result = readFactory(draft)
  if (!result.ok) return result.issue
  const state = result.value
  if (state.output.length !== factoryTarget.length) return ['必须加工并放行全部六包。', 'Process and release all six packets.']
  return (state.output.every((packet, index) => packet.value === factoryTarget[index]) && state.spent <= factoryBudget) ||
    ['输出值或顺序与目标不符。两路的队首可以交错放行。', 'The output values or order do not match. The two queue heads can interleave.']
}

export const tunnelInitial = ''
export const tunnelSolution = 'QNWLVHFE'
export const tunnelLayers = [['S'], ['K','Q'], ['A','N'], ['W','D'], ['C','L'], ['P','V'], ['R','H'], ['F','J'], ['E']] as const
export type Room = typeof tunnelLayers[number][number]
export type Mark = '(' | ')'
export type Badge = 'A' | 'B'
export type Op = '+' | '^'
type Edge = readonly [to: Room, mark: Mark, badge: Badge, op: Op, arg: number, gate?: 0 | 1]
export const tunnelEdges: Readonly<Record<Room, readonly Edge[]>> = {
  S: [['Q','(','A','+',6], ['K','(','A','^',3]],
  Q: [['A','(','B','+',1], ['N',')','B','+',3]],
  K: [['N',')','A','+',4]],
  A: [['D','(','A','+',6], ['W','(','A','^',3,1]],
  N: [['D','(','A','^',5], ['W','(','A','^',5,0]],
  D: [['L','(','B','^',5], ['C','(','A','+',6]],
  W: [['L','(','B','+',1], ['C','(','B','+',6]],
  L: [['P',')','A','+',4], ['V',')','A','+',4]],
  C: [['P',')','A','^',5], ['V','(','A','^',3]],
  P: [['H','(','A','+',3], ['R',')','A','^',2]],
  V: [['H',')','A','+',3], ['R','(','B','+',7]],
  H: [['F','(','A','^',7], ['J',')','A','+',6]],
  R: [['F','(','A','^',4], ['J',')','A','+',4]],
  F: [['E',')','B','^',5]],
  J: [['E',')','B','^',1]],
  E: [],
}

export interface TunnelState {
  readonly rooms: readonly Room[]
  readonly register: number
  readonly registerTrail: readonly number[]
  readonly word: string
  readonly badges: string
  readonly depth: number
  readonly peak: number
  readonly grammarOK: boolean
  readonly badged: number
  readonly badgeOK: boolean
}
export const tunnelTargetRegister = 3
export const emptyTunnel = (): TunnelState => ({
  rooms: ['S'], register: 3, registerTrail: [3], word: '', badges: '',
  depth: 0, peak: 0, grammarOK: true, badged: 0, badgeOK: true,
})
export const canOpen = (reg: number, gate?: 0 | 1) => gate === undefined || reg % 2 === gate
export const applyRegister = (register: number, op: Op, arg: number) => op === '+' ? (register + arg) % 8 : register ^ arg

export function walkTunnel(state: TunnelState, to: string): Read<TunnelState> {
  const current = state.rooms.at(-1) ?? 'S'
  const edge = tunnelEdges[current].find(candidate => candidate[0] === to)
  if (!edge) return fail('此房间没有通向该点的有向门。', 'There is no directed door to that room.')
  const [room, mark, badge, op, arg, gate] = edge
  if (!canOpen(state.register, gate)) return fail('门锁需要当前寄存器最低位匹配。', 'This door requires the current register’s low bit to match its gate.')
  const register = applyRegister(state.register, op, arg)
  const depth = state.depth + (mark === '(' ? 1 : -1)
  const badged = state.badged + (badge === 'B' ? 1 : 0)
  return pass({
    rooms: [...state.rooms, room], register, registerTrail: [...state.registerTrail, register],
    word: state.word + mark, badges: state.badges + badge, depth, peak: Math.max(state.peak, depth),
    grammarOK: state.grammarOK && depth >= 0, badged,
    badgeOK: state.badgeOK && badged <= 3 && (badge !== 'B' || !state.badges.endsWith('B')),
  })
}

export function readTunnel(draft: string): Read<TunnelState> {
  if (!/^[A-Z]{0,8}$/.test(draft)) return malformed()
  let state = emptyTunnel()
  for (const room of draft) {
    const next = walkTunnel(state, room)
    if (!next.ok) return next
    state = next.value
  }
  return pass(state)
}

export function checkTunnel(draft: string): Check {
  const result = readTunnel(draft)
  if (!result.ok) return result.issue
  const state = result.value
  if (state.rooms.at(-1) !== 'E' || state.rooms.length !== 9) return ['必须沿整条线路抵达 E。', 'Follow the full route to E.']
  if (!state.grammarOK || state.depth !== 0 || state.peak < 2) return ['括号不合法，或从未嵌套到第二层。', 'The bracket string is not balanced, or never nests two levels deep.']
  if (!state.badgeOK || state.badged !== 3 || !state.badges.endsWith('B')) return ['徽标流不被状态机接受：需三个 B、无连续 B 且最后是 B。', 'The badge machine needs three B badges, no adjacent B pair, and B at the end.']
  return state.register === tunnelTargetRegister || ['出口寄存器不等于 011。', 'The register at the exit is not 011.']
}
