import { relations } from '../types.ts'
import type { CanvasProps, Pair, Pin, Wire } from '../types.ts'
import { routeLinks } from './geometry.ts'
import type { Box } from './geometry.ts'
import './style.css'

const namespace = 'http://www.w3.org/2000/svg'
const cardWidth = 150
const cardHeight = 96
const gutter = 20
const minZoom = .16
const maxZoom = 1.7
let canvasNumber = 0
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const xCoord = (x: number) => clamp(Math.round(x), 0, 3000)
const yCoord = (y: number) => clamp(Math.round(y), 0, 2400)
const px = (n: number) => n + 'px'

const words = {
  title: ['关系画布', 'Evidence canvas'], wires: ['玩家提出的关系', 'Proposed relationships'],
  fit: ['适应视图', 'Fit view'], shrink: ['缩小', 'Zoom out'], enlarge: ['放大', 'Zoom in'],
  link: ['连线', 'Link'], choose: ['接入', 'Link here'],
  chooseHelp: ['选择目标档案', 'Choose the target archive'],
  cancel: ['取消连线', 'Cancel linking'], remove: ['移除选中关系', 'Remove selected link'],
  quiet: ['可自行连线；这些关系仅代表你的推测。', 'Your links represent hypotheses, not verified answers.'],
  empty: ['没有可见档案。可调整筛选或先获得档案。', 'No archives are visible. Change the filter or recover an archive first.'],
  ungrouped: ['未分组', 'No group'], group: ['组 ', 'Group '],
  titleHelp: ['选择档案，方向键移动', 'Select archive or move with arrow keys'],
  nodes: ['档案', 'archives'], edges: ['关系', 'links'],
} satisfies Record<string, Pair>

type Drag = { pointer: number; handle: HTMLButtonElement; card: HTMLElement; pin: Pin; x: number; y: number;
  startX: number; startY: number; scrollX: number; scrollY: number; moved: boolean }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (cls) element.className = cls
  if (text !== undefined) element.textContent = text
  return element
}
function button(cls: string, text: string, attr?: string) {
  const element = el('button', cls, text)
  element.type = 'button'
  if (attr) element.setAttribute(attr, '')
  return element
}
function svg<K extends keyof SVGElementTagNameMap>(tag: K, cls?: string): SVGElementTagNameMap[K] {
  const element = document.createElementNS(namespace, tag)
  if (cls) element.setAttribute('class', cls)
  return element
}

export function mountCanvas(host: HTMLElement, props: CanvasProps): {
  update(next: CanvasProps): void
  destroy(): void
} {
  let current = props
  const arrowId = 'ev-canvas-arrow-' + ++canvasNumber
  let zoom = 1
  let origin: string | null = null
  let selected: string | null = null
  let activeDrag: Drag | null = null
  let frame: number | null = null
  let disposed = false
  let width = 720, height = 420
  let occupied = { x: 0, y: 0, right: 0, bottom: 0 }
  const cards = new Map<string, HTMLElement>()
  const linkButtons = new Map<string, HTMLButtonElement>()

  const root = el('section', 'ev-canvas')
  const bar = el('div', 'ev-canvas__bar')
  const caption = el('h2', 'ev-canvas__caption')
  const view = el('div', 'ev-canvas__toolbelt')
  const count = el('span', 'ev-canvas__count')
  const smaller = button('ev-canvas__tool', '−', 'data-ev-zoom-out')
  const scale = el('span', 'ev-canvas__scale')
  const larger = button('ev-canvas__tool', '+', 'data-ev-zoom-in')
  const fit = button('ev-canvas__tool ev-canvas__fit', '', 'data-ev-fit')
  view.append(count, smaller, scale, larger, fit)
  bar.append(caption, view)

  const viewport = el('div', 'ev-canvas__viewport')
  viewport.dataset.evViewport = ''
  viewport.setAttribute('role', 'region')
  viewport.tabIndex = 0
  const surface = el('div', 'ev-canvas__surface')
  const plane = el('div', 'ev-canvas__plane')
  const wires = svg('svg', 'ev-canvas__wires')
  wires.setAttribute('role', 'group')
  const definitions = svg('defs')
  const arrow = svg('marker')
  arrow.id = arrowId
  arrow.setAttribute('viewBox', '0 0 10 8')
  arrow.setAttribute('refX', '9')
  arrow.setAttribute('refY', '4')
  arrow.setAttribute('markerWidth', '9')
  arrow.setAttribute('markerHeight', '8')
  arrow.setAttribute('markerUnits', 'userSpaceOnUse')
  arrow.setAttribute('orient', 'auto')
  const arrowPath = svg('path')
  arrowPath.setAttribute('d', 'M0 0 10 4 0 8 2.6 4Z')
  arrowPath.setAttribute('fill', 'context-stroke')
  arrow.append(arrowPath)
  definitions.append(arrow)
  const wireLayer = svg('g')
  wires.append(definitions, wireLayer)
  const empty = el('p', 'ev-canvas__empty')
  plane.append(wires, empty)
  surface.append(plane)
  viewport.append(surface)

  const foot = el('div', 'ev-canvas__foot')
  const status = el('span', 'ev-canvas__status')
  status.setAttribute('role', 'status')
  const cancel = button('ev-canvas__tool', '', 'data-ev-cancel')
  const remove = button('ev-canvas__tool ev-canvas__remove', '', 'data-ev-remove-edge')
  foot.append(status, cancel, remove)
  root.append(bar, viewport, foot)
  host.replaceChildren(root)

  const local = (value: Pair) => value[current.lang === 'zh' ? 0 : 1]
  const archiveTitle = (id: string) => current.archives.find(archive => archive.id === id)?.title
  const displayName = (id: string) => {
    const entry = archiveTitle(id)
    return entry ? local(entry) : id
  }
  const edgeName = (link: Wire) =>
    displayName(link.from) + ' → ' + displayName(link.to) + ' · ' + local(relations[link.type])
  const selectedEdge = () => current.graph.edges.find(edge => edge.id === selected && cards.has(edge.from) && cards.has(edge.to))

  function copy() {
    caption.textContent = local(words.title)
    viewport.setAttribute('aria-label', local(words.title))
    wires.setAttribute('aria-label', local(words.wires))
    fit.textContent = local(words.fit)
    smaller.setAttribute('aria-label', local(words.shrink))
    larger.setAttribute('aria-label', local(words.enlarge))
    cancel.textContent = local(words.cancel)
    remove.textContent = local(words.remove)
    empty.textContent = local(words.empty)
    count.textContent = cards.size + ' ' + local(words.nodes) + ' · ' +
      current.graph.edges.filter(edge => cards.has(edge.from) && cards.has(edge.to)).length + ' ' + local(words.edges)
  }
  function indicators() {
    const relation = selectedEdge()
    cancel.hidden = origin === null
    remove.hidden = relation === undefined
    status.textContent = relation ? edgeName(relation) :
      origin ? local(words.chooseHelp) + ' · ' + displayName(origin) + ' · ' + local(relations[current.type]) : local(words.quiet)
    root.dataset.linking = String(origin !== null)
    for (const [id, control] of linkButtons) {
      control.textContent = local(origin !== null && origin !== id ? words.choose : words.link)
      control.setAttribute('aria-label', control.textContent + ' · ' + displayName(id))
      control.setAttribute('aria-pressed', String(origin === id))
      cards.get(id)?.setAttribute('data-origin', String(origin === id))
    }
    for (const wire of wireLayer.querySelectorAll('[data-ev-edge]')) {
      wire.setAttribute('aria-pressed', String(wire.getAttribute('data-ev-edge') === selected))
    }
  }
  function clear() { origin = null; selected = null; indicators() }
  function chooseTarget(id: string) {
    if (origin !== null) {
      const from = origin
      clear()
      current.connect(from, id)
    } else {
      origin = id
      selected = null
      indicators()
    }
  }
  function chooseArchive(id: string) {
    if (origin !== null && origin !== id) chooseTarget(id)
    else current.select(id)
  }
  cancel.addEventListener('click', () => { clear(); viewport.focus({ preventScroll: true }) })
  remove.addEventListener('click', () => {
    const edge = selectedEdge()
    if (!edge) return
    clear()
    viewport.focus({ preventScroll: true })
    current.remove(edge.id)
  })
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (origin || selected)) {
      event.preventDefault()
      event.stopPropagation()
      clear()
    } else if (event.key === 'Delete' && selected && event.target instanceof SVGElement) {
      event.preventDefault()
      remove.click()
    }
  })
  viewport.addEventListener('click', event => {
    if (event.target === plane || event.target === surface || event.target === viewport) clear()
  })

  function size() {
    plane.style.width = px(width)
    plane.style.height = px(height)
    plane.style.transform = 'scale(' + zoom + ')'
    surface.style.width = px(Math.ceil(width * zoom))
    surface.style.height = px(Math.ceil(height * zoom))
    scale.textContent = Math.round(zoom * 100) + '%'
    smaller.disabled = zoom <= minZoom
    larger.disabled = zoom >= maxZoom
  }
  function setZoom(value: number) {
    const x = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / zoom
    zoom = clamp(value, minZoom, maxZoom)
    size()
    viewport.scrollLeft = x * zoom - viewport.clientWidth / 2
    viewport.scrollTop = y * zoom - viewport.clientHeight / 2
  }
  smaller.addEventListener('click', () => setZoom(zoom * .82))
  larger.addEventListener('click', () => setZoom(zoom / .82))
  fit.addEventListener('click', () => {
    if (cards.size === 0) { setZoom(1); viewport.scrollTo(0, 0); return }
    const { x, y, right, bottom } = occupied
    zoom = clamp(Math.min(1, (viewport.clientWidth - 34) / Math.max(1, right - x),
      (viewport.clientHeight - 34) / Math.max(1, bottom - y)), minZoom, maxZoom)
    size()
    viewport.scrollLeft = (x + right) * zoom / 2 - viewport.clientWidth / 2
    viewport.scrollTop = (y + bottom) * zoom / 2 - viewport.clientHeight / 2
  })
  function bounds() {
    if (!cards.size) { occupied = { x: 0, y: 0, right: 0, bottom: 0 }; width = 720; height = 420; size(); return }
    occupied = {
      x: Math.min(...current.graph.nodes.map(n => n.x + gutter)),
      y: Math.min(...current.graph.nodes.map(n => n.y + gutter)),
      right: Math.max(...current.graph.nodes.map(n => n.x + gutter + cardWidth)),
      bottom: Math.max(...current.graph.nodes.map(n => n.y + gutter + cardHeight)),
    }
    width = Math.max(720, occupied.right + 76)
    height = Math.max(420, occupied.bottom + 99)
    size()
  }

  function drawWires() {
    const boxes: Box[] = current.graph.nodes.filter(n => cards.has(n.id)).map(n => {
      const live = activeDrag?.pin.id === n.id ? activeDrag : null
      return { id: n.id, x: (live?.x ?? n.x) + gutter, y: (live?.y ?? n.y) + gutter, width: cardWidth, height: cardHeight }
    })
    const routes = routeLinks(boxes, current.graph.edges)
    const focusId = document.activeElement?.getAttribute('data-ev-edge')
    const fragment = document.createDocumentFragment()
    let refocus: SVGGElement | undefined
    for (const edge of current.graph.edges) {
      const route = routes.get(edge.id)
      if (!route) continue
      const item = svg('g', 'ev-canvas__wire')
      item.dataset.evEdge = edge.id
      item.dataset.evFocus = 'edge.' + edge.id
      item.dataset.relation = edge.type
      item.setAttribute('tabindex', '0')
      item.setAttribute('role', 'button')
      item.setAttribute('aria-label', edgeName(edge))
      const annotation = svg('title')
      annotation.textContent = edgeName(edge)
      const line = svg('path', 'ev-canvas__wire-line')
      line.setAttribute('d', route.path)
      line.setAttribute('marker-end', 'url(#' + arrowId + ')')
      const target = svg('path', 'ev-canvas__wire-touch')
      target.setAttribute('d', route.path)
      const badge = svg('g', 'ev-canvas__wire-label')
      badge.setAttribute('transform', 'translate(' + route.label.x + ' ' + route.label.y + ')')
      const plaquette = svg('rect')
      const text = svg('text')
      const reading = local(relations[edge.type])
      const len = [...reading].reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? 11.6 : 6.65), 17)
      plaquette.setAttribute('x', -(len / 2) + '')
      plaquette.setAttribute('y', '-10')
      plaquette.setAttribute('height', '20')
      plaquette.setAttribute('width', len + '')
      plaquette.setAttribute('rx', '3')
      text.setAttribute('text-anchor', 'middle')
      text.setAttribute('y', '4')
      text.textContent = reading
      badge.append(plaquette, text)
      item.append(annotation, line, target, badge)
      item.addEventListener('click', () => { origin = null; selected = edge.id; indicators() })
      item.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        origin = null
        selected = edge.id
        indicators()
      })
      fragment.append(item)
      if (focusId === edge.id) refocus = item
    }
    wireLayer.replaceChildren(fragment)
    indicators()
    refocus?.focus({ preventScroll: true })
  }
  function schedule() {
    if (frame !== null || disposed) return
    frame = window.requestAnimationFrame(() => { frame = null; if (!disposed) drawWires() })
  }

  function place(card: HTMLElement, x: number, y: number) {
    card.style.left = px(x + gutter)
    card.style.top = px(y + gutter)
  }
  function bindMovement(handle: HTMLButtonElement, card: HTMLElement, pin: Pin) {
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || activeDrag) return
      event.preventDefault()
      handle.focus({ preventScroll: true })
      handle.setPointerCapture(event.pointerId)
      activeDrag = { pointer: event.pointerId, handle, card, pin, x: pin.x, y: pin.y,
        startX: event.clientX, startY: event.clientY, scrollX: viewport.scrollLeft, scrollY: viewport.scrollTop, moved: false }
    })
    handle.addEventListener('pointermove', event => {
      const drag = activeDrag
      if (!drag || drag.pointer !== event.pointerId) return
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY
      if (!drag.moved && Math.hypot(dx, dy) < 3) return
      drag.moved = true
      root.dataset.dragging = 'true'
      const viewRect = viewport.getBoundingClientRect()
      if (event.clientX > viewRect.right - 24) viewport.scrollLeft += 14
      if (event.clientX < viewRect.left + 24) viewport.scrollLeft -= 14
      if (event.clientY > viewRect.bottom - 24) viewport.scrollTop += 14
      if (event.clientY < viewRect.top + 24) viewport.scrollTop -= 14
      drag.x = xCoord(pin.x + (dx + viewport.scrollLeft - drag.scrollX) / zoom)
      drag.y = yCoord(pin.y + (dy + viewport.scrollTop - drag.scrollY) / zoom)
      if (drag.x + cardWidth + 63 > width || drag.y + cardHeight + 68 > height) {
        width = Math.max(width, drag.x + cardWidth + 64)
        height = Math.max(height, drag.y + cardHeight + 70)
        size()
      }
      place(card, drag.x, drag.y)
      schedule()
    })
    handle.addEventListener('pointerup', event => {
      const drag = activeDrag
      if (!drag || drag.pointer !== event.pointerId) return
      activeDrag = null
      delete root.dataset.dragging
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
      if (drag.moved && (drag.x !== pin.x || drag.y !== pin.y)) current.move(pin.id, drag.x, drag.y)
      else if (!drag.moved) chooseArchive(pin.id)
    })
    const abort = (event: PointerEvent) => {
      if (activeDrag?.pointer !== event.pointerId) return
      activeDrag = null
      delete root.dataset.dragging
      place(card, pin.x, pin.y)
      schedule()
    }
    handle.addEventListener('lostpointercapture', abort)
    handle.addEventListener('pointercancel', abort)
    handle.addEventListener('click', event => { if (event.detail === 0) chooseArchive(pin.id) })
    handle.addEventListener('keydown', event => {
      const steps: Record<string, readonly [number, number]> = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
      const step = steps[event.key]
      if (!step) return
      event.preventDefault()
      const nudge = event.shiftKey ? 24 : 8
      current.move(pin.id, xCoord(pin.x + nudge * step[0]), yCoord(pin.y + nudge * step[1]))
    })
  }

  function renderCard(pin: Pin): HTMLElement {
    const archive = current.archives.find(entry => entry.id === pin.id)
    const title = archive ? local(archive.title) : pin.id
    const card = el('article', 'ev-canvas__node')
    card.dataset.evNode = pin.id
    card.dataset.group = String(pin.group)
    card.dataset.selected = String(pin.id === current.selected)
    card.setAttribute('aria-label', pin.id + ' · ' + title)
    place(card, pin.x, pin.y)
    const handle = button('ev-canvas__node-title', '')
    handle.dataset.evTitle = pin.id
    handle.dataset.evFocus = 'title.' + pin.id
    handle.setAttribute('aria-pressed', String(pin.id === current.selected))
    handle.setAttribute('aria-label', title + ' · ' + local(words.titleHelp))
    const head = el('span', 'ev-canvas__node-meta')
    head.append(el('code', undefined, pin.id), el('span', 'ev-canvas__sector', archive?.sector.toUpperCase() ?? ''))
    handle.append(head, el('strong', 'ev-canvas__node-name', title))
    handle.title = title
    bindMovement(handle, card, pin)
    const state = el('div', 'ev-canvas__node-state')
    const group = el('span', 'ev-canvas__group', pin.group > 0 ? local(words.group) + 'ABC'.charAt(pin.group-1) : local(words.ungrouped))
    const link = button('ev-canvas__link', '')
    link.dataset.evLink = pin.id
    link.dataset.evFocus = 'link.' + pin.id
    link.addEventListener('click', () => chooseTarget(pin.id))
    state.append(group, link)
    card.append(handle, state)
    cards.set(pin.id, card)
    linkButtons.set(pin.id, link)
    return card
  }
  function update(next: CanvasProps) {
    if (disposed) return
    const focused = document.activeElement
    const focusKey = focused && plane.contains(focused) ? focused.getAttribute('data-ev-focus') : null
    current = next
    if (activeDrag) {
      const { handle, pointer } = activeDrag
      activeDrag = null
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
      delete root.dataset.dragging
    }
    cards.clear(); linkButtons.clear()
    for (const card of plane.querySelectorAll('.ev-canvas__node')) card.remove()
    const batch = document.createDocumentFragment()
    for (const pin of current.graph.nodes) batch.append(renderCard(pin))
    plane.append(batch)
    if (origin && !cards.has(origin)) origin = null
    if (selected && !selectedEdge()) selected = null
    empty.hidden = cards.size > 0
    copy()
    bounds()
    drawWires()
    if (focusKey) [...plane.querySelectorAll<HTMLElement | SVGElement>('[data-ev-focus]')]
      .find(element => element.getAttribute('data-ev-focus') === focusKey)?.focus({ preventScroll: true })
  }
  update(props)
  return {
    update,
    destroy() {
      disposed = true
      if (frame !== null) window.cancelAnimationFrame(frame)
      activeDrag = null
      root.remove()
    },
  }
}
