import type { Pair } from '../../campaign/device'

type Check = true | Pair
export type Result<T> = { ok: true; state: T } | { ok: false; issue: Pair }
const fail = (zh: string, en: string): { ok: false; issue: Pair } => ({ ok: false, issue: [zh, en] })
const pass = <T,>(state: T): Result<T> => ({ ok: true, state })
const corrupted = () => fail('操作日志格式无效。请重置后再试。', 'The action log is invalid. Reset and try again.')
const bank = (slot: number): 0 | 1 => slot < 6 ? 0 : 1
export const address = (slot: number) => (bank(slot) === 0 ? 'A' : 'B') + slot % 6
const addressValid = (i: number) => Number.isInteger(i) && i >= 0 && i < 12

function replay<T>(draft: string, initial: T, step: (state: T, op: string) => Result<T>): Result<T> {
  if (draft.length > 4096) return corrupted()
  let state = initial
  for (const op of draft === '' ? [] : draft.split(';')) {
    const next = step(state, op)
    if (!next.ok) return next
    state = next.state
  }
  return pass(state)
}

export const heapInitial = ''
export const heapSolution = 'G;M1>0;M6>7;P0@2;P1@9;P2@1;P3@6'
export const pageBanks = [0, 1, 0, 1] as const
export const pageParity = [0, 1, 1, 0] as const
const blocks = [null, 'A', null, 'SYS', null, 'B', 'C', null, 'I/O', null, 'D', null] as const
type Block = NonNullable<typeof blocks[number]>
export interface HeapState { mode: 'block' | 'paged'; slots: readonly (Block | null)[]; pages: readonly (number | null)[] }
export const fixedBlock = (id: Block | null) => id === 'SYS' || id === 'I/O'
export const emptyHeap = (): HeapState => ({ mode: 'block', slots: [...blocks], pages: [null, null, null, null] })

export function heapStep(state: HeapState, op: string): Result<HeapState> {
  if (op === 'G' || op === 'X') return pass({ ...state, mode: op === 'G' ? 'paged' : 'block' })
  const remap = /^P([0-3])@(0|[1-9][0-9]?)$/.exec(op)
  if (remap) {
    if (state.mode !== 'paged') return fail('请先选择分页模式。', 'Select paged mode first.')
    const page = Number(remap[1])
    const to = Number(remap[2])
    if (!addressValid(to) || bank(to) !== pageBanks[page] || to % 2 !== pageParity[page]) {
      return fail('物理地址不符合此页的区号与奇偶线。', 'This address does not match the page’s bank and address parity.')
    }
    if (state.slots[to] !== null || state.pages.some((place, id) => place === to && id !== page)) {
      return fail('目标地址已被区块或另一个页占用。', 'A block or another page already occupies this address.')
    }
    return pass({ ...state, pages: state.pages.map((place, id) => id === page ? to : place) })
  }
  const unmap = /^U([0-3])$/.exec(op)
  if (unmap) return pass({ ...state, pages: state.pages.map((place, id) => id === Number(unmap[1]) ? null : place) })
  const move = /^M(0|[1-9][0-9]?)>(0|[1-9][0-9]?)$/.exec(op)
  if (!move) return corrupted()
  const from = Number(move[1])
  const to = Number(move[2])
  if (!addressValid(from) || !addressValid(to)) return corrupted()
  const block = state.slots[from]
  if (!block || fixedBlock(block)) return fail('只能搬移非锁定的常驻区块。', 'Only unlocked resident blocks can move.')
  if (bank(from) !== bank(to)) return fail('区块不能搬到另一个物理区。', 'A resident block cannot move to another bank.')
  if (state.slots[to] !== null || state.pages.includes(to)) return fail('搬移目标必须空闲。', 'The relocation address must be free.')
  const slots = [...state.slots]
  slots[from] = null
  slots[to] = block
  return pass({ ...state, slots })
}

export const readHeap = (draft: string) => replay(draft, emptyHeap(), heapStep)

export function longestHeapRun(state: HeapState): number {
  let longest = 0, run = 0
  for (let i = 0; i < 12; i++) {
    if (i === 6) run = 0
    run = state.slots[i] === null && !state.pages.includes(i) ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  return longest
}

export function checkHeap(draft: string): Check {
  const replayed = readHeap(draft)
  if (!replayed.ok) return replayed.issue
  const state = replayed.state
  if (state.mode === 'block') return ['单区没有四连格。这台仪器可以通过分页读取交错地址。', 'No bank can provide four contiguous slots. The unit can read interleaved pages instead.']
  return state.pages.every(at => at !== null) || ['四页尚未全部映射。', 'The four pages are not all mapped yet.']
}

export const stackInitial = ''
export const stackSolution = 'I;I;L;I;I;R;L;I;I;L;R;R'
export const cargo = ['A', 'B', 'C', 'D', 'E', 'F'] as const
export const dockOrders = { L: ['B', 'C', 'F'], R: ['D', 'E', 'A'] } as const
type Cargo = typeof cargo[number]
export interface StackState { next: number; stack: readonly Cargo[]; L: number; R: number }
export const emptyStack = (): StackState => ({ next: 0, stack: [], L: 0, R: 0 })

export function stackStep(state: StackState, op: string): Result<StackState> {
  if (op === 'I') {
    const item = cargo[state.next]
    if (!item) return fail('进货轨已空。', 'The intake track is empty.')
    if (state.stack.length >= 3) return fail('只有三层货架，先从栈顶出货。', 'Only three rack levels are available. Unload from the top first.')
    return pass({ ...state, next: state.next + 1, stack: [...state.stack, item] })
  }
  if (op !== 'L' && op !== 'R') return corrupted()
  const top = state.stack.at(-1)
  const target = dockOrders[op][state[op]]
  if (!top) return fail('货架为空，无法出货。', 'The stack is empty; nothing can ship.')
  if (!target) return fail('此出口已完成。', 'This dock is already complete.')
  if (target !== top) return fail('只能把栈顶货物交给正在等待该货物的出口。', 'Only the top crate can ship, and that dock must be waiting for it.')
  return pass({ ...state, [op]: state[op] + 1, stack: state.stack.slice(0, -1) })
}

export const readStack = (draft: string) => replay(draft, emptyStack(), stackStep)
export function checkStack(draft: string): Check {
  const read = readStack(draft)
  if (!read.ok) return read.issue
  return (read.state.L === 3 && read.state.R === 3 && read.state.next === 6 && read.state.stack.length === 0) ||
    ['请完成 A、B 两处出货单。', 'Finish both dock orders.']
}

export const lineInitial = ''
export const lineSolution = 'EAF;EBM;T;EDF;ECM;T;EEF;EFM;T;EGF;T'
export type Lane = 'F' | 'M'
export type Job = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'
export const jobs: readonly { id: Job; machine: Lane | '*'; needs: readonly Job[]; name: Pair }[] = [
  { id: 'A', machine: 'F', needs: [], name: ['预热', 'Heat'] },
  { id: 'B', machine: '*', needs: [], name: ['装夹', 'Clamp'] },
  { id: 'C', machine: 'M', needs: ['B'], name: ['校准', 'Calibrate'] },
  { id: 'D', machine: '*', needs: ['A', 'B'], name: ['退火', 'Anneal'] },
  { id: 'E', machine: 'F', needs: ['C'], name: ['钻孔', 'Drill'] },
  { id: 'F', machine: 'M', needs: ['D'], name: ['修边', 'Trim'] },
  { id: 'G', machine: '*', needs: ['E', 'F'], name: ['封装', 'Pack'] },
]
export interface LineState { queues: Readonly<Record<Lane, readonly Job[]>>; done: readonly Job[]; cycle: number;
  history: readonly Readonly<Partial<Record<Lane, Job>>>[] }
export const emptyLine = (): LineState => ({ queues: { F: [], M: [] }, done: [], cycle: 0, history: [] })

export function readyJob(queue: readonly Job[], done: readonly Job[]): Job | undefined {
  const front = queue[0]
  return front && jobs.find(job => job.id === front)?.needs.every(id => done.includes(id)) ? front : undefined
}

export function lineStep(state: LineState, op: string): Result<LineState> {
  if (state.cycle >= 4) return fail('四个周期已用完。撤销或重置可以重新安排。', 'All four cycles are used. Undo or reset to try another schedule.')
  if (op === 'T') {
    const forge = readyJob(state.queues.F, state.done)
    const mill = readyJob(state.queues.M, state.done)
    if (!forge && !mill) return fail('两个队首都不可执行。检查上游依赖或撤销排队。', 'Neither queue head can run. Check dependencies or undo a dispatch.')
    return pass({
      queues: { F: forge ? state.queues.F.slice(1) : state.queues.F, M: mill ? state.queues.M.slice(1) : state.queues.M },
      done: [...state.done, ...[forge, mill].filter((value): value is Job => value !== undefined)],
      cycle: state.cycle + 1,
      history: [...state.history, { F: forge, M: mill }],
    })
  }
  const match = /^E([A-G])([FM])$/.exec(op)
  if (!match) return corrupted()
  const job = jobs.find(item => item.id === match[1])
  const lane = match[2] === 'F' ? 'F' : 'M'
  if (!job) return corrupted()
  if (job.machine !== '*' && job.machine !== lane) return fail('该工位不能加工此工件。', 'That station cannot process this job.')
  if (state.queues[lane].length >= 2) return fail('该缓冲区已满，最多放两件。', 'This buffer is full. It holds at most two jobs.')
  if (state.done.includes(job.id) || state.queues.F.includes(job.id) || state.queues.M.includes(job.id)) {
    return fail('这件工件已经排队或加工完毕。', 'This job is already queued or finished.')
  }
  return pass({ ...state, queues: { ...state.queues, [lane]: [...state.queues[lane], job.id] } })
}

export const readLine = (draft: string) => replay(draft, emptyLine(), lineStep)
export function checkLine(draft: string): Check {
  const read = readLine(draft)
  if (!read.ok) return read.issue
  return read.state.done.length === 7 ||
    ['需在四个周期内完成全部七件。', 'All seven jobs must finish within four cycles.']
}
