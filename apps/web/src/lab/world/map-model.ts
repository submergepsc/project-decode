export const labIds = ['P26', 'P27', 'P28', 'P29', 'P30', 'P31', 'P32', 'P33', 'P34', 'P35'] as const
export type LabId = typeof labIds[number]
export type Point = readonly [x: number, y: number]
export const mapWidth = 1200
export const mapHeight = 640
export const mainLine = ['P26', 'P30', 'P35'] as const satisfies readonly LabId[]
export const isMain = (id: LabId) => mainLine.some(node => node === id)
export const isLabId = (id: string): id is LabId => labIds.some(node => node === id)

export const coordinates: Record<LabId, Point> = {
  P26: [145, 324], P27: [267, 171], P28: [335, 472], P29: [426, 228],
  P30: [550, 323], P31: [640, 478], P32: [695, 156], P33: [889, 497],
  P34: [886, 214], P35: [1040, 317],
}
export const observationZone: Record<LabId, 0 | 1 | 2> = {
  P26: 0, P27: 1, P28: 1, P29: 1, P30: 1, P31: 2, P32: 2, P33: 2, P34: 2, P35: 2,
}

interface Link {
  readonly a: LabId
  readonly b: LabId
  readonly points: readonly Point[]
  readonly main: boolean
}
function link(a: LabId, b: LabId, turns: readonly Point[], main = false): Link {
  return { a, b, points: [coordinates[a], ...turns, coordinates[b]], main }
}

// Screen geometry is shared by the map and the analyst's traversal.
export const links = [
  link('P26', 'P30', [[225, 324], [256, 355], [438, 355], [471, 323]], true),
  link('P30', 'P35', [[630, 323], [668, 361], [899, 361], [943, 317]], true),
  link('P26', 'P27', [[164, 279], [164, 232], [225, 171]]),
  link('P27', 'P29', [[325, 171], [382, 228]]),
  link('P29', 'P30', [[467, 228], [499, 260], [499, 295], [527, 323]]),
  link('P26', 'P28', [[182, 391], [224, 433], [296, 433]]),
  link('P28', 'P30', [[393, 472], [430, 435], [469, 435], [502, 402], [502, 370]]),
  link('P30', 'P31', [[577, 383], [577, 443], [612, 478]]),
  link('P30', 'P32', [[602, 271], [602, 191], [637, 156]]),
  link('P31', 'P33', [[731, 478], [762, 447], [839, 447]]),
  link('P32', 'P34', [[746, 156], [786, 196], [868, 196]]),
  link('P34', 'P35', [[915, 243], [958, 243], [998, 283], [1006, 317]]),
  link('P33', 'P35', [[895, 465], [947, 465], [986, 426], [986, 371]]),
] as const

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function lengthOf(path: readonly Point[]): number {
  return path.slice(1).reduce((sum, point, i) => sum + distance(path[i]!, point), 0)
}
export const polyline = (path: readonly Point[]) => path.map(point => point.join(',')).join(' ')

export function findRoute(
  start: LabId, end: LabId, canPass: (id: LabId) => boolean = () => true,
): readonly Point[] {
  if (!canPass(start) || !canPass(end)) return []
  const pending = new Set(labIds.filter(canPass))
  const best = new Map<LabId, { length: number; points: Point[] }>([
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
      const cost = path.length + lengthOf(edge.points)
      if (cost >= (best.get(candidate)?.length ?? Infinity)) continue
      const leg = edge.a === next ? edge.points : [...edge.points].reverse()
      best.set(candidate, { length: cost, points: [...path.points, ...leg.slice(1)] })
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
