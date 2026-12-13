export const metroIds = ['P16', 'P17', 'P18', 'P19', 'P20', 'P21', 'P22', 'P23', 'P24', 'P25'] as const
export type MetroId = typeof metroIds[number]
export type Point = readonly [x: number, y: number]
export const mapWidth = 1200
export const mapHeight = 640
export const mainLine = ['P16', 'P20', 'P25'] as const satisfies readonly MetroId[]
export const isMain = (id: MetroId) => mainLine.some(node => node === id)
export const isMetroId = (id: string): id is MetroId => metroIds.some(node => node === id)

export const coordinates: Record<MetroId, Point> = {
  P16: [141, 317], P17: [288, 153], P18: [306, 480], P19: [418, 232],
  P20: [548, 321], P21: [699, 152], P22: [655, 483], P23: [864, 225],
  P24: [880, 460], P25: [1048, 318],
}
export const district: Record<MetroId, 0 | 1 | 2> = {
  P16: 0, P17: 1, P18: 1, P19: 1, P20: 1, P21: 2, P22: 2, P23: 2, P24: 2, P25: 2,
}

interface Link {
  readonly a: MetroId
  readonly b: MetroId
  readonly points: readonly Point[]
  readonly main: boolean
}
function link(a: MetroId, b: MetroId, turns: readonly Point[], main = false): Link {
  return { a, b, points: [coordinates[a], ...turns, coordinates[b]], main }
}

// The routes and the industrial rail guides share the same geometry.
export const links = [
  link('P16', 'P20', [[212, 317], [250, 355], [449, 355], [483, 321]], true),
  link('P20', 'P25', [[621, 321], [663, 363], [923, 363], [968, 318]], true),
  link('P16', 'P17', [[183, 275], [183, 215], [224, 174], [267, 174]]),
  link('P17', 'P19', [[338, 153], [370, 185], [370, 202], [400, 232]]),
  link('P19', 'P20', [[460, 232], [492, 264], [492, 298], [515, 321]]),
  link('P16', 'P18', [[187, 362], [187, 415], [228, 456], [282, 456]]),
  link('P18', 'P20', [[388, 480], [447, 421], [491, 421], [515, 397], [515, 354]]),
  link('P20', 'P21', [[590, 279], [590, 217], [655, 152]]),
  link('P20', 'P22', [[575, 380], [575, 440], [618, 483]]),
  link('P21', 'P23', [[753, 152], [790, 189], [828, 189]]),
  link('P22', 'P24', [[730, 483], [770, 443], [863, 443]]),
  link('P23', 'P25', [[944, 225], [978, 259], [978, 283], [1013, 318]]),
  link('P24', 'P25', [[937, 460], [982, 415], [982, 384]]),
] as const

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function lengthOf(path: readonly Point[]): number {
  return path.slice(1).reduce((sum, point, index) => sum + distance(path[index]!, point), 0)
}
export const polyline = (path: readonly Point[]) => path.map(point => point.join(',')).join(' ')

export function findRoute(
  start: MetroId, end: MetroId, canPass: (id: MetroId) => boolean = () => true,
): readonly Point[] {
  if (!canPass(start) || !canPass(end)) return []
  const pending = new Set(metroIds.filter(canPass))
  const best = new Map<MetroId, { length: number; points: Point[] }>([
    [start, { length: 0, points: [coordinates[start]] }],
  ])
  while (pending.size) {
    const next = [...pending].filter(id => best.has(id)).sort((a, b) => best.get(a)!.length - best.get(b)!.length)[0]
    if (!next) break
    const path = best.get(next)!
    if (next === end) return path.points
    pending.delete(next)
    for (const edge of links) {
      const target = edge.a === next ? edge.b : edge.b === next ? edge.a : undefined
      if (!target || !pending.has(target)) continue
      const cost = path.length + lengthOf(edge.points)
      if (cost >= (best.get(target)?.length ?? Infinity)) continue
      const leg = edge.a === next ? edge.points : [...edge.points].reverse()
      best.set(target, { length: cost, points: [...path.points, ...leg.slice(1)] })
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
