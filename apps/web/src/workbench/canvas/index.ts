import { ops } from '../ops/index.ts'
import type { Block, CanvasProps, Edge, Operation, Pair, Port, Value } from '../types.ts'
import './style.css'

const namespace = 'http://www.w3.org/2000/svg'
const cardWidth = 142
const margin = 26
const minZoom = .16
const maxZoom = 1.65
const cap = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const quantize = (x: number, hi: number) => cap(Math.round(x), 0, hi)
const px = (value: number) => value + 'px'

type Jack = { node: string; port: string }
type Drag = { pointer: number; block: Block; card: HTMLElement; handle: HTMLButtonElement; x: number; y: number;
  startX: number; startY: number; startLeft: number; startTop: number; moved: boolean }

const words = {
  title: ['装配画布', 'Assembly canvas'],
  fit: ['适应视图', 'Fit graph'],
  smaller: ['缩小', 'Zoom out'],
  larger: ['放大', 'Zoom in'],
  paths: ['现有连线', 'Existing wires'],
  remove: ['移除选中连线', 'Remove selected wire'],
  cancel: ['取消连线', 'Cancel wiring'],
  ready: ['选输出、再点输入。拖动节点标题可移动。', 'Select an output, then an input. Drag a node title to move it.'],
  wiring: ['请选择目标输入', 'Select a target input'],
  empty: ['画布空白。从工具箱添加第一个节点。', 'Add the first node from the toolbox.'],
  in: ['输入', 'Input'],
  out: ['输出', 'Output'],
  inspect: ['运行后预览', 'Preview after running'],
  preview: ['输出预览', 'Output preview'],
  drag: ['点击选中，方向键移动', 'Select or move with arrow keys'],
} satisfies Record<string, Pair>

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag)
  if (className) item.className = className
  if (text !== undefined) item.textContent = text
  return item
}
function button(className: string, text: string) {
  const item = el('button', className, text)
  item.type = 'button'
  return item
}
function svg<K extends keyof SVGElementTagNameMap>(tag: K, className?: string): SVGElementTagNameMap[K] {
  const item = document.createElementNS(namespace, tag)
  if (className) item.setAttribute('class', className)
  return item
}
const jackKey = (node: string, port: string) => node + ':' + port
const wireKey = (edge: Edge) => jackKey(edge.fromNode, edge.fromPort) + '>' + jackKey(edge.toNode, edge.toPort)
const excerpt = (value: string) => value.length > 384 ? value.slice(0, 381) + '…' : value
const fmt = (value: Value) => typeof value === 'string' || Array.isArray(value) ? excerpt(JSON.stringify(value)) : String(value)

/** DOM adapter only: the shell owns the graph, history, and validity rules. */
export function mountCanvas(host: HTMLElement, props: CanvasProps): {
  update(next: CanvasProps): void
  destroy(): void
} {
  let current = props
  let zoom = 1
  let origin: Jack | null = null
  let selectedWire: Edge | null = null
  let drag: Drag | null = null
  let frame: number | null = null
  let disposed = false
  let width = 720
  let height = 420
  let occupied = { x: 0, y: 0, right: 0, bottom: 0 }
  const cards = new Map<string, HTMLElement>()
  const ins = new Map<string, HTMLButtonElement>()
  const outs = new Map<string, HTMLButtonElement>()

  const root = el('section', 'wb-canvas')
  const bar = el('div', 'wb-canvas__toolbar')
  const title = el('h2', 'wb-canvas__caption')
  const controls = el('div', 'wb-canvas__view-controls')
  const smaller = button('wb-canvas__tool', '−')
  const scale = el('span', 'wb-canvas__scale')
  scale.setAttribute('aria-hidden', 'true')
  const larger = button('wb-canvas__tool', '+')
  const fit = button('wb-canvas__tool wb-canvas__fit', '')
  fit.dataset.wbFit = ''
  controls.append(smaller, scale, larger, fit)
  bar.append(title, controls)
  const viewport = el('div', 'wb-canvas__viewport')
  viewport.dataset.wbViewport = ''
  viewport.tabIndex = 0
  viewport.setAttribute('role', 'region')
  const surface = el('div', 'wb-canvas__surface')
  const plane = el('div', 'wb-canvas__plane')
  const wires = svg('svg', 'wb-canvas__wires')
  wires.setAttribute('role', 'group')
  const notice = el('p', 'wb-canvas__empty')
  plane.append(wires, notice)
  surface.append(plane)
  viewport.append(surface)

  const footer = el('div', 'wb-canvas__footer')
  const message = el('span', 'wb-canvas__message')
  message.setAttribute('role', 'status')
  const cancel = button('wb-canvas__tool', '')
  cancel.dataset.wbCancel = ''
  const remove = button('wb-canvas__tool wb-canvas__remove', '')
  remove.dataset.wbRemoveEdge = ''
  footer.append(message, cancel, remove)
  const preview = el('div', 'wb-canvas__preview')
  const previewName = el('span')
  const previewCode = el('code')
  preview.append(previewName, previewCode)
  root.append(bar, viewport, footer, preview)
  host.replaceChildren(root)

  const lang = (value: Pair) => value[current.lang === 'zh' ? 0 : 1]
  const operation = (type: string): Operation | undefined => Object.prototype.hasOwnProperty.call(ops, type) ? ops[type] : undefined
  function label(edge: Edge): string {
    return jackKey(edge.fromNode, edge.fromPort) + ' → ' + jackKey(edge.toNode, edge.toPort)
  }
  function syncCopy() {
    title.textContent = lang(words.title)
    viewport.setAttribute('aria-label', lang(words.title))
    wires.setAttribute('aria-label', lang(words.paths))
    smaller.setAttribute('aria-label', lang(words.smaller))
    larger.setAttribute('aria-label', lang(words.larger))
    fit.textContent = lang(words.fit)
    notice.textContent = lang(words.empty)
    cancel.textContent = lang(words.cancel)
    remove.textContent = lang(words.remove)
    previewName.textContent = lang(words.preview)
  }
  function indicators() {
    cancel.hidden = !origin
    remove.hidden = !selectedWire
    root.dataset.wiring = origin ? 'true' : 'false'
    message.textContent = selectedWire ? label(selectedWire) :
      origin ? lang(words.wiring) + ' · ' + jackKey(origin.node, origin.port) : lang(words.ready)
    for (const [key, port] of outs) port.setAttribute('aria-pressed',
      String(origin !== null && key === jackKey(origin.node, origin.port)))
    for (const wire of wires.querySelectorAll('[data-wb-edge]')) {
      const on = selectedWire !== null && wire.getAttribute('data-wb-edge') === wireKey(selectedWire)
      wire.setAttribute('aria-pressed', String(on))
      wire.parentElement?.setAttribute('data-selected', String(on))
    }
  }

  function setOrigin(jack: Jack | null) {
    origin = jack
    selectedWire = null
    indicators()
  }
  function selectWire(edge: Edge) {
    origin = null
    selectedWire = edge
    indicators()
  }
  cancel.addEventListener('click', () => setOrigin(null))
  remove.addEventListener('click', () => {
    const edge = selectedWire
    if (!edge) return
    selectCleared()
    viewport.focus({ preventScroll: true })
    current.remove(edge)
  })
  function selectCleared() { origin = null; selectedWire = null; indicators() }
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (origin || selectedWire)) {
      event.preventDefault()
      event.stopPropagation()
      selectCleared()
    } else if (event.key === 'Delete' && selectedWire && event.target instanceof SVGElement) {
      event.preventDefault()
      remove.click()
    }
  })
  viewport.addEventListener('click', event => {
    if (event.target === plane || event.target === surface || event.target === viewport) selectCleared()
  })

  function sizePlane() {
    plane.style.width = px(width)
    plane.style.height = px(height)
    plane.style.transform = 'scale(' + zoom + ')'
    surface.style.width = px(Math.ceil(width * zoom))
    surface.style.height = px(Math.ceil(height * zoom))
    scale.textContent = Math.round(100 * zoom) + '%'
    smaller.disabled = zoom <= minZoom
    larger.disabled = zoom >= maxZoom
  }
  function setZoom(value: number) {
    const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom
    const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / zoom
    zoom = cap(value, minZoom, maxZoom)
    sizePlane()
    viewport.scrollLeft = centerX * zoom - viewport.clientWidth / 2
    viewport.scrollTop = centerY * zoom - viewport.clientHeight / 2
    schedule()
  }
  smaller.addEventListener('click', () => setZoom(zoom * .82))
  larger.addEventListener('click', () => setZoom(zoom / .82))
  fit.addEventListener('click', () => {
    if (!cards.size) { setZoom(1); viewport.scrollTo(0, 0); return }
    const { x, y, right, bottom } = occupied
    zoom = cap(Math.min(1, (viewport.clientWidth - 26) / Math.max(1, right - x),
      (viewport.clientHeight - 26) / Math.max(1, bottom - y)), minZoom, maxZoom)
    sizePlane()
    viewport.scrollLeft = (right + x) * zoom / 2 - viewport.clientWidth / 2
    viewport.scrollTop = (bottom + y) * zoom / 2 - viewport.clientHeight / 2
    schedule()
  })

  function bounds() {
    let left = Infinity, top = Infinity, right = 0, bottom = 0
    for (const block of current.graph.nodes) {
      const node = cards.get(block.id)
      if (!node) continue
      left = Math.min(left, block.x + margin)
      top = Math.min(top, block.y + margin)
      right = Math.max(right, block.x + margin + cardWidth)
      bottom = Math.max(bottom, block.y + margin + (node.offsetHeight || 114))
    }
    occupied = { x: Number.isFinite(left) ? left : 0, y: Number.isFinite(top) ? top : 0, right, bottom }
    width = Math.max(720, right + margin * 2)
    height = Math.max(420, bottom + margin * 2)
    sizePlane()
  }

  function drawWires() {
    const planeRect = plane.getBoundingClientRect()
    const focusKey = document.activeElement?.getAttribute('data-wb-edge')
    const staged = document.createDocumentFragment()
    const coords = (item: HTMLButtonElement) => {
      const dot = item.querySelector('.wb-canvas__dot')?.getBoundingClientRect() ?? item.getBoundingClientRect()
      return [(dot.left + dot.width / 2 - planeRect.left) / zoom, (dot.top + dot.height / 2 - planeRect.top) / zoom] as const
    }
    let refocus: SVGPathElement | undefined
    for (const edge of current.graph.edges) {
      const from = outs.get(jackKey(edge.fromNode, edge.fromPort))
      const to = ins.get(jackKey(edge.toNode, edge.toPort))
      if (!from || !to) continue
      const [x0, y0] = coords(from), [x1, y1] = coords(to)
      const amount = Math.max(29, Math.min(110, Math.abs(x1 - x0) * .4))
      // A slight arc keeps even same-row connections focusable and hit-testable.
      const bend = Math.abs(y1 - y0) < 8 ? 13 : 0
      const route = 'M' + x0 + ' ' + y0 + 'C' + (x0 + amount) + ' ' + (y0 - bend) + ' ' +
        (x1 - amount) + ' ' + (y1 - bend) + ' ' + x1 + ' ' + y1
      const group = svg('g', 'wb-canvas__wire')
      if (from.dataset.kind) group.dataset.kind = from.dataset.kind
      const shown = svg('path', 'wb-canvas__wire-line')
      const target = svg('path', 'wb-canvas__wire-target')
      shown.setAttribute('d', route); target.setAttribute('d', route)
      const key = wireKey(edge)
      target.dataset.wbEdge = key
      target.dataset.wbFocus = 'edge.' + key
      target.setAttribute('role', 'button')
      target.setAttribute('tabindex', '0')
      target.setAttribute('aria-label', label(edge))
      target.addEventListener('click', () => selectWire(edge))
      target.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        selectWire(edge)
      })
      const tooltip = svg('title')
      tooltip.textContent = label(edge)
      target.append(tooltip)
      group.append(shown, target)
      staged.append(group)
      if (focusKey === key) refocus = target
    }
    wires.replaceChildren(staged)
    indicators()
    if (refocus) refocus.focus({ preventScroll: true })
  }
  function schedule() {
    if (frame !== null || disposed) return
    frame = window.requestAnimationFrame(() => {
      frame = null
      if (!disposed) drawWires()
    })
  }

  function position(card: HTMLElement, x: number, y: number) {
    card.style.left = px(x + margin)
    card.style.top = px(y + margin)
  }
  function engageDrag(handle: HTMLButtonElement, card: HTMLElement, block: Block) {
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return
      event.preventDefault()
      handle.focus({ preventScroll: true })
      handle.setPointerCapture(event.pointerId)
      drag = { pointer: event.pointerId, block, card, handle, x: block.x, y: block.y, startX: event.clientX,
        startY: event.clientY, startLeft: viewport.scrollLeft, startTop: viewport.scrollTop, moved: false }
    })
    handle.addEventListener('pointermove', event => {
      const state = drag
      if (!state || state.pointer !== event.pointerId) return
      const deltaX = event.clientX - state.startX
      const deltaY = event.clientY - state.startY
      if (!state.moved && Math.hypot(deltaX, deltaY) < 3) return
      state.moved = true
      root.dataset.dragging = 'true'
      const rect = viewport.getBoundingClientRect()
      if (event.clientX > rect.right - 24) viewport.scrollLeft += 14
      if (event.clientX < rect.left + 24) viewport.scrollLeft -= 14
      if (event.clientY > rect.bottom - 24) viewport.scrollTop += 14
      if (event.clientY < rect.top + 24) viewport.scrollTop -= 14
      state.x = quantize(block.x + (deltaX + viewport.scrollLeft - state.startLeft) / zoom, 3000)
      state.y = quantize(block.y + (deltaY + viewport.scrollTop - state.startTop) / zoom, 2000)
      if (state.x + cardWidth + 70 > width || state.y + card.offsetHeight + 70 > height) {
        width = Math.max(width, state.x + cardWidth + 70)
        height = Math.max(height, state.y + card.offsetHeight + 70)
        sizePlane()
      }
      position(card, state.x, state.y)
      schedule()
    })
    handle.addEventListener('pointerup', event => {
      const state = drag
      if (!state || state.pointer !== event.pointerId) return
      drag = null
      delete root.dataset.dragging
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
      if (state.moved && (state.x !== block.x || state.y !== block.y)) current.move(block.id, state.x, state.y)
      else current.select(block.id)
    })
    const stop = (event: PointerEvent) => {
      if (drag?.pointer !== event.pointerId) return
      drag = null
      delete root.dataset.dragging
      position(card, block.x, block.y)
      schedule()
    }
    handle.addEventListener('pointercancel', stop)
    handle.addEventListener('lostpointercapture', stop)
    handle.addEventListener('click', event => { if (event.detail === 0) current.select(block.id) })
    handle.addEventListener('keydown', event => {
      const dirs: Record<string, readonly [number, number]> = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      }
      const action = dirs[event.key]
      if (!action) return
      event.preventDefault()
      const distance = event.shiftKey ? 24 : 8
      current.move(block.id, quantize(block.x + distance * action[0], 3000),
        quantize(block.y + distance * action[1], 2000))
    })
  }

  function connectionPort(block: Block, port: Port, direction: 'in' | 'out'): HTMLButtonElement {
    const item = button('wb-canvas__port wb-canvas__port--' + direction, '')
    const key = jackKey(block.id, port.id)
    const display = lang(port.label)
    item.dataset[direction] = key
    item.dataset.kind = port.type
    item.dataset.wbFocus = direction + '.' + key
    item.setAttribute('aria-label', block.id + ' · ' + lang(words[direction]) + ' · ' + display + ' · ' + port.type)
    item.title = display + ' · ' + port.type
    const dot = el('span', 'wb-canvas__dot')
    dot.setAttribute('aria-hidden', 'true')
    const text = el('span', 'wb-canvas__port-name', display)
    item.append(dot, text)
    if (direction === 'out') {
      outs.set(key, item)
      item.addEventListener('click', () => {
        if (origin && key === jackKey(origin.node, origin.port)) setOrigin(null)
        else setOrigin({ node: block.id, port: port.id })
      })
    } else {
      ins.set(key, item)
      item.addEventListener('click', () => {
        if (!origin) { current.select(block.id); return }
        const edge = { fromNode: origin.node, fromPort: origin.port, toNode: block.id, toPort: port.id }
        selectCleared()
        current.connect(edge)
      })
    }
    return item
  }
  function valuesFor(id: string): string[] {
    if (!current.values) return []
    const output = current.values[id]
    if (output && Object.keys(output).length > 0) return Object.values(output).map(fmt)
    const sink = current.graph.nodes.find(node => node.id === id)?.type === 'output'
    const incoming = sink ? current.graph.edges.find(edge => edge.toNode === id) : undefined
    const value = incoming ? current.values[incoming.fromNode]?.[incoming.fromPort] : undefined
    return value === undefined ? [] : [fmt(value)]
  }
  function renderBlock(block: Block) {
    const def = operation(block.type)
    const name = def ? lang(def.title) : block.type
    const card = el('article', 'wb-canvas__node')
    card.dataset.node = block.id
    card.dataset.selected = String(current.selected === block.id)
    card.setAttribute('aria-label', block.id + ' · ' + name)
    position(card, block.x, block.y)
    const handle = button('wb-canvas__node-title', '')
    handle.dataset.nodeTitle = block.id
    handle.dataset.wbFocus = 'node.' + block.id
    handle.setAttribute('aria-label', name + ' · ' + block.id + ' · ' + lang(words.drag))
    handle.setAttribute('aria-pressed', String(current.selected === block.id))
    handle.title = name + ' · ' + lang(words.drag)
    const nameCell = el('span', undefined, name)
    handle.append(nameCell, el('code', undefined, block.id))
    card.append(handle)
    engageDrag(handle, card, block)
    const portRows = el('div', 'wb-canvas__ports')
    const number = Math.max(def?.inputs.length ?? 0, def?.outputs.length ?? 0)
    for (let i = 0; i < number; i++) {
      const row = el('div', 'wb-canvas__port-row')
      const input = def?.inputs[i], output = def?.outputs[i]
      row.append(input ? connectionPort(block, input, 'in') : el('span'),
        output ? connectionPort(block, output, 'out') : el('span'))
      portRows.append(row)
    }
    if (number > 0) card.append(portRows)
    const result = valuesFor(block.id).join(' · ')
    const parameter = excerpt(block.param.trim())
    if (result || parameter) {
      const reading = el('code', 'wb-canvas__reading', result || parameter)
      reading.dataset.nodePreview = block.id
      reading.dataset.output = String(Boolean(result))
      reading.title = (result || parameter).slice(0, 256)
      card.append(reading)
    }
    cards.set(block.id, card)
    return card
  }
  function update(next: CanvasProps) {
    if (disposed) return
    const activeElement = document.activeElement
    const focusKey = activeElement && plane.contains(activeElement) ? activeElement.getAttribute('data-wb-focus') : null
    current = next
    if (drag) {
      if (drag.handle.hasPointerCapture(drag.pointer)) drag.handle.releasePointerCapture(drag.pointer)
      drag = null
      delete root.dataset.dragging
    }
    cards.clear(); ins.clear(); outs.clear()
    for (const card of plane.querySelectorAll('.wb-canvas__node')) card.remove()
    const nodes = document.createDocumentFragment()
    for (const block of current.graph.nodes) nodes.append(renderBlock(block))
    plane.append(nodes)
    notice.hidden = current.graph.nodes.length > 0
    if (origin && !outs.has(jackKey(origin.node, origin.port))) origin = null
    if (selectedWire && !current.graph.edges.some(edge => wireKey(edge) === wireKey(selectedWire!))) selectedWire = null
    syncCopy()
    bounds()
    drawWires()
    const chosen = current.selected ? valuesFor(current.selected) : []
    previewCode.textContent = chosen.length ? chosen.join(' · ') : lang(words.inspect)
    preview.hidden = !current.selected
    if (focusKey) {
      const target = [...plane.querySelectorAll<HTMLElement | SVGElement>('[data-wb-focus]')]
        .find(item => item.getAttribute('data-wb-focus') === focusKey)
      target?.focus({ preventScroll: true })
    }
    // The shell may construct this view before appending its parent to the DOM.
    schedule()
  }
  update(props)
  return {
    update,
    destroy() {
      disposed = true
      if (frame !== null) window.cancelAnimationFrame(frame)
      drag = null
      root.remove()
    },
  }
}
