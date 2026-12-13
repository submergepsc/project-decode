export const zeroIds = ['P36', 'P37', 'P38', 'P39', 'P40'] as const
export type ZeroId = typeof zeroIds[number]
export type Point = readonly [x: number, y: number]
export const mapWidth = 1200
export const mapHeight = 626
export const mainId: ZeroId = 'P36'
export const isZeroId = (id: string): id is ZeroId => zeroIds.some(node => node === id)
export const coordinates: Record<ZeroId, Point> = {
  P36: [600, 334], P37: [271, 181], P38: [284, 445], P39: [929, 181], P40: [916, 445],
}

interface Link { readonly a: ZeroId; readonly b: ZeroId; readonly points: readonly Point[]; readonly main: boolean }
const link = (a: ZeroId, b: ZeroId, turns: readonly Point[], main = false): Link => (
  { a, b, points: [coordinates[a], ...turns, coordinates[b]], main }
)

// A perimeter loop connects the optional vaults without the main chamber.
export const links = [
  link('P36', 'P37', [[524, 334], [482, 292], [431, 292], [364, 225], [315, 225]], true),
  link('P36', 'P38', [[523, 334], [484, 373], [436, 373], [384, 424], [305, 424]], true),
  link('P36', 'P39', [[676, 334], [718, 292], [769, 292], [836, 225], [885, 225]], true),
  link('P36', 'P40', [[677, 334], [716, 373], [764, 373], [816, 424], [895, 424]], true),
  link('P37', 'P38', [[219, 181], [177, 223], [177, 388], [234, 445]]),
  link('P39', 'P40', [[981, 181], [1023, 223], [1023, 388], [966, 445]]),
  link('P37', 'P39', [[331, 121], [869, 121]]),
  link('P38', 'P40', [[359, 520], [841, 520]]),
] as const

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const lengthOf = (path: readonly Point[]) => path.slice(1).reduce((sum,p,i) => sum + distance(path[i]!, p), 0)
export const polyline = (path: readonly Point[]) => path.map(point => point.join(',')).join(' ')

export function findRoute(start: ZeroId, end: ZeroId, canPass: (id: ZeroId) => boolean = () => true): readonly Point[] {
  if (!canPass(start) || !canPass(end)) return []
  const pending = new Set(zeroIds.filter(canPass))
  const best = new Map<ZeroId, { length: number; points: Point[] }>([
    [start, { length: 0, points: [coordinates[start]] }],
  ])
  while (pending.size) {
    const next = [...pending].filter(id => best.has(id)).sort((a, b) => best.get(a)!.length - best.get(b)!.length)[0]
    if (!next) break
    const path = best.get(next)!
    if (next === end) return path.points
    pending.delete(next)
    for (const edge of links) {
      const candidate = edge.a === next ? edge.b : edge.b === next ? edge.a : undefined
      if (!candidate || !pending.has(candidate)) continue
      const length = path.length + lengthOf(edge.points)
      if (length >= (best.get(candidate)?.length ?? Infinity)) continue
      const leg = edge.a === next ? edge.points : [...edge.points].reverse()
      best.set(candidate, { length, points: [...path.points, ...leg.slice(1)] })
    }
  }
  return []
}

export function pointAt(path: readonly Point[], progress: number): Point | undefined {
  if (!path.length) return undefined
  let remaining = lengthOf(path) * Math.max(0, Math.min(progress, 1))
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    const span = distance(a, b)
    if (span > 0 && remaining <= span) {
      const t = remaining / span
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    remaining -= span
  }
  return path.at(-1)
}
