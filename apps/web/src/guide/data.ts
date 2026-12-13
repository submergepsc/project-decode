import type { Pair } from '../campaign/device'
import { r01 } from './r01.ts'
import { r02 } from './r02.ts'
import { r03 } from './r03.ts'
import { r04 } from './r04.ts'

export type Note = { readonly goal:Pair; readonly controls:Pair; readonly pass:Pair; readonly concept:Pair; readonly example:Pair }
export const notes:Readonly<Record<string,Note>>={...r01,...r02,...r03,...r04}

// Teaching gadgets use their own tiny datasets; no route, device state, answer or currency is involved.
export const chain=['X','Y','Z'] as const
export const target=[1,0,0] as const
export const steps=[{index:0,ink:1},{index:1,ink:0}] as const
export function trace(count:number) {
  const lamps=[0,0,0]
  for (const shot of steps.slice(0,count)) lamps.fill(shot.ink,shot.index)
  return lamps
}
export const logs=[
  {from:'08:30',to:'09:00',index:'JUNO',slot:'△'},
  {from:'09:00',to:'09:30',index:'MOSS',slot:'☆'},
]
export const times=['08:59','09:00','09:30'] as const
export const active=(time:string)=>logs.find(row=>row.from<=time && time<row.to)
