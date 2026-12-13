import { rng } from '../random.ts'
import type { Engine, Pair } from '../types.ts'
import { cells, dark, isWinning, parseLights, simulate, solveLights } from './matrix.ts'
import type { LightsBoard } from './matrix.ts'

const sealLayouts = [
  [0,1],[3,4],[20,21],[23,24],[11,17],[2,14],[15,20],[3,22],
] as const
const reserve = [0,2,6,8,12,16,18,22,24]

export function readSpec(spec: string): LightsBoard | null {
  if (spec.length > 150) return null
  try { return parseLights(JSON.parse(spec)) } catch { return null }
}

export function readMoves(draft: string, board: LightsBoard): number[] | null {
  if (draft.length !== cells || /[^01]/.test(draft) || board.sealed.some(cell=>draft[cell]!=='0')) return null
  return [...draft].flatMap((mark,i)=>mark==='1'?[i]:[])
}

export function writeMoves(moves: readonly number[]): string {
  const pressed = new Set<number>()
  for (const move of moves) {
    if (pressed.has(move)) pressed.delete(move)
    else pressed.add(move)
  }
  return Array.from({length:cells},(_,i)=>pressed.has(i)?'1':'0').join('')
}

function generate(seed: number): string {
  const random = rng(seed)
  // The open array retains the two null directions; the restricted variants
  // each disable two switches which annihilate those directions.
  const sealed: readonly number[] = seed % 2 ? sealLayouts[Math.floor(random()*sealLayouts.length)]! : []
  const blank = { start:dark,sealed }
  const available = Array.from({length:cells},(_,i)=>i).filter(i=>!sealed.includes(i))
  for (let attempt=0; attempt<32; attempt++) {
    const moves = available.filter(()=>random()<0.34)
    const start = simulate(blank,moves)!
    const lit = [...start].filter(cell=>cell==='1').length
    if (lit<8 || lit>19) continue
    const board = { start,sealed }
    if (solveLights(board).shortest.length >= 5) return JSON.stringify(board)
  }
  // The fallback is a known legal scramble, tested against all seal layouts.
  return JSON.stringify({ start:simulate(blank,reserve.filter(i=>!sealed.includes(i)))!,sealed })
}

function check(spec: string,draft: string): true | Pair {
  const board = readSpec(spec)
  const moves = board && readMoves(draft,board)
  if (!board || moves===null) {
    return ['翻转记录无效，不能操作封闭的开关。','Invalid flip record. Sealed switches cannot be pressed.']
  }
  if (isWinning(board,moves)) return true
  const lit = simulate(board,moves)!.split('1').length-1
  return ['还有 '+lit+' 盏灯亮着。',lit===1?'One light is still on.':lit+' lights are still on.']
}

export const engine: Engine = {
  id:'lights',
  generate,
  initial:()=>dark,
  isDraft:(spec,draft)=>{
    const board = readSpec(spec)
    return !!board && readMoves(draft,board)!==null
  },
  check,
  solve:(spec,expired)=>{
    if (expired()) return { status:'TIMEOUT',witnesses:[] }
    const board = readSpec(spec)
    if (!board) return { status:'UNSAT',witnesses:[] }
    const solution = solveLights(board)
    if (expired()) return { status:'TIMEOUT',witnesses:[] }
    return { status:solution.status,witnesses:solution.witnesses.map(writeMoves) }
  },
}
