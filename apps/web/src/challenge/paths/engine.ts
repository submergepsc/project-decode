import { rng } from '../random.ts'
import type { Engine, Pair, SolveStatus } from '../types.ts'

export const width = 5
const cellCount = width * width
type Tile = 0 | 1 | 2
export interface Board {
  readonly tiles: readonly Tile[]
  readonly start: number
  readonly finish: number
  readonly relayA: number
  readonly relayB: number
  readonly steps: number
}

const invalid: Pair = ['路线记录无效。', 'The route record is invalid.']
const badBoard: Pair = ['该棋盘数据已损坏。', 'This board data is damaged.']
const onBoard = (cell: unknown): cell is number =>
  typeof cell === 'number' && Number.isInteger(cell) && cell >= 0 && cell < cellCount
const row = (cell: number) => Math.floor(cell / width)
const col = (cell: number) => cell % width
export const coordinates = (cell: number): string => String.fromCharCode(65 + col(cell)) + (row(cell) + 1)

export function readBoard(spec: string): Board | null {
  if (spec.length > 256) return null
  try {
    const parsed: unknown = JSON.parse(spec)
    if (!parsed || typeof parsed !== 'object') return null
    const board = parsed as Partial<Board>
    const { tiles, start, finish, relayA, relayB, steps } = board
    if (!Array.isArray(tiles) || tiles.length !== cellCount ||
      ![...tiles].every(tile => tile === 0 || tile === 1 || tile === 2) ||
      !onBoard(start) || !onBoard(finish) || !onBoard(relayA) || !onBoard(relayB) ||
      typeof steps !== 'number' || !Number.isInteger(steps) || steps < 6 || steps > 8) return null
    const markers = [start, finish, relayA, relayB]
    if (new Set(markers).size !== markers.length || markers.some(cell => !tiles[cell])) return null
    return { tiles, start, finish, relayA, relayB, steps }
  } catch {
    return null
  }
}

type Random = () => number
function choose(random: Random, bound: number): number { return Math.floor(random() * bound) }
function shuffle<T>(values: readonly T[], random: Random): T[] {
  const out = [...values]
  for (let i = out.length - 1; i > 0; i--) {
    const j = choose(random, i + 1)
    const hold = out[i]!
    out[i] = out[j]!
    out[j] = hold
  }
  return out
}

// Only the seed drives this bounded construction. The fallback is a valid symmetric
// transform of a mixed-distance route and contains no encoded answer in the spec.
function generate(seed: number): string {
  const random = rng(seed)
  // Diffuse neighboring small seeds before choosing categorical board features.
  for (let i = 0; i < 3; i++) random()
  const steps = 6 + choose(random, 3)
  const directions = [[0,1],[0,-1],[1,0],[-1,0]] as const
  const start = choose(random, cellCount)
  let effort = 220
  function walk(route: readonly number[], jumps: readonly number[], axisChanges: number, previousAxis: number): number[] | undefined {
    if (--effort < 0) return undefined
    if (route.length === steps + 1) {
      return axisChanges >= 3 && jumps.includes(1) && jumps.includes(2) ? [...route] : undefined
    }
    const here = route.at(-1)!
    const options: [next:number, distance:number, axis:number][] = []
    for (const [dy, dx] of directions) for (const distance of [1,2]) {
      const y = row(here) + dy * distance
      const x = col(here) + dx * distance
      const next = y * width + x
      if (y >= 0 && y < width && x >= 0 && x < width && !route.includes(next)) options.push([next, distance, dy ? 1 : 0])
    }
    for (const [next, distance, axis] of shuffle(options, random)) {
      if (effort < 0) return undefined
      const result = walk([...route, next], [...jumps, distance], axisChanges + Number(previousAxis !== -1 && axis !== previousAxis), axis)
      if (result) return result
    }
  }
  let route = walk([start], [], 0, -1)
  if (!route) {
    const spin = choose(random, 4)
    const mirror = random() < 0.5
    route = [0,2,7,17,16,18,13,23,24].slice(0,steps + 1).map(cell => {
      let x = mirror ? width - 1 - col(cell) : col(cell)
      let y = row(cell)
      for (let i = 0; i < spin; i++) [x,y] = [width - 1 - y, x]
      return y * width + x
    })
  }
  const tiles: Tile[] = Array.from({ length: cellCount }, () => random() < 0.56 ? 1 : 2)
  for (const [i, from] of route.slice(0, -1).entries()) {
    const to = route[i + 1]!
    tiles[from] = (Math.abs(row(from) - row(to)) + Math.abs(col(from) - col(to))) as 1 | 2
  }
  const decoys = shuffle(Array.from({ length: cellCount }, (_, i) => i).filter(i => !route!.includes(i)), random)
  for (const cell of decoys.slice(0, 3 + choose(random, 4))) tiles[cell] = 0
  const relayA = route[2 + choose(random, 2)]!
  const relayB = route[steps - 2]!
  return JSON.stringify({ tiles, start: route[0]!, finish: route[steps]!, relayA, relayB, steps } satisfies Board)
}

// Balancing walls are landing constraints; a jump does not occupy intermediate squares.
export function attempt(board: Board, route: readonly number[], target: number): true | Pair {
  if (!onBoard(target)) return invalid
  if (route.length > board.steps) return ['已用完跳数，可撤销再试。', 'No jumps remain. Undo to continue.']
  const here = route.at(-1)
  if (here === undefined || route.includes(target) || here === board.finish || !board.tiles[target]) {
    return ['不能进入阻隔格、重访旧格或离开终点。', 'Do not land on a wall, revisit a tile, or leave the finish.']
  }
  const dx = Math.abs(col(here) - col(target))
  const dy = Math.abs(row(here) - row(target))
  if ((dx !== 0 && dy !== 0) || dx + dy !== board.tiles[here]) {
    return ['方向须横平竖直，距离等于出发格数字。', 'Jump horizontally or vertically by exactly the current tile number.']
  }
  if (target === board.relayB && !route.includes(board.relayA)) return ['先经过 A，再经过 B。', 'Visit A before B.']
  if (target === board.finish && (route.length !== board.steps || !route.includes(board.relayB))) {
    return ['经过两枚中继，并在最后一跳到达终点。', 'Visit both relays and enter the finish on the final jump.']
  }
  return true
}

export function readDraft(board: Board, draft: string): number[] | null {
  if (draft.length > 23) return null
  const route = [board.start]
  for (const field of draft ? draft.split(',') : []) {
    if (!/^(0|[1-9][0-9]?)$/.test(field) || field.trim() !== field) return null
    const target = Number(field)
    if (attempt(board, route, target) !== true) return null
    route.push(target)
  }
  return route
}

function check(spec: string, draft: string): true | Pair {
  const board = readBoard(spec)
  if (!board) return badBoard
  const route = readDraft(board,draft)
  if (!route) return invalid
  return (route.length === board.steps + 1 && route.at(-1) === board.finish && route.includes(board.relayA) && route.includes(board.relayB)) ||
    ['路线尚未完成。', 'The route is not complete.']
}

function solve(spec: string, expired: () => boolean): {status:SolveStatus; witnesses:string[]} {
  if (expired()) return { status:'TIMEOUT', witnesses:[] }
  const b = readBoard(spec)
  if (!b) return { status:'UNKNOWN', witnesses:[] }
  // Search a directed graph of precomputed neighbors, with a bitset and relay stage.
  // This deliberately does not call the draft parser or the move validator.
  const links: number[][] = b.tiles.map((stride, cell) => {
    if (!stride) return []
    const result = []
    if (cell % width >= stride) result.push(cell - stride)
    if (cell % width + stride < width) result.push(cell + stride)
    if (cell >= stride * width) result.push(cell - stride * width)
    if (cell + stride * width < cellCount) result.push(cell + stride * width)
    return result.filter(to => b.tiles[to] !== 0)
  })
  const witnesses: string[] = []
  const moves: number[] = []
  let timedOut = false
  function visit(cell: number, used: number, relayStage: number) {
    if (witnesses.length === 2 || timedOut) return
    if (expired()) { timedOut = true; return }
    if (moves.length === b!.steps) {
      if (cell === b!.finish && relayStage === 2) witnesses.push(moves.join(','))
      return
    }
    for (const next of links[cell]!) {
      const mask = 1 << next
      if (used & mask || (next === b!.relayB && relayStage !== 1)) continue
      if (next === b!.finish && (moves.length + 1 !== b!.steps || relayStage !== 2)) continue
      const progress = next === b!.relayA ? 1 : next === b!.relayB ? 2 : relayStage
      moves.push(next)
      visit(next, used | mask, progress)
      moves.pop()
      if (witnesses.length === 2 || timedOut) break
    }
  }
  visit(b.start, 1 << b.start, 0)
  if (timedOut) return {status:'TIMEOUT', witnesses:[]}
  return {status: witnesses.length === 2 ? 'MULTIPLE' : witnesses.length === 1 ? 'UNIQUE' : 'UNSAT', witnesses}
}

export const engine: Engine = {
  id:'paths', generate, initial:() => '',
  isDraft: (spec,draft) => { const board = readBoard(spec); return Boolean(board && readDraft(board,draft)) },
  check, solve,
};
