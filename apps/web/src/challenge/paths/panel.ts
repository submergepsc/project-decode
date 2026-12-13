import { attempt, coordinates, readBoard, readDraft, width } from './engine.ts'
import type { Lang, Pair, PanelProps, View } from '../types.ts'

const translate = (lang: Lang, pair: Pair): string => pair[lang === 'zh' ? 0 : 1]
function element<K extends keyof HTMLElementTagNameMap>(name: K, contents?: string, cssClass?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(name)
  if (contents !== undefined) node.textContent = contents
  if (cssClass) node.className = cssClass
  return node
}

function render(props: PanelProps): HTMLElement {
  const { lang, disabled } = props
  const t = (pair: Pair) => translate(lang, pair)
  const root = element('section', undefined, 'paths-panel')
  const board = readBoard(props.spec)
  if (!board) {
    root.append(element('p', t(['此寻径棋盘无法载入。', 'This route board could not be loaded.']), 'paths-error'))
    return root
  }
  const parsed = readDraft(board,props.draft)
  const route = parsed ?? [board.start]
  const current = route.at(-1)!
  const remain = board.steps - route.length + 1
  const header = element('div', undefined, 'paths-head')
  header.append(element('code','HOP RELAY / GRID 05'), element('b', t(['剩余跳数 ', 'JUMPS LEFT ']) + remain))
  root.append(header)
  const field = element('div', undefined, 'paths-field')
  const grid = element('div', undefined, 'paths-grid')
  grid.setAttribute('role','group')
  grid.setAttribute('aria-label',t(['寻径棋盘，点击下一跳的落点。', 'Routing grid. Select the destination of the next jump.']))
  grid.append(element('span','', 'paths-axis'))
  for (let i = 0; i < width; i++) grid.append(element('span',String.fromCharCode(65+i),'paths-axis'))
  const aside = element('div', undefined, 'paths-aside')
  const feedback = element('p', t(parsed ? ['点击落点，按出发格的值横跳或竖跳。', 'Choose a landing tile. The current number controls jump length.'] :
    ['坏草稿已回落为起点，重新选一步即可继续。', 'This draft was invalid. Take a new jump from the start.']), 'paths-note')
  feedback.setAttribute('role','status')
  const labels = new Map<number, Pair>([
    [board.start, ['起点', 'Start']], [board.finish, ['终点', 'Finish']],
    [board.relayA, ['中继 A', 'Relay A']], [board.relayB, ['中继 B', 'Relay B']],
  ])
  const letter = new Map([[board.start,'S'],[board.finish,'E'],[board.relayA,'A'],[board.relayB,'B']])
  for (const [index, jump] of board.tiles.entries()) {
    if (index % width === 0) grid.append(element('span',String(1+Math.floor(index/width)),'paths-axis'))
    const cell = element('button',undefined,'paths-cell')
    cell.type = 'button'
    cell.dataset.pathCell = String(index)
    cell.dataset.pathState = !jump ? 'wall' : current === index ? 'current' : route.includes(index) ? 'visited' : 'open'
    cell.disabled = disabled || jump === 0 || current === index
    if (current === index) cell.setAttribute('aria-current','step')
    const label = labels.get(index)
    cell.setAttribute('aria-label', [coordinates(index), label ? t(label) : null,
      jump ? t(['跳距 ', 'Jump distance ']) + jump : t(['阻隔', 'Wall']),
      route.includes(index) ? t(['第 ', 'Step ']) + route.indexOf(index) : null].filter(Boolean).join(' · '))
    cell.append(element('b',jump ? String(jump) : '×'))
    const glyph = letter.get(index)
    if (glyph) cell.append(element('small', glyph, 'paths-symbol'))
    if (route.includes(index)) cell.append(element('small', String(route.indexOf(index)), 'paths-index'))
    cell.addEventListener('click', () => {
      const result = attempt(board, route, index)
      if (result !== true) {
        feedback.textContent = t(result)
        feedback.dataset.pathsAlert = 'true'
        return
      }
      props.setDraft([...route.slice(1),index].join(','))
    })
    grid.append(cell)
  }
  const journey = element('div',undefined,'paths-journey')
  for (const [cell,denom] of [[board.relayA,'A'],[board.relayB,'B'],[board.finish,'E']] as const) {
    const box = element('div',undefined,'paths-marker')
    box.dataset.pathsVisited = route.includes(cell) ? 'true' : 'false'
    box.append(element('b',denom), element('span',coordinates(cell)),
      element('small', t(route.includes(cell) ? ['已到', 'Reached'] : ['待到', 'Pending'])))
    journey.append(box)
  }
  const trace = element('div',undefined,'paths-trace')
  trace.append(element('span', t(['当前路线', 'CURRENT ROUTE'])), element('code',route.map(coordinates).join(' → ')))
  aside.append(journey,trace,feedback)
  field.append(grid,aside)
  root.append(field)
  return root
}

function hints(spec: string, solution: string): readonly Pair[] {
  const b = readBoard(spec)
  const p = b && readDraft(b,solution)
  if (!b || !p || p.at(-1) !== b.finish) return [
    ['每次从出发格读跳距。', 'Read the jump length at the current tile.'],
    ['不可斜跳。', 'Diagonal jumps are not allowed.'],
    ['先过 A。', 'Reach A first.'],
    ['再过 B。', 'Reach B next.'],
    ['最后到终点。', 'Finish on the last jump.'],
    ['此棋盘没有可显示的路线。', 'There is no route to show for this board.'],
  ]
  const endChoices = b.tiles.flatMap((stride,cell) => {
    if (!stride) return []
    const dx = Math.abs(cell % width - b.finish % width)
    const dy = Math.abs(Math.floor(cell / width) - Math.floor(b.finish / width))
    return (dx === 0 || dy === 0) && dx + dy === stride ? [coordinates(cell)] : []
  })
  const first = coordinates(p[1]!)
  const aStep = p.indexOf(b.relayA)
  const bStep = p.indexOf(b.relayB)
  const middle = p.slice(aStep, bStep + 1).map(coordinates).join(' → ')
  const remaining = p.slice(bStep).map(coordinates).join(' → ')
  const entire = p.map(coordinates).join(' → ')
  return [
    ['要同时顾及跳距、A→B 顺序和总跳数，不能只沿最近的格走。', 'Plan for jump lengths, A before B, and the exact total. The closest tile is not always useful.'],
    ['从终点逆推。能直接跳到终点的格子：' + endChoices.join('、') + '。', 'Work backward from the finish. Tiles able to jump into it: ' + endChoices.join(', ') + '.'],
    ['一条合法路线的首跳落在 ' + first + '。', 'One legal route first lands on ' + first + '.'],
    ['该路线在第 ' + aStep + ' 跳到 A，第 ' + bStep + ' 跳到 B。中段是 ' + middle + '。', 'That route reaches A on jump ' + aStep + ' and B on ' + bStep + '. The middle is ' + middle + '.'],
    ['该路线从 B 到终点走 ' + remaining + '。', 'From B to the finish, that route takes ' + remaining + '.'],
    ['一条完整合法路线：' + entire + '。', 'One complete legal route: ' + entire + '.'],
  ]
}

export const view: View = {
  title: ['数跳中继', 'Hop Relay'],
  goal: ['按数字定距跳跃，依序通过 A、B，并在指定的最后一跳抵达 E。', 'Jump the indicated distances, visit relay A then B, and reach E on the required final jump.'],
  rules: [
    ['从 S 出发，每次横跳或竖跳，正好跨出发格标注的 1 或 2 格，不可斜跳或绕边。', 'Start at S. Jump horizontally or vertically by exactly the current tile’s 1 or 2. No diagonals or wrapping.'],
    ['只能落在未访问的开放格；可越过阻隔格或已访问格。', 'Land only on open, unvisited tiles. A leap may pass over a wall or visited tile.'],
    ['先到 A、再到 B，最后一跳必须落到终点 E。', 'Visit A, then B. Land on E on the exact final jump.'],
  ],
  hints, render,
};
