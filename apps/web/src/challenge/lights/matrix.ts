// Gameplay replay and algebraic solver deliberately use separate constructions.
export const size = 5
export const cells = size * size
export const dark = '0'.repeat(cells)
const bit = (i: number) => 1 << i

export type LightsBoard = Readonly<{
  start: string
  sealed: readonly number[]
}>

export type LightSolution = Readonly<{
  status: 'UNSAT' | 'UNIQUE' | 'MULTIPLE'
  witnesses: readonly (readonly number[])[]
  shortest: readonly number[]
}>

export const cellName = (cell: number) => String.fromCharCode(65 + cell % size) + (Math.floor(cell / size) + 1)
export const isCell = (cell: unknown): cell is number =>
  typeof cell === 'number' && Number.isInteger(cell) && cell >= 0 && cell < cells

export function parseLights(board: unknown): LightsBoard | null {
  if (!board || typeof board !== 'object' || Array.isArray(board)) return null
  const { start, sealed } = board as Record<string,unknown>
  if (typeof start !== 'string' || start.length !== cells || /[^01]/.test(start) || !Array.isArray(sealed) || sealed.length > 2) return null
  if (![...sealed].every(isCell) || new Set(sealed).size !== sealed.length) return null
  return { start, sealed: [...sealed] }
}

/** The UI and validator replay orthogonal positions, never the solver's matrix. */
export function nearby(cell: number): number[] {
  if (!isCell(cell)) return []
  const cross = [cell]
  if (cell >= size) cross.push(cell-size)
  if (cell%size !== 0) cross.push(cell-1)
  if (cell%size !== size-1) cross.push(cell+1)
  if (cell < cells-size) cross.push(cell+size)
  return cross
}

export function simulate(board: LightsBoard, actions: readonly unknown[]): string | null {
  const state = [...board.start]
  for (const cell of actions) {
    if (!isCell(cell) || board.sealed.includes(cell)) return null
    for (const changed of nearby(cell)) state[changed] = state[changed] === '1' ? '0' : '1'
  }
  return state.join('')
}

export function isWinning(board: LightsBoard, actions: readonly unknown[]): boolean {
  return simulate(board,actions) === dark
}

const odd = (x: number) => {
  let parity = 0
  while (x) { parity ^= 1; x &= x-1 }
  return parity
}

/** Reduced row echelon form over GF(2). For this 25-cell cross matrix, even
 * removing columns cannot increase its two-dimensional nullspace. */
export function solveLights(board: LightsBoard): LightSolution {
  const open = Array.from({ length: cells }, (_,i)=>i).filter(i=>!board.sealed.includes(i))
  const rhs = bit(open.length)
  const coeff = rhs-1
  const rows = Array.from({ length: cells }, (_,cell)=>
    open.reduce((row,press,i)=>{
      const dr = Math.abs(Math.floor(cell/size)-Math.floor(press/size))
      const dc = Math.abs(cell%size-press%size)
      return dr+dc<=1 ? row|bit(i) : row
    },board.start[cell]==='1' ? rhs : 0))
  const pivots: number[] = []
  for (let col = 0; col < open.length; col++) {
    const chosen = rows.findIndex((row,i)=>i>=pivots.length && (row&bit(col))!==0)
    if (chosen < 0) continue
    const r = pivots.length
    const pivot = rows[chosen]!
    rows[chosen] = rows[r]!
    rows[r] = pivot
    for (let i = 0; i < rows.length; i++) {
      if (i!==r && (rows[i]!&bit(col))) rows[i] = rows[i]!^pivot
    }
    pivots.push(col)
  }
  if (rows.some(row=>(row&coeff)===0 && (row&rhs)!==0)) return { status:'UNSAT',witnesses:[],shortest:[] }
  const free = open.flatMap((_,i)=>pivots.includes(i)?[]:[i])
  const witnesses: number[][] = []
  for (let combo = 0; combo < bit(free.length); combo++) {
    const freeMask = free.reduce((mask,i,k)=>combo&bit(k) ? mask|bit(i) : mask,0)
    const complete = pivots.reduce((mask,i,k)=>{
      const equation = rows[k]!
      return (odd(equation&freeMask) ^ Number((equation&rhs)!==0)) ? mask|bit(i) : mask
    },freeMask)
    witnesses.push(open.filter((_,i)=>(complete&bit(i))!==0))
  }
  // Stable ordering makes the canonical teaching hint reproducible.
  witnesses.sort((a,b)=>{
    if (a.length!==b.length) return a.length-b.length
    for (let i=0; i<a.length; i++) if (a[i]!==b[i]) return a[i]!-b[i]!
    return 0
  })
  return { status:witnesses.length===1?'UNIQUE':'MULTIPLE',witnesses,shortest:witnesses[0]! }
}
