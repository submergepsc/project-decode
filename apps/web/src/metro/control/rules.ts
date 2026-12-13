export type Resources = readonly [cells: number, coolant: number]
export const available: Resources = [1, 1]
export const processes = {
  A: { held: [1, 0], maximum: [2, 1] },
  B: { held: [0, 1], maximum: [1, 3] },
  C: { held: [2, 0], maximum: [4, 1] },
  D: { held: [1, 1], maximum: [2, 2] },
  E: { held: [0, 2], maximum: [3, 4] },
} as const satisfies Record<string, { held: Resources; maximum: Resources }>
export type Process = keyof typeof processes
export const processIds = ['A', 'B', 'C', 'D', 'E'] as const
export const deadlockSolution = 'ADBCE'

export function parseDeadlock(draft: string): Process[] | undefined {
  if (draft.length > 5 || /[^A-E]/.test(draft)) return
  const ids = [...draft] as Process[]
  return new Set(ids).size === ids.length ? ids : undefined
}

export function remaining(process: Process): Resources {
  const { held, maximum } = processes[process]
  return [maximum[0] - held[0], maximum[1] - held[1]]
}

export type DeadlockResult =
  | { ok: true; balance: Resources }
  | { ok: false; issue: 'format' | 'incomplete' }
  | { ok: false; issue: 'blocked'; process: Process; need: Resources; balance: Resources }
export function checkDeadlock(draft: string): DeadlockResult {
  const queue = parseDeadlock(draft)
  if (!queue) return { ok: false, issue: 'format' }
  let balance = available
  for (const process of queue) {
    const need = remaining(process)
    if (need[0] > balance[0] || need[1] > balance[1]) return { ok: false, issue: 'blocked', process, need, balance }
    const { held } = processes[process]
    balance = [balance[0] + held[0], balance[1] + held[1]]
  }
  return queue.length === processIds.length ? { ok: true, balance } : { ok: false, issue: 'incomplete' }
}

export const capacities = { L: 3, R: 5 } as const
export const stationIds = ['S', 'B', 'H', 'C', 'T'] as const
export type Station = typeof stationIds[number]
export type Lane = keyof typeof capacities
export type Step = Readonly<{ station: Station; lane: Lane }>
export const stations = {
  S: { cost: 2 },
  B: { cost: 1 },
  H: { cost: 3 },
  C: { cost: 1 },
  T: { cost: 1 },
} as const satisfies Record<Station, { cost: number }>
export const dependencies = {
  S: [], B: [], H: ['S', 'B'], C: ['S'], T: ['H', 'C'],
} as const satisfies Record<Station, readonly Station[]>
export const relayFrame = '27KH'
export const relayMap = { K: 'L', H: 'R' } as const
export const controlSolution = 'SRBRHLCRTR'

export function parseControl(draft: string): Step[] | undefined {
  if (draft.length > 10 || !/^(?:[SBHCT][LR]){0,5}(?![\s\S])/.test(draft)) return
  const queue = Array.from(draft.matchAll(/([SBHCT])([LR])/g), ([, id, lane]) => ({
    station: id as Station, lane: lane as Lane,
  }))
  return new Set(queue.map(({ station }) => station)).size === queue.length ? queue : undefined
}
export const packControl = (queue: readonly Step[]): string =>
  queue.map(({ station, lane }) => station + lane).join('')

export function busUse(queue: readonly Step[]): Record<Lane, number> {
  const totals = { L: 0, R: 0 }
  for (const { station, lane } of queue) totals[lane] += stations[station].cost
  return totals
}

export type ControlResult =
  | { ok: true }
  | { ok: false; issue: 'format' | 'incomplete' | 'relay' | 'separate' }
  | { ok: false; issue: 'dependency'; station: Station; first: Station }
  | { ok: false; issue: 'budget'; lane: Lane; needed: number; capacity: number }

export function checkControl(draft: string): ControlResult {
  const queue = parseControl(draft)
  if (!queue) return { ok: false, issue: 'format' }
  const seen = new Map<Station, Lane>()
  for (const { station, lane } of queue) {
    for (const first of dependencies[station]) {
      if (!seen.has(first)) return { ok: false, issue: 'dependency', station, first }
    }
    seen.set(station, lane)
  }
  const totals = busUse(queue)
  for (const lane of ['L', 'R'] as const) {
    if (totals[lane] > capacities[lane]) {
      return { ok: false, issue: 'budget', lane, needed: totals[lane], capacity: capacities[lane] }
    }
  }
  const bearing = seen.get('B')
  const hoist = seen.get('H')
  if (bearing && hoist && bearing === hoist) return { ok: false, issue: 'separate' }
  const transmitter = seen.get('T')
  // R01 sends a four-character payload but only its tail is a lane selector.
  const tail = relayFrame.at(-1)
  const transmitterLane = tail === 'K' || tail === 'H' ? relayMap[tail] : undefined
  if (transmitter && transmitter !== transmitterLane) return { ok: false, issue: 'relay' }
  return queue.length === stationIds.length ? { ok: true } : { ok: false, issue: 'incomplete' }
}
