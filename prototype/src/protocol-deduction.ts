import type { Cell } from './rules.ts'

type FillForcedCellsResult =
  | { ok: true; cells: Cell[]; count: number }
  | { ok: false; code: 'invalid' | 'conflict' }

const BOARD_SIZE = 6
const CELL_COUNT = BOARD_SIZE * BOARD_SIZE

type ForcedValue = Cell

function isCell(value: unknown): value is Cell {
  return value === 0 || value === 1 || value === null
}

function isTarget(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= BOARD_SIZE
  )
}

/**
 * Classify a line against its target, given its known-black and blank counts.
 * Returns the value to force into every blank (0 = white, 1 = black), null when
 * nothing is forced, or 'conflict' when the line can never satisfy its target.
 */
function forceForLine(known: number, blanks: number, target: number): ForcedValue | 'conflict' {
  if (known > target || known + blanks < target) return 'conflict'
  if (known === target) return 0
  if (known + blanks === target) return 1
  return null
}

interface LineCounts {
  known: number
  blanks: number
}

function countLine(cells: readonly Cell[], indices: readonly number[]): LineCounts {
  let known = 0
  let blanks = 0
  for (const i of indices) {
    const value = cells[i]
    if (value === 1) known++
    else if (value === null) blanks++
  }
  return { known, blanks }
}

const ROW_INDICES: readonly number[][] = Array.from({ length: BOARD_SIZE }, (_, r) =>
  Array.from({ length: BOARD_SIZE }, (_, c) => r * BOARD_SIZE + c),
)

const COLUMN_INDICES: readonly number[][] = Array.from({ length: BOARD_SIZE }, (_, c) =>
  Array.from({ length: BOARD_SIZE }, (_, r) => r * BOARD_SIZE + c),
)

function validate(
  cells: readonly Cell[],
  rows: readonly number[],
  columns: readonly number[],
): boolean {
  if (
    !Array.isArray(cells) ||
    cells.length !== CELL_COUNT ||
    !Array.isArray(rows) ||
    rows.length !== BOARD_SIZE ||
    !Array.isArray(columns) ||
    columns.length !== BOARD_SIZE
  ) {
    return false
  }
  // Iterating an array visits sparse slots as undefined, so a hole fails isCell.
  for (const value of cells) {
    if (!isCell(value)) return false
  }
  for (const value of rows) {
    if (!isTarget(value)) return false
  }
  for (const value of columns) {
    if (!isTarget(value)) return false
  }
  return true
}

export function fillForcedCells(
  cells: readonly Cell[],
  rows: readonly number[],
  columns: readonly number[],
): FillForcedCellsResult {
  if (!validate(cells, rows, columns)) {
    return { ok: false, code: 'invalid' }
  }

  // Decide what each line forces from the original snapshot only.
  const rowForce: ForcedValue[] = new Array<ForcedValue>(BOARD_SIZE).fill(null)
  for (let r = 0; r < BOARD_SIZE; r++) {
    const counts = countLine(cells, ROW_INDICES[r])
    const forced = forceForLine(counts.known, counts.blanks, rows[r])
    if (forced === 'conflict') return { ok: false, code: 'conflict' }
    rowForce[r] = forced
  }

  const columnForce: ForcedValue[] = new Array<ForcedValue>(BOARD_SIZE).fill(null)
  for (let c = 0; c < BOARD_SIZE; c++) {
    const counts = countLine(cells, COLUMN_INDICES[c])
    const forced = forceForLine(counts.known, counts.blanks, columns[c])
    if (forced === 'conflict') return { ok: false, code: 'conflict' }
    columnForce[c] = forced
  }

  // Apply forced marks to the blanks, resolving row vs. column proposals.
  const result: Cell[] = cells.slice()
  let count = 0
  for (let i = 0; i < CELL_COUNT; i++) {
    if (result[i] !== null) continue

    const r = Math.floor(i / BOARD_SIZE)
    const c = i % BOARD_SIZE
    const rowProposal = rowForce[r]
    const columnProposal = columnForce[c]

    if (
      rowProposal !== null &&
      columnProposal !== null &&
      rowProposal !== columnProposal
    ) {
      return { ok: false, code: 'conflict' }
    }

    const proposal = rowProposal ?? columnProposal
    if (proposal !== null) {
      result[i] = proposal
      count++
    }
  }

  // The proposed result must not make any line infeasible.
  for (let r = 0; r < BOARD_SIZE; r++) {
    const counts = countLine(result, ROW_INDICES[r])
    if (forceForLine(counts.known, counts.blanks, rows[r]) === 'conflict') {
      return { ok: false, code: 'conflict' }
    }
  }
  for (let c = 0; c < BOARD_SIZE; c++) {
    const counts = countLine(result, COLUMN_INDICES[c])
    if (forceForLine(counts.known, counts.blanks, columns[c]) === 'conflict') {
      return { ok: false, code: 'conflict' }
    }
  }

  return { ok: true, cells: result, count }
}
