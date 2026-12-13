export interface Box { readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface Link { readonly id: string; readonly from: string; readonly to: string }
export interface Point { readonly x: number; readonly y: number }
export interface Route { readonly path: string; readonly label: Point; readonly start: Point; readonly end: Point }

const center = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
const interpolate = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const add = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, y: a.y + b.y * scale })
const coord = (p: Point) => p.x + ' ' + p.y

function rim(box: Box, center: Point, toward: Point): Point {
  const dx = toward.x - center.x, dy = toward.y - center.y
  const projection = Math.max(Math.abs(dx) / (box.width / 2 + 2), Math.abs(dy) / (box.height / 2 + 2))
  return projection > .00001 ? { x: center.x + dx / projection, y: center.y + dy / projection } : center
}
function cubic(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const first = interpolate(a, b, t), second = interpolate(b, c, t), third = interpolate(c, d, t)
  return interpolate(interpolate(first, second, t), interpolate(second, third, t), t)
}

/** Both directions share the same (unordered) bundle, so no two parallel edges share a lane. */
export function routeLinks(nodes: readonly Box[], edges: readonly Link[]): Map<string, Route> {
  const boxes = new Map(nodes.map(node => [node.id, node]))
  const bundles = new Map<string, Link[]>()
  const routes = new Map<string, Route>()
  for (const link of edges) {
    if (link.from === link.to || !boxes.has(link.from) || !boxes.has(link.to)) continue
    const key = JSON.stringify([link.from, link.to].sort())
    const bundle = bundles.get(key)
    if (bundle) bundle.push(link)
    else bundles.set(key, [link])
  }
  for (const bundle of bundles.values()) {
    bundle.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    for (const [i, link] of bundle.entries()) {
      const fromBox = boxes.get(link.from)!, toBox = boxes.get(link.to)!
      const from = center(fromBox), to = center(toBox)
      const dir = link.from < link.to ? 1 : -1
      const dx = (to.x - from.x) * dir, dy = (to.y - from.y) * dir
      const distance = Math.hypot(dx, dy)
      const lane = i - (bundle.length - 1) / 2
      let a: Point, b: Point, c: Point, d: Point
      let t = .5
      if (distance < 3) {
        // Two distinct archive cards may intentionally be dragged onto one point.
        const loop = 48 + i * 12
        a = { x: from.x - dir * 21, y: from.y + fromBox.height / 2 }
        b = { x: from.x - dir * loop, y: from.y + fromBox.height / 2 + loop }
        c = { x: to.x + dir * loop, y: to.y + toBox.height / 2 + loop }
        d = { x: to.x + dir * 21, y: to.y + toBox.height / 2 }
      } else {
        const normal = { x: -dy / distance, y: dx / distance }
        const bend = 11 + lane * (36 + 21 * Math.abs(normal.x))
        b = add(interpolate(from, to, .35), normal, bend)
        c = add(interpolate(from, to, .65), normal, bend)
        a = rim(fromBox, from, b)
        d = rim(toBox, to, c)
        if (bundle.length > 1) t += dir * (i % 2 === 0 ? -.07 : .07) * Math.abs(normal.x)
      }
      routes.set(link.id, { path: 'M' + coord(a) + 'C' + coord(b) + ' ' + coord(c) + ' ' + coord(d),
        label: cubic(a, b, c, d, t), start: a, end: d })
    }
  }
  return routes
}
