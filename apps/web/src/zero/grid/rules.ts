type Pair = readonly [zh: string, en: string]

export const size = 5
export const cells = size * size
export const initialBoard = ['00011','01100','10111','11011','11010'].join('')
export const rows = [[1,1],[1,1],[1],[1,1],[2]] as const
export const columns = [[1,1],[1],[1],[2,1],[1,1]] as const
export const witness = [4,6,9,15,16,17] as const
export const alternateWitness = [0,1,3,4,5,8,13,21] as const
export const emptyPlan = '?'.repeat(cells)
export const emptyMask = '0'.repeat(cells)
const boardPattern = /^[01]{25}$/
const planPattern = /^[?01]{25}$/

export function affected(index: number): readonly number[] {
  if (!Number.isInteger(index) || index < 0 || index >= cells) return []
  const r = Math.floor(index/size), c = index%size
  return Array.from({length:cells},(_,i)=>i).filter(i =>
    Math.abs(Math.floor(i/size)-r) + Math.abs(i%size-c) <= 1)
}

const crosses = Array.from({length:cells},(_,i)=>affected(i))
const bit = (i: number) => 1 << i
const asMask = (board: string) => [...board].reduce((mask,value,i)=>value==='1' ? mask|bit(i) : mask,0)
const asBoard = (mask: number) => Array.from({length:cells},(_,i)=>mask&bit(i) ? '1' : '0').join('')
const crossMasks = crosses.map(cross=>cross.reduce((mask,i)=>mask|bit(i),0))

export function targetAfter(presses: string): string | null {
  if (presses.length !== cells || !boardPattern.test(presses)) return null
  let state = asMask(initialBoard)
  for (const [index,value] of [...presses].entries()) {
    if (value === '1') state ^= crossMasks[index]!
  }
  return asBoard(state)
}

export function runs(line: string): readonly number[] {
  return line.split('0').filter(Boolean).map(group=>group.length)
}

const equal = (a: readonly number[],b: readonly number[]) =>
  a.length === b.length && a.every((value,i)=>value===b[i])

export type ClueState = 'open' | 'match' | 'mismatch'
function compare(line: string,target: readonly number[]): ClueState {
  return line.includes('?') ? 'open' : equal(runs(line),target) ? 'match' : 'mismatch'
}
export function clueMatches(board: string): { rows: readonly ClueState[]; columns: readonly ClueState[] } {
  if (board.length !== cells || !planPattern.test(board)) return { rows: rows.map(()=> 'open'), columns: columns.map(()=> 'open') }
  return {
    rows: rows.map((clue,r)=>compare(board.slice(r*size,(r+1)*size),clue)),
    columns: columns.map((clue,c)=>compare(Array.from({length:size},(_,r)=>board[r*size+c]).join(''),clue)),
  }
}

// Eliminate 25-bit flip vectors over GF(2). This is a planner/readout only;
// the submission validator reconstructs the live board from actual flip parity.
const basis = Array<number>(cells).fill(0)
for (let column of crossMasks) {
  for (let i=0; i<cells && column; i++) {
    if (!(column&bit(i))) continue
    const pivot = basis[i]!
    if (pivot) column ^= pivot
    else { basis[i] = column; break }
  }
}

export function reachableBoard(board: string): boolean {
  if (board.length !== cells || !boardPattern.test(board)) return false
  let difference = asMask(initialBoard)^asMask(board)
  for (let i=0; i<cells && difference; i++) {
    if (!(difference&bit(i))) continue
    const pivot = basis[i]!
    if (!pivot) return false
    difference ^= pivot
  }
  return difference === 0
}

type LoomDraft = Readonly<{ presses: string; notes: string; board: string }>
export function readLoom(draft: string): LoomDraft | null {
  if (draft.length !== cells*2+1 || draft[cells] !== '|') return null
  const presses = draft.slice(0,cells)
  const notes = draft.slice(cells+1)
  const board = targetAfter(presses)
  return board !== null && planPattern.test(notes) ? { presses,notes,board } : null
}

export const fromPresses = (indices: readonly number[]) =>
  asBoard(indices.reduce((mask,index)=>affected(index).length ? mask^bit(index) : mask,0))

function checkLoom(draft: string): true | Pair {
  const state = readLoom(draft)
  if (!state) return ['操作记录无效，请重置面板。','Invalid flip record. Reset the console.']
  const comparison = clueMatches(state.board)
  const incorrectRows = comparison.rows.flatMap((match,i)=>match==='match'?[]:[String(i+1)])
  const incorrectColumns = comparison.columns.flatMap((match,i)=>match==='match'?[]:[String.fromCharCode(65+i)])
  if (!incorrectRows.length && !incorrectColumns.length) return true
  const zh = [incorrectRows.length ? '行 '+incorrectRows.join('、') : '',incorrectColumns.length ? '列 '+incorrectColumns.join('、') : ''].filter(Boolean)
  const en = [incorrectRows.length ? 'rows '+incorrectRows.join(', ') : '',incorrectColumns.length ? 'columns '+incorrectColumns.join(', ') : ''].filter(Boolean)
  return ['实际翻转盘仍有游程不符：'+zh.join('；')+'。','Live board runs do not match: '+en.join('; ')+'.']
}

const solutionMask = fromPresses(witness)
export const loomRule = {
  initial: emptyMask+'|'+emptyPlan,
  solution: solutionMask+'|'+emptyPlan,
  assistDraft: (draft: string) => solutionMask+'|'+(readLoom(draft)?.notes ?? emptyPlan),
  check: checkLoom,
}
