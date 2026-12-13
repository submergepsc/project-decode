import type { Lang, Pair, PanelProps, View } from '../types.ts'
import { draftNodes, parseGraph } from './engine.ts'
import type { Graph, NodeId } from './engine.ts'

const label = (lang: Lang, text: Pair) => text[lang === 'zh' ? 0 : 1]
const names = {
  A: ['冷却器', 'Coolant'], B: ['稳压器', 'Regulator'], C: ['吊车', 'Hoist'], D: ['供料器', 'Feeder'],
  E: ['继电器', 'Relay'], F: ['传感器', 'Sensor'], G: ['传送带', 'Conveyor'], H: ['压铸机', 'Press'],
} as const satisfies Record<NodeId, Pair>

function h<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (css) element.className = css
  if (text !== undefined) element.textContent = text
  return element
}
function control(css: string) {
  const button = h('button', css)
  button.type = 'button'
  return button
}

const svgNamespace = 'http://www.w3.org/2000/svg'
function svg<K extends keyof SVGElementTagNameMap>(tag: K, fields: Record<string, string | number>) {
  const element = document.createElementNS(svgNamespace, tag)
  for (const [key, value] of Object.entries(fields)) element.setAttribute(key, String(value))
  return element
}

function diagram(graph: Graph, queue: NodeId[], lang: Lang) {
  const root = svg('svg', {
    class: 'ord-graph', viewBox: '0 0 366 176', role: 'img',
    'aria-label': label(lang, ['机件依赖图', 'Job dependency diagram']),
  })
  const positions = new Map(graph.nodes.map((id, i) => {
    const angle = Math.PI * 2 * (i / graph.nodes.length - 0.25)
    return [id, { x: 183 + 146 * Math.cos(angle), y: 88 + 62 * Math.sin(angle) }] as const
  }))
  for (const [from, to] of graph.edges) {
    const a = positions.get(from)!
    const b = positions.get(to)!
    const dx = b.x - a.x, dy = b.y - a.y
    const dist = Math.hypot(dx, dy)
    const ux = dx / dist, uy = dy / dist
    const x1 = a.x + 14 * ux, y1 = a.y + 14 * uy
    const x2 = b.x - 16 * ux, y2 = b.y - 16 * uy
    // Bowed paths and separate arrowheads do not require document-wide SVG IDs.
    const cx = (x1 + x2) / 2 - 8 * uy, cy = (y1 + y2) / 2 + 8 * ux
    const tx = (x2 - cx) / Math.hypot(x2 - cx, y2 - cy)
    const ty = (y2 - cy) / Math.hypot(x2 - cx, y2 - cy)
    const active = queue.includes(from) && queue.includes(to) && queue.indexOf(from) < queue.indexOf(to)
    const edge = svg('g', { class: 'ord-edge', 'data-placed': String(active) })
    const title = svg('title', {})
    title.textContent = from + ' → ' + to
    edge.append(title, svg('path', { d: `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}` }),
      svg('polygon', { points: `${x2},${y2} ${x2 - tx * 6 - ty * 3},${y2 - ty * 6 + tx * 3} ${x2 - tx * 6 + ty * 3},${y2 - ty * 6 - tx * 3}` }))
    root.append(edge)
  }
  for (const id of graph.nodes) {
    const { x, y } = positions.get(id)!
    const node = svg('g', { class: 'ord-node', 'data-queued': String(queue.includes(id)) })
    const name = svg('text', { x, y: y + 4, 'text-anchor': 'middle' })
    name.textContent = id
    node.append(svg('circle', { cx: x, cy: y, r: 14 }), name)
    root.append(node)
  }
  return root
}

function render({ spec, draft, disabled, lang, setDraft }: PanelProps): HTMLElement {
  const root = h('section', 'ord-panel')
  const graph = parseGraph(spec)
  if (!graph) {
    root.append(h('p', 'ord-note', label(lang, ['依赖图不可读。', 'The dependency graph is unreadable.'])))
    return root
  }
  const queue = draftNodes(graph, draft) ?? []
  root.append(h('p', 'ord-kicker', label(lang, ['试炼 / 排程总控', 'TRIAL / DISPATCH CONTROL'])))
  const bench = h('div', 'ord-bench')
  const graphic = h('div', 'ord-graphic')
  graphic.append(diagram(graph, queue, lang), h('p', 'ord-note', label(lang,
    ['箭头指向要后启动的机件。方向也在右侧卡片中列出。', 'Arrows point to the later job. The same dependencies are listed on the cards.'])))
  const cards = h('div', 'ord-jobs')
  cards.setAttribute('role', 'group')
  cards.setAttribute('aria-label', label(lang, ['可排程机件', 'Available jobs']))
  for (const id of graph.nodes) {
    const incoming = graph.edges.filter(edge => edge[1] === id).map(edge => edge[0])
    const button = control('ord-job')
    button.dataset.orderJob = id
    button.disabled = disabled || queue.includes(id)
    const top = h('span', 'ord-job-name')
    top.append(h('b', '', id), h('span', '', label(lang, names[id])))
    button.append(top, h('small', '', label(lang, ['前置', 'Needs']) + ' · ' + (incoming.join(' ') || '—')))
    button.addEventListener('click', () => setDraft([...queue, id].join('')))
    cards.append(button)
  }
  bench.append(graphic, cards)
  root.append(bench)
  const rail = h('div', 'ord-rail')
  const heading = h('div', 'ord-rail-head')
  heading.append(h('b', '', label(lang, ['启动队列', 'STARTUP QUEUE'])), h('small', '', queue.length + ' / ' + graph.nodes.length))
  rail.append(heading)
  const tape = h('div', 'ord-tape')
  for (let i = 0; i < graph.nodes.length; i++) {
    const id = queue[i]
    if (!id) {
      const blank = h('span', 'ord-slot', '·')
      blank.setAttribute('aria-hidden', 'true')
      tape.append(blank)
      continue
    }
    const button = control('ord-slot')
    button.dataset.orderRemove = id
    button.disabled = disabled
    button.setAttribute('aria-label', label(lang, ['移除 ', 'Remove ']) + id)
    button.append(h('small', '', String(i + 1)), h('b', '', id))
    button.addEventListener('click', () => setDraft(queue.filter(current => current !== id).join('')))
    tape.append(button)
  }
  rail.append(tape, h('p', 'ord-note', label(lang, ['点击机件入队；点击队列里的机件可撤下。', 'Click a job to queue it; click a queued job to remove it.'])))
  root.append(rail)
  return root
}

export const view: View = {
  title: ['依赖排程', 'Dependency Dispatch'],
  goal: ['排出一条能让所有机件依次安全启动的序列。', 'Queue an order that can safely start every job.'],
  rules: [
    ['每个机件只能启动一次。必须将全部机件入队。', 'Start each machine exactly once. Queue all jobs.'],
    ['每条 A→B 依赖表示 A 必须先于 B，不要求紧挨着。卡片列出所有直接前置。', 'An A→B dependency means A must precede B, not necessarily immediately. The cards list direct prerequisites.'],
    ['满足全部依赖的任意序列均可通过。', 'Any order that satisfies every dependency is accepted.'],
  ],
  hints(spec, solution) {
    const graph = parseGraph(spec)
    const roots = graph?.nodes.filter(id => !graph.edges.some(([, to]) => to === id)).join('、') ?? ''
    const prefix = [...solution.slice(0, 4)].join(' → ')
    const one = [...solution].join(' → ')
    return [
      ['先找没有前置机件的卡片。', 'Start with a card that has no prerequisites.'],
      ['开局没有前置的机件：' + roots + '。', 'At the start, jobs without prerequisites are ' + roots.replaceAll('、', ', ') + '.'],
      ['每放入一台，就过滤掉已入队的前置，再找前置全满足的机件。', 'After placing a job, ignore already queued prerequisites and look for the next job with none left.'],
      ['有两台都可放入时，先后可任选；后面的机件可能两台都需要。', 'If two jobs are both available, either can go first. A later job can still require both.'],
      ['一种方案的前四步：' + prefix + '。根据剩余前置接着排。', 'One valid prefix is ' + prefix + '. Follow the remaining prerequisites.'],
      ['完整可用序列：' + one + '。', 'A complete valid sequence is ' + one + '.'],
    ]
  },
  render,
}
