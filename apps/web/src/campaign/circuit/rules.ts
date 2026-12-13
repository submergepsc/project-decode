type Pair = readonly [zh: string, en: string]
type Verdict = true | Pair

export const sudokuInitial = '.......1...2.210'
export const sudokuSolution = '0123230110323210'
export const xorSensors = [6, 8] as const
const bitFormat = /^[0-3.]{16}$/

export function sudokuDraft(value: string): string {
  return bitFormat.test(value) && [...sudokuInitial].every((bit, index) =>
    bit === '.' || value[index] === bit) ? value : sudokuInitial
}

export function checkSudoku(value: string): Verdict {
  if (!bitFormat.test(value) || sudokuDraft(value) !== value) return ['原始固定值不能改变。', 'The fixed readings cannot change.']
  if (value.includes('.')) return ['还有未确定的格子。', 'Some tiles are still blank.']
  for (let i = 0; i < 4; i++) {
    const row = value.slice(i * 4, i * 4 + 4)
    const col = [0, 1, 2, 3].map(r => value[r * 4 + i])
    const first = Math.floor(i / 2) * 8 + (i % 2) * 2
    const box = [first, first + 1, first + 4, first + 5].map(index => value[index])
    if (new Set(row).size !== 4 || new Set(col).size !== 4 || new Set(box).size !== 4) {
      return ['有行、列或 2×2 区块重复了读数。', 'A row, column, or 2×2 block repeats a reading.']
    }
  }
  const [left, right] = xorSensors.map(index => Number(value[index]))
  if ((left! ^ right!) !== 1) return ['两枚传感器的异或结果不等于 01。', 'The two sensors do not XOR to 01.']
  return true
}

export const memoryInitial = ''
export const memorySolution = 'B:1;C:6'
export const memoryLength = 12
export const memoryBlocks = [
  { id: 'SYS', at: 0, length: 1, locked: true },
  { id: 'A', at: 2, length: 2, locked: false },
  { id: 'B', at: 7, length: 1, locked: false },
  { id: 'C', at: 9, length: 2, locked: false },
  { id: 'I/O', at: 5, length: 1, locked: true },
] as const
type Block = typeof memoryBlocks[number]
type Slot = Block | null
export type MemoryResult = { ok: true; slots: Slot[] } | { ok: false; message: Pair }
const locked: Pair = ['锁定区不能移动。', 'A locked sector cannot be moved.']
const overlap: Pair = ['目标必须整段空闲，不能覆盖占用区。', 'The entire target span must be free.']
const bounds: Pair = ['该区块会超出内存地址范围。', 'The block would extend beyond memory.']
const badMove: Pair = ['该移动记录不合法。', 'This move record is not valid.']

function initializeMemory(): Slot[] {
  const slots: Slot[] = Array(memoryLength).fill(null)
  for (const block of memoryBlocks) slots.fill(block, block.at, block.at + block.length)
  return slots
}

export function moveBlock(slots: readonly Slot[], id: string, to: number): MemoryResult {
  const block = memoryBlocks.find(candidate => candidate.id === id)
  if (!block) return { ok: false, message: badMove }
  if (block.locked) return { ok: false, message: locked }
  if (slots.length !== memoryLength || !Number.isInteger(to) || to < 0 || to + block.length > memoryLength) {
    return { ok: false, message: bounds }
  }
  if (slots.slice(to, to + block.length).some(entry => entry !== null)) return { ok: false, message: overlap }
  const next = slots.map(entry => entry?.id === id ? null : entry)
  next.fill(block, to, to + block.length)
  return { ok: true, slots: next }
}

export function readMemory(draft: string): MemoryResult {
  let slots = initializeMemory()
  if (draft.length > 3000) return { ok: false, message: badMove }
  for (const move of draft === '' ? [] : draft.split(';')) {
    const parts = /^([A-C]|SYS|I\/O):(0|[1-9][0-9]?)$/.exec(move)
    if (!parts || !parts[1]) return { ok: false, message: badMove }
    const result = moveBlock(slots, parts[1], Number(parts[2]))
    if (!result.ok) return result
    slots = result.slots
  }
  return { ok: true, slots }
}

export function memorySlots(draft: string): Slot[] {
  const loaded = readMemory(draft)
  return loaded.ok ? loaded.slots : initializeMemory()
}

export function longestRun(slots: readonly Slot[]): number {
  let run = 0
  let best = 0
  for (const slot of slots) {
    run = slot === null ? run + 1 : 0
    best = Math.max(run, best)
  }
  return best
}

export function checkMemory(draft: string): Verdict {
  const parsed = readMemory(draft)
  if (!parsed.ok) return parsed.message
  return longestRun(parsed.slots) >= 4 ? true : ['仍未释放至少四个连续地址。', 'Four contiguous addresses are not free yet.']
}

export const cachePages = ['A', 'B', 'C', 'D'] as const
export const cacheAccesses = ['A', 'B', 'A', 'C', 'B', 'C', 'D', 'C'] as const
export const cacheInitial = '........|..'
export const cacheSolution = '00100101|DC'

export function simulateCache(accesses: readonly string[], capacity: number) {
  let order: string[] = []
  let hits = ''
  for (const page of accesses) {
    const hit = order.includes(page)
    hits += hit ? '1' : '0'
    order = order.filter(item => item !== page)
    if (capacity > 0) {
      order.push(page)
      if (order.length > capacity) order.shift()
    }
  }
  return { hits, order }
}

const cacheFormat = /^[01.]{8}\|[ABCD.]{2}$/
export function cacheDraft(draft: string): readonly [marks: string, order: string] {
  return cacheFormat.test(draft) ? [draft.slice(0, 8), draft.slice(-2)] : ['........', '..']
}

export function checkCache(draft: string): Verdict {
  if (!cacheFormat.test(draft)) return ['缓冲区记录格式无效。', 'The cache record is malformed.']
  const [marks, order] = cacheDraft(draft)
  if (draft.includes('.')) return ['请判定八次访问，并填好两个槽位。', 'Mark all eight accesses and fill both slots.']
  if (order[0] === order[1]) return ['同一页不能同时出现在两个槽位。', 'The same page cannot fill both slots.']
  const expected = simulateCache(cacheAccesses, 2)
  if (marks !== expected.hits) return ['至少一次命中/未命中判定不符。', 'At least one hit or miss is incorrect.']
  return order === expected.order.join('') ? true : ['末态页或由旧到新的顺序不符。', 'The final pages or their oldest-first order do not match.']
}

export const knightInitial = '0'
export const knightSolution = '0,7,4,13,24'
export const knightRelays = [7, 13] as const
export const knightTarget = 24
export const knightWidth = 5
const maxKnightMoves = 4
const knightInvalid: Pair = ['路径记录无效。', 'The recorded route is not valid.']
const knightStepError: Pair = ['只能一次走一个马步：横二竖一，或横一竖二。', 'Use one knight move: two by one, or one by two.']
const knightRelayError: Pair = ['先到 C2 激活中继 α，再到 D3 激活 β。', 'Activate relay α at C2 before relay β at D3.']
const knightRepeat: Pair = ['不能重访已走过的节点。', 'This node has already been visited.']

export function knightName(index: number): string {
  return String.fromCharCode(65 + index % knightWidth) + (1 + Math.floor(index / knightWidth))
}

export function isKnightMove(from: number, to: number): boolean {
  const dx = Math.abs(from % knightWidth - to % knightWidth)
  const dy = Math.abs(Math.floor(from / knightWidth) - Math.floor(to / knightWidth))
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1)
}

export function knightIssue(path: readonly number[], next: number): Pair | null {
  const from = path[path.length - 1]
  if (from === undefined || !Number.isInteger(next) || next < 0 || next >= knightWidth ** 2) return knightInvalid
  if (path.length > maxKnightMoves) return ['已到四步上限，可撤销或重置。', 'Four moves used. Undo or reset to revise your route.']
  if (path.includes(next)) return knightRepeat
  if (!isKnightMove(from, next)) return knightStepError
  if (next === knightRelays[1] && !path.includes(knightRelays[0])) return knightRelayError
  return null
}

function readKnight(draft: string): number[] | null {
  if (!/^0(?:,(?:[1-9]|1[0-9]|2[0-4])){0,4}$/.test(draft)) return null
  const path = draft.split(',').map(Number)
  for (let i = 1; i < path.length; i++) {
    if (knightIssue(path.slice(0, i), path[i]!)) return null
  }
  return path
}

export function knightPath(draft: string): number[] {
  return readKnight(draft) ?? [0]
}

export function checkKnight(draft: string): Verdict {
  const path = readKnight(draft)
  if (!path) return knightInvalid
  if (path.length !== maxKnightMoves + 1 || path.at(-1) !== knightTarget) {
    return ['必须恰好四步并停在 E5。', 'Use exactly four moves and end at E5.']
  }
  return knightRelays.every(index => path.includes(index)) ? true : knightRelayError
}
