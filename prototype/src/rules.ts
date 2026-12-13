export type Bit = 0 | 1
export type Cell = Bit | null
export type Coord = readonly [number, number]

export type Issue =
  | 'incomplete' | 'clue' | 'parity' | 'counts' | 'padding' | 'frame'
  | 'checksum' | 'path' | 'endpoint' | 'steps' | 'move'
  | 'editorEmpty' | 'editorKeys' | 'editorSelect' | 'register' | 'partial'
  | 'lights'

type Result<T> = { ok: true; value: T } | { ok: false; code: Issue }

const success = <T>(value: T): Result<T> => ({ ok: true, value })
const failure = (code: Issue): Result<never> => ({ ok: false, code })

export function cycleCell(cell: Cell): Cell {
  return cell === null ? 1 : cell === 1 ? 0 : null
}

export function sampleLine(cells: readonly Cell[], width: number, line: number, vertical = false): Cell[] {
  return Array.from({ length: width }, (_, offset) =>
    cells[vertical ? offset * width + line : line * width + offset],
  )
}

export function countOnes(cells: readonly Cell[]): number {
  return cells.filter((cell) => cell === 1).length
}

export interface ParityContent {
  clues: Cell[]
  file: string[]
}

export function parseParityContent(raw: unknown): ParityContent {
  if (!raw || typeof raw !== 'object' || !('matrix' in raw) || !('virtualFile' in raw)
    || typeof raw.virtualFile !== 'string' || !raw.virtualFile.trim()
    || !Array.isArray(raw.matrix) || raw.matrix.length !== 8
    || !raw.matrix.every((row: unknown) => Array.isArray(row) && row.length === 8
      && row.every((cell: unknown) => cell === null || cell === 0 || cell === 1))) {
    throw new Error('Invalid P01 data')
  }

  return {
    clues: raw.matrix.flat() as Cell[],
    file: ['RELAY R01 / INTAKE', ...raw.virtualFile.trimEnd().split(/\r?\n/), 'STATUS: ENTRY RECORD'],
  }
}

export function decodeParity(draft: readonly Cell[], clues: readonly Cell[]): Result<string> {
  if (draft.length !== 64 || draft.includes(null)) return failure('incomplete')
  if (clues.some((clue, index) => clue !== null && clue !== draft[index])) return failure('clue')

  for (let index = 0; index < 8; index++) {
    const row = sampleLine(draft, 8, index)
    const col = sampleLine(draft, 8, index, true)
    if (countOnes(row) % 2 || countOnes(col) % 2) return failure('parity')
  }

  const chars = Array.from({ length: 7 }, (_, col) => {
    const data = sampleLine(draft, 8, col, true).slice(0, 7).join('')
    return String.fromCharCode(Number.parseInt(data, 2))
  })
  return success(chars.join(''))
}

export function restoreParity(clues: readonly Cell[]): Cell[] {
  const draft = [...clues]
  for (let row = 0; row < 8; row++) {
    const line = sampleLine(clues, 8, row)
    if (line.filter((cell) => cell === null).length === 1) {
      draft[row * 8 + line.indexOf(null)] = (countOnes(line) % 2) as Bit
    }
  }
  return draft
}

export interface EditorState {
  cursor: number
  selection: number | null
  unnamed: string
  plus: string
}

export function createEditor(file: readonly string[]): EditorState {
  return { cursor: Math.floor(file.length / 2), selection: null, unnamed: '', plus: '' }
}

export function selectedLine(state: EditorState, index: number): boolean {
  if (state.selection === null) return false
  const start = Math.min(state.cursor, state.selection)
  const end = Math.max(state.cursor, state.selection)
  return start <= index && index <= end
}

export function fileText(file: readonly string[]): string {
  return file.join('\n') + '\n'
}

export function runEditor(state: EditorState, input: string, file: readonly string[]): Result<EditorState> {
  if (input.length > 96) return failure('editorKeys')
  const keys = input.replace(/\s/g, '')
  if (!keys) return failure('editorEmpty')

  const draft = { ...state }
  for (let index = 0; index < keys.length;) {
    const key = ['"+y', 'gg', 'G', 'V', 'y'].find((token) => keys.startsWith(token, index))
    if (key === undefined) return failure('editorKeys')
    index += key.length

    if (key === 'gg' || key === 'G') {
      draft.cursor = key === 'gg' ? 0 : file.length - 1
    } else if (key === 'V') {
      draft.selection = draft.selection === null ? draft.cursor : null
    } else {
      if (draft.selection === null) return failure('editorSelect')
      const start = Math.min(draft.cursor, draft.selection)
      const end = Math.max(draft.cursor, draft.selection)
      draft.unnamed = fileText(file.slice(start, end + 1))
      if (key === '"+y') draft.plus = draft.unnamed
      draft.cursor = start
      draft.selection = null
    }
  }
  return success(draft)
}

export function inspectRegister(state: EditorState, file: readonly string[]): Result<string> {
  if (!state.plus) return failure('register')
  if (state.plus !== fileText(file)) return failure('partial')
  return success(state.plus)
}

export interface ProtocolContent {
  rows: number[]
  columns: number[]
  start: Coord
  end: Coord
}

const directions: readonly Coord[] = [
  [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1],
]
const validCoord = (value: unknown): value is Coord =>
  Array.isArray(value) && value.length === 2
    && value.every((item: unknown) => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < 3)

function validTotals(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 6
    && value.every((item: unknown) => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6)
}

export function parseProtocolContent(raw: unknown): ProtocolContent {
  if (!raw || typeof raw !== 'object' || !('rowCounts' in raw) || !('columnCounts' in raw)
    || !('start' in raw) || !('end' in raw)
    || !validTotals(raw.rowCounts) || !validTotals(raw.columnCounts)
    || !validCoord(raw.start) || !validCoord(raw.end)) {
    throw new Error('Invalid P02 data')
  }
  return { rows: raw.rowCounts, columns: raw.columnCounts, start: raw.start, end: raw.end }
}

export function sameCoord(first: Coord, other: Coord): boolean {
  return first[0] === other[0] && first[1] === other[1]
}

function moveCode(origin: Coord, target: Coord): number | undefined {
  const dy = target[0] - origin[0]
  const dx = target[1] - origin[1]
  const distance = Math.max(Math.abs(dy), Math.abs(dx))
  if (distance !== 1 && distance !== 2) return undefined

  const direction = directions.findIndex(([row, col]) => row * distance === dy && col * distance === dx)
  return direction < 0 ? undefined : 2 * direction + distance - 1
}

export function appendMove(path: readonly Coord[], target: Coord): Result<Coord[]> {
  if (path.length >= 6) return failure('steps')
  const origin = path.at(-1)
  if (!origin || !validCoord(target) || moveCode(origin, target) === undefined) return failure('move')
  return success([...path, target])
}

export interface ProtocolSolution {
  board: Bit[]
  frame: string
  path: Coord[]
}

function totalsMatch(board: readonly Cell[], clues: ProtocolContent): boolean {
  return clues.rows.every((total, row) => countOnes(sampleLine(board, 6, row)) === total)
    && clues.columns.every((total, col) => countOnes(sampleLine(board, 6, col, true)) === total)
}

export function checkBoard(board: readonly Cell[], clues: ProtocolContent): Result<ProtocolSolution> {
  if (board.length !== 36 || board.includes(null)) return failure('incomplete')
  if (!totalsMatch(board, clues)) return failure('counts')
  if (board.slice(-4).some((bit) => bit !== 0)) return failure('padding')

  const frame = Array.from({ length: 8 }, (_, index) =>
    Number.parseInt(board.slice(index * 4, index * 4 + 4).join(''), 2),
  )
  if (frame[0] !== 15) return failure('frame')
  const moves = frame.slice(1, 6)
  if (moves.reduce((sum, move) => sum + move, 0) !== 16 * frame[6] + frame[7]) return failure('checksum')

  const path: Coord[] = [clues.start]
  for (const move of moves) {
    const [previousRow, previousCol] = path[path.length - 1]
    const [dy, dx] = directions[Math.floor(move / 2)]
    const distance = 1 + move % 2
    const point: Coord = [previousRow + dy * distance, previousCol + dx * distance]
    if (!validCoord(point)) return failure('path')
    path.push(point)
  }
  if (!sameCoord(path[path.length - 1], clues.end)) return failure('endpoint')

  return success({
    board: [...board] as Bit[],
    frame: frame.map((nibble) => nibble.toString(16).toUpperCase()).join(''),
    path,
  })
}

export function encodePath(path: readonly Coord[], clues: ProtocolContent): Result<Bit[]> {
  if (path.length !== 6) return failure('steps')
  if (!path.every(validCoord) || !sameCoord(path[0], clues.start)) return failure('path')
  const moves = []
  for (let index = 1; index < path.length; index++) {
    const move = moveCode(path[index - 1], path[index])
    if (move === undefined) return failure('move')
    moves.push(move)
  }
  const checksum = moves.reduce((sum, move) => sum + move, 0)
  const frame = [15, ...moves, Math.floor(checksum / 16), checksum % 16]
  const bits = frame.map((nibble) => nibble.toString(2).padStart(4, '0')).join('') + '0000'
  return success(Array.from(bits, (bit) => bit === '1' ? 1 : 0))
}

export function checkPath(path: readonly Coord[], clues: ProtocolContent): Result<ProtocolSolution> {
  const encoded = encodePath(path, clues)
  if (!encoded.ok) return encoded
  if (!sameCoord(path[path.length - 1], clues.end)) return failure('endpoint')
  return checkBoard(encoded.value, clues)
}

export function solveProtocol(clues: ProtocolContent): ProtocolSolution | null {
  const options = clues.rows.map((count, row) =>
    Array.from({ length: 64 }, (_, mask) =>
      Array.from({ length: 6 }, (_, col) => ((mask >> (5 - col)) & 1) as Bit),
    ).filter((bits) => countOnes(bits) === count
      && bits.every((bit, col) => {
        const index = row * 6 + col
        return (index >= 4 || bit === 1) && (index < 32 || bit === 0)
      })),
  )

  function search(board: Bit[], totals: number[], row: number): ProtocolSolution | null {
    if (row === 6) {
      const checked = checkBoard(board, clues)
      return checked.ok ? checked.value : null
    }

    for (const bits of options[row]) {
      const nextTotals = totals.map((total, col) => total + bits[col])
      if (nextTotals.some((total, col) => total > clues.columns[col]
        || total + 5 - row < clues.columns[col])) continue
      const found = search([...board, ...bits], nextTotals, row + 1)
      if (found) return found
    }
    return null
  }

  return search([], Array(6).fill(0), 0)
}

export function parseLightsContent(raw: unknown): Bit[] {
  if (!raw || typeof raw !== 'object' || !('initialState' in raw)
    || !Array.isArray(raw.initialState) || raw.initialState.length !== 3
    || !raw.initialState.every((row: unknown) => typeof row === 'string' && /^[01]{3}$/.test(row))) {
    throw new Error('Invalid P03 data')
  }
  return Array.from(raw.initialState.join(''), (bit) => bit === '1' ? 1 : 0)
}

export function pressLight(board: readonly Bit[], index: number): readonly Bit[] {
  if (board.length !== 9 || !Number.isInteger(index) || index < 0 || index >= 9) return board
  const row = Math.floor(index / 3)
  const col = index % 3

  return board.map((bit, cell) => {
    const distance = Math.abs(row - Math.floor(cell / 3)) + Math.abs(col - cell % 3)
    return distance <= 1 ? bit === 0 ? 1 : 0 : bit
  })
}

export function lightsOut(board: readonly Bit[]): boolean {
  return board.length === 9 && board.every((bit) => bit === 0)
}

export function solveLights(board: readonly Bit[]): number[] | null {
  for (let mask = 0; mask < 512; mask++) {
    const presses = Array.from({ length: 9 }, (_, index) => index).filter((index) => (mask & (1 << index)) !== 0)
    if (lightsOut(presses.reduce<readonly Bit[]>((state, press) => pressLight(state, press), board))) return presses
  }
  return null
}
