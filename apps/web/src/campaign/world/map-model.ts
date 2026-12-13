export const worldIds = [
  'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09',
  'P10', 'P11', 'P12', 'P13', 'P14', 'P15',
] as const
export type WorldId = typeof worldIds[number]
export type Point = readonly [x: number, y: number]
export const mapWidth = 1200
export const mapHeight = 660
export const mainLine = ['P01', 'P04', 'P08', 'P12', 'P15'] as const satisfies readonly WorldId[]
export const isMain = (id: WorldId) => mainLine.some(node => node === id)

export const coordinates: Record<WorldId, Point> = {
  P01: [104, 342], P02: [114, 206], P03: [181, 466],
  P04: [307, 264], P05: [300, 140], P06: [350, 380], P07: [383, 501],
  P08: [548, 332], P09: [513, 151], P10: [568, 468], P11: [726, 458],
  P12: [769, 233], P13: [903, 426], P14: [927, 156], P15: [1061, 320],
}

interface Link {
  readonly a: WorldId
  readonly b: WorldId
  readonly points: readonly Point[]
  readonly main: boolean
}

function link(a: WorldId, b: WorldId, turns: readonly Point[], main = false): Link {
  return { a, b, points: [coordinates[a], ...turns, coordinates[b]], main }
}

// The visible conduits are the navigation graph, not separate decoration.
export const links = [
  link('P01', 'P04', [[182, 314], [235, 341], [275, 321], [275, 280]], true),
  link('P04', 'P08', [[386, 224], [480, 271], [480, 300]], true),
  link('P08', 'P12', [[621, 295], [670, 319], [734, 287], [734, 251]], true),
  link('P12', 'P15', [[830, 265], [830, 292], [894, 325], [971, 286], [1015, 295]], true),
  link('P01', 'P02', [[72, 299], [72, 228]]),
  link('P01', 'P03', [[124, 386], [124, 438]]),
  link('P04', 'P05', [[264, 242], [264, 158]]),
  link('P04', 'P06', [[328, 297], [328, 365]]),
  link('P06', 'P07', [[309, 422], [309, 463]]),
  link('P08', 'P09', [[576, 284], [576, 182]]),
  link('P08', 'P10', [[524, 381], [524, 446]]),
  link('P08', 'P11', [[627, 371], [672, 350], [726, 376]]),
  link('P12', 'P14', [[828, 198], [869, 166], [887, 175]]),
  link('P15', 'P13', [[1019, 383], [969, 403], [938, 393]]),
  link('P03', 'P07', [[214, 483], [261, 460], [309, 483]]),
  link('P07', 'P10', [[445, 524], [501, 497], [522, 491]]),
  link('P10', 'P11', [[625, 494], [671, 480]]),
  link('P11', 'P13', [[791, 489], [845, 462]]),
] as const

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function lengthOf(path: readonly Point[]): number {
  let sum = 0
  for (let i = 1; i < path.length; i++) sum += distance(path[i - 1]!, path[i]!)
  return sum
}

export function findRoute(start: WorldId, end: WorldId): readonly Point[] {
  // Dijkstra over a small undirected graph; shortest means drawn path length.
  const pending = new Set(worldIds)
  const best = new Map<WorldId, { length: number; points: Point[] }>([
    [start, { length: 0, points: [coordinates[start]] }],
  ])
  while (pending.size) {
    const index = [...pending].filter(id => best.has(id)).sort((a, b) =>
      best.get(a)!.length - best.get(b)!.length)[0]
    if (!index) break
    const path = best.get(index)!
    if (index === end) return path.points
    pending.delete(index)
    for (const edge of links) {
      const next = edge.a === index ? edge.b : edge.b === index ? edge.a : undefined
      if (next === undefined || !pending.has(next)) continue
      const length = path.length + lengthOf(edge.points)
      if (length >= (best.get(next)?.length ?? Infinity)) continue
      const leg = edge.a === index ? edge.points : [...edge.points].reverse()
      best.set(next, { length, points: [...path.points, ...leg.slice(1)] })
    }
  }
  return []
}

export function pointAt(path: readonly Point[], progress: number): Point | undefined {
  if (!path.length) return undefined
  let remaining = lengthOf(path) * Math.min(1, Math.max(0, progress))
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!]
    const span = distance(a, b)
    if (span !== 0 && remaining <= span) {
      const t = remaining / span
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    remaining -= span
  }
  return path.at(-1)
}

export const polyline = (path: readonly Point[]) => path.map(point => point.join(',')).join(' ')
