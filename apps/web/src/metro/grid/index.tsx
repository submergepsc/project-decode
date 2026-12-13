import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device'
import {
  downstream, energyBudget, energyNodes, energyRelays, energyWires, gridRules,
  readRotation, readRoute, readSwitch, rotationGoal, rotationLimit, rotationSquares,
  rotationStart, rotationZones, switchGoal, switchInitial, switchLimit, switchNodes, switchWires,
} from './rules'
import type { EnergyNode, RotationZone, SwitchNode } from './rules'
import './style.css'

type Lang = PanelProps['lang']
const tr = (lang: Lang, zh: string, en: string) => lang === 'zh' ? zh : en
const local = (lang: Lang, pair: Pair) => pair[lang === 'zh' ? 0 : 1]
type Point = readonly [x: number, y: number]
const graphWidth = 600
const graphHeight = 210
const switchPoints: Record<SwitchNode, Point> = {
  A: [46,53], B: [46,153], C: [206,49], D: [206,120],
  E: [361,49], F: [361,179], G: [550,63], H: [550,151],
}
const energyPoints: Record<EnergyNode, Point> = {
  S: [41,104], A: [151,57], B: [151,154], C: [262,40], D: [262,108],
  E: [359,161], F: [458,96], G: [557,105],
}
const switchBends: Record<string, number> = { AE: -57, BF: 59, CG: 59, DG: 12, DH: 12 }
const energyBends: Record<string, number> = { CG: -58, DG: 38, EF:44, EG: 70, DF: -5, BE: 30 }

function geometry(start: Point, end: Point, bend: number) {
  const x = end[0] - start[0], y = end[1] - start[1]
  const scale = Math.hypot(x,y)
  const ux = x / scale, uy = y / scale
  const a = [start[0] + ux * 16, start[1] + uy * 16]
  const b = [end[0] - ux * 18, end[1] - uy * 18]
  const c = [(start[0] + end[0]) / 2 - uy * bend, (start[1] + end[1]) / 2 + ux * bend]
  const p = [a[0]! / 4 + c[0]! / 2 + b[0]! / 4, a[1]! / 4 + c[1]! / 2 + b[1]! / 4]
  return { path: `M ${a.join(' ')} Q ${c.join(' ')} ${b.join(' ')}`, p }
}

function Track({ a,b,bend,cost,active,marker }: {
  a: Point; b: Point; bend: number; cost?: number; active: boolean; marker: string
}) {
  const wire = geometry(a,b,bend)
  return <g className="mxg-wire" data-lit={active}>
    <path d={wire.path} markerEnd={'url(#' + marker + ')'} />
    {cost !== undefined && <g transform={`translate(${wire.p.join(' ')})`}>
      <rect x="-9" y="-9" width="18" height="18" rx="4" />
      <text textAnchor="middle" y="4">{cost}</text>
    </g>}
  </g>
}

function Arrow({ id }: { id: string }) {
  return <defs><marker id={id} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto">
    <path d="M0 0 8 4 0 8 2.4 4Z" fill="#bfa483" />
  </marker></defs>
}

function Graph({ children, label }: { children: ReactNode; label: string }) {
  return <svg className="mxg-drawing" viewBox={`0 0 ${graphWidth} ${graphHeight}`}
    preserveAspectRatio="none" role="img" aria-label={label}>{children}</svg>
}
const place = ([x,y]: Point) => ({ left: (100 * x / graphWidth) + '%', top: (100 * y / graphHeight) + '%' })
const inkName = (lang: Lang, ink: string) => ink === '1' ? tr(lang, '黑','black') : tr(lang,'白','white')

function SwitchPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const id = 'mxg-' + useId().replace(/[^A-Za-z0-9_-]/g,'')
  const [selected, choose] = useState<SwitchNode>('A')
  const read = readSwitch(draft)
  const state = read?.color ?? switchInitial
  const shots = read?.shots ?? []
  const reachable = downstream(selected)
  const color = (ink: 0 | 1) => {
    const prefix = read ? draft : ''
    setDraft(prefix + selected + ink)
  }
  return <section className="mxg-panel" aria-label={tr(lang,'黑白棋传播台','DUAL-COLOR RELAY')}>
    <header className="mxg-header"><span>{tr(lang,'定向继电器','ONE-WAY RELAYS')} / P18</span>
      <strong>{tr(lang,'脉冲余量','PULSES LEFT')} {switchLimit - shots.length} / {switchLimit}</strong></header>
    <div className="mxg-network">
      <Graph label={tr(lang,'箭头表示脉冲传播方向','Arrows show the direction of propagation')}>
        <Arrow id={id} />
        {switchWires.map(([a,b]) => <Track key={a+b} a={switchPoints[a]} b={switchPoints[b]} marker={id}
          bend={switchBends[a+b] ?? 0} active={reachable.has(a) && reachable.has(b)} />)}
      </Graph>
      {switchNodes.map((node,i) => <button type="button" key={node} data-grid-node={node} className="mxg-switch"
        aria-pressed={selected === node} style={place(switchPoints[node])} data-impact={reachable.has(node)}
        aria-label={node + ' · ' + tr(lang,'当前 ','now ') + inkName(lang,state[i] ?? '0')
          + ' / ' + tr(lang,'目标 ','target ') + inkName(lang,switchGoal[i] ?? '0')}
        data-matched={state[i] === switchGoal[i]} onClick={() => choose(node)}>
        <b>{node}</b><span><i data-ink={state[i]} /><i data-ink={switchGoal[i]} /></span>
      </button>)}
    </div>
    <div className="mxg-controls">
      <div className="mxg-inline"><span className="mxg-eyebrow">{tr(lang,'发射点','DRIVER')} {selected}</span>
        {([1,0] as const).map(ink => <button type="button" key={ink} data-grid-pulse={ink} className="mxg-button"
          disabled={disabled || shots.length >= switchLimit} onClick={() => color(ink)}>
          <i className="mxg-ink" data-ink={ink} />{inkName(lang,String(ink))}
        </button>)}</div>
      <div className="mxg-inline mxg-history" aria-label={tr(lang,'脉冲历史','Pulse log')}>
        {Array.from({length: switchLimit}, (_,i) => <code key={i}>{shots[i] ? shots[i]!.node + '·' + shots[i]!.color : '—'}</code>)}
      </div>
    </div>
    <p className="mxg-note">{tr(lang,'每个节点：左灯是当前色，右灯是目标色。琥珀高亮表示当前源能覆盖的节点。',
      'At each node: left is current, right is target. Amber highlights the nodes reached by the selected source.')}</p>
  </section>
}

function EnergyPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const id = 'mxg-' + useId().replace(/[^A-Za-z0-9_-]/g,'')
  const route = readRoute(draft) ?? { path: ['S'] as const, relay: false, cost: 0 }
  const last = route.path.at(-1)
  const options = energyWires.filter(([from]) => from === last)
  const savedPath = route.path.join('')
  const isOver = route.cost > energyBudget
  const isRelay = (node: EnergyNode) => energyRelays.some(relay => node === relay)
  return <section className="mxg-panel" aria-label={tr(lang,'低压供电路由台','LOW-VOLTAGE ROUTER')}>
    <header className="mxg-header"><span>{tr(lang,'配电路径','POWER CONDUITS')} / P21</span>
      <strong data-over={isOver}>{route.cost} / {energyBudget} EU · {
        route.relay ? tr(lang,'中继在线','RELAY ONLINE') : tr(lang,'等待中继','RELAY PENDING')
      }</strong></header>
    <div className="mxg-network">
      <Graph label={tr(lang,'有向供电图；边上的数字是能耗','Directed network. Labels show energy cost.')}>
        <Arrow id={id} />
        {energyWires.map(([a,b,cost]) => <Track key={a+b} a={energyPoints[a]} b={energyPoints[b]} marker={id}
          cost={cost} bend={energyBends[a+b] ?? 0} active={savedPath.includes(a+b)} />)}
      </Graph>
      {energyNodes.map(node => <span key={node} className="mxg-energy-node" data-current={node === last}
        data-relay={isRelay(node)} style={place(energyPoints[node])}>{node}{isRelay(node) ? '◆' : ''}</span>)}
    </div>
    <div className="mxg-controls">
      <strong className="mxg-route">{route.path.join(' → ')}</strong>
      <div className="mxg-inline">
        {options.map(([a,b,cost]) => <button type="button" key={a+b} data-grid-route={a+b} className="mxg-button"
          disabled={disabled} onClick={() => setDraft(savedPath + b)}>{a}→{b} <small>{cost} EU</small></button>)}
        {last === 'G' && <span className="mxg-eyebrow">{tr(lang,'已抵达 G','G REACHED')}</span>}
      </div>
    </div>
    <details className="mxg-links">
      <summary>{tr(lang,'导线清单：查看每段方向与能耗','Conduit register: all directions and costs')}</summary>
      <dl>{energyNodes.filter(node => node !== 'G').map(node => <div key={node}><dt>{node}</dt><dd>
        {energyWires.filter(([from]) => from === node).map(([,to,cost]) => to + ':' + cost).join(' · ')}
      </dd></div>)}</dl>
    </details>
  </section>
}

const zoneNames: Record<RotationZone, Pair> = {
  a: ['左上','Upper left'], b: ['右上','Upper right'], c: ['左下','Lower left'], d: ['右下','Lower right'],
}
const tileChar = (glyph: string) => Number(glyph)

function RotationPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [zone, focus] = useState<RotationZone>('a')
  const read = readRotation(draft)
  const board = read ?? rotationStart
  const affected: readonly number[] = rotationSquares[zone]
  const change = (step: string) => {
    setDraft((read ? draft : '') + step)
  }
  return <section className="mxg-panel" aria-label={tr(lang,'旋转缓存面板','ROTATING MEMORY BANK')}>
    <header className="mxg-header"><span>{tr(lang,'轴承矩阵','BEARING MATRIX')} / P24</span>
      <strong>{tr(lang,'已归位','IN PLACE')} {
        [...board].filter((piece,i) => piece === rotationGoal[i]).length
      } / 9</strong></header>
    <div className="mxg-rotor-layout">
      <div className="mxg-rotor" aria-label={tr(lang,'当前存储片','Current tile order')}>
        {[...board].map((glyph,i) => <span key={i} data-rotor-cell={i} data-active={affected.includes(i)}
          data-match={glyph === rotationGoal[i]}><small>{tr(lang,'槽','SLOT')} {i+1}</small><b>{tileChar(glyph)}</b></span>)}
      </div>
      <div className="mxg-spinners">
        {rotationZones.map((next,i) => <div key={next} className="mxg-spinner" data-active={zone === next}
          onPointerEnter={() => focus(next)} onFocus={() => focus(next)}>
          <span className="mxg-eyebrow">0{i+1} · {local(lang,zoneNames[next])}</span>
          <div className="mxg-inline">
            <button type="button" data-grid-rotate={next} className="mxg-button"
              aria-label={local(lang,zoneNames[next]) + ' · ' + tr(lang,'顺时针','clockwise')}
              disabled={disabled || (read !== null && draft.length >= rotationLimit)} onClick={() => change(next)}>↻</button>
            <button type="button" data-grid-rotate={next.toUpperCase()} className="mxg-button"
              aria-label={local(lang,zoneNames[next]) + ' · ' + tr(lang,'逆时针','counterclockwise')}
              disabled={disabled || (read !== null && draft.length >= rotationLimit)} onClick={() => change(next.toUpperCase())}>↺</button>
          </div>
        </div>)}
      </div>
    </div>
    <p className="mxg-note">{read !== null && draft.length >= rotationLimit
      ? tr(lang,'已转动 128 次，可验证、撤销或重置。','128 turns recorded. Verify, undo, or reset.')
      : tr(lang,'高亮是所选 2×2 面片；数字槽位的顺序从左到右、从上到下。','Highlight: selected 2×2 sheet. Slot numbers run left to right, top to bottom.')}</p>
  </section>
}

export const gridDevices: readonly Device[] = [
  {
    id: 'P18', title: ['黑白棋网络','Monochrome Relay'], difficulty: 'D3', ...gridRules.P18, Panel: SwitchPanel,
    goal: ['最多发射三次脉冲，每次任选黑或白，让各继电器的左灯与右侧目标灯一致。','Match every relay’s target in at most three pulses. Choose black or white for each pulse.'],
    rules: [
      ['点击继电器选择发射点，发送黑或白。脉冲覆盖该点和所有沿箭头可达的节点；后发颜色覆盖先前颜色。','Select any relay and send black or white. The pulse recolors its source and every downstream node. Later pulses overwrite earlier pulses.'],
      ['左灯为当前颜色，右灯为目标。只有箭头正向可以传递；最多发射三次。','The left lamp is current; the right lamp is target. Pulses only move along the arrows. Three shots maximum.'],
    ],
    hints: [
      ['先找没有入线的节点。别处的脉冲到不了它。','Start with nodes that have no incoming wires. Other nodes cannot reach them.'],
      ['A、B 只受自己的脉冲控制，每处必须发射一次黑色。','A and B control themselves. Each must send a black pulse.'],
      ['A、B 都点黑后，比较应该恢复成白色的三个节点。','After firing A and B, identify the three nodes that need to return to white.'],
      ['最后一色必须从这三点中最高的上游出发，同时不能污染另一路。','The final pulse must reach exactly those nodes without changing the other branch.'],
      ['从 C 发白会覆盖 C、E、G，且不会倒流至 D。','A white pulse at C covers C, E, and G, but cannot flow back to D.'],
      ['从 A、B 各发射一次黑色（先后不限），再从 C 发射白色。','Fire black from A and B in either order, then white from C.'],
    ],
    archive: ['继电器两侧图案已对齐。反灌故障已隔离。','The paired relay patterns agree. Backfeed fault isolated.'],
  },
  {
    id: 'P21', title: ['能源迷宫','Power Conduit Maze'], difficulty: 'D3', ...gridRules.P21, Panel: EnergyPanel,
    goal: ['从 S 向 G 供电，先经过 C 或 E，且总能耗不超过 9 EU。','Connect S to G through C or E, within a 9 EU budget.'],
    rules: [
      ['箭头规定导线方向，数字为能耗。沿任一已连接导线前进，累计所选边的能耗。','Arrows set conduit direction and numbers show cost. Travel only on connected links and add their costs.'],
      ['至少经过一个带 ◆ 的供电中继 C 或 E，最终抵达 G；不要求最短路线。','Visit at least one ◆ relay, C or E, before reaching G. Any route in budget works.'],
    ],
    hints: [
      ['先记住预算，也别漏了中继条件。','Track the budget and the relay requirement separately.'],
      ['从 G 倒推：从 F 抵达只花 2 EU，其他直连更贵。','Work backward from G. F costs only 2 EU; the other direct links cost more.'],
      ['因此若从 F 接入，抵达 F 时只可累计 7 EU。','To enter from F, reach it after spending at most 7 EU.'],
      ['经 C 去 F 的连接只需 1；经 E 去 F 则需 2。','C to F costs 1; E to F costs 2.'],
      ['从 S 经 A 到 C 花 6 EU，可以正好从 F 接入 G。','S through A to C costs 6 EU, exactly enough for F and then G.'],
      ['可走 S → A → C → F → G，能耗 2 + 4 + 1 + 2 = 9 EU。','Take S → A → C → F → G: 2 + 4 + 1 + 2 = 9 EU.'],
    ],
    archive: ['配电中继锁相成功。G 站恢复稳定电压。','Power relay synchronized. G now has stable voltage.'],
  },
  {
    id: 'P24', title: ['旋转记忆','Rotary Memory'], difficulty: 'D3', ...gridRules.P24, Panel: RotationPanel,
    goal: ['转动重叠的 2×2 面片，将九枚存储片按编号复位。','Rotate overlapping 2×2 sheets to restore the nine tiles to numeric order.'],
    rules: [
      ['每个旋钮控制一块 2×2 面片：↻ 顺时针、↺ 逆时针，每次转 90°。面片重叠，共用同一套存储片。','Each dial rotates its overlapping 2×2 sheet by 90°. Use ↻ clockwise or ↺ counterclockwise. Shared positions move with the selected sheet.'],
      ['最终从左到右、从上到下应为 1 到 9。操作顺序不限；日志最多记录 128 次转动。','The final board must show 1 through 9 in row-major order. Any order works; the log holds up to 128 turns.'],
    ],
    hints: [
      ['每个外角只会被一个旋钮改变。','Only one dial can change each outer corner.'],
      ['同一个旋钮顺转和逆转可以相互抵消。','A clockwise turn is canceled by a counterclockwise turn on the same dial.'],
      ['确认编号实际被传到哪里，不要只看有几格已经归位。','Follow where a tile moves, rather than counting how many are already in place.'],
      ['左下角的 7 可通过左下盘逆转归位，并影响中心区域。','A lower-left counterclockwise turn restores tile 7 and shifts the central area.'],
      ['左下之后，尝试逆转右上，再逆转右下。','After lower left, turn upper right, then lower right, both counterclockwise.'],
      ['全用逆时针，依次转左下、右上、右下、左上。','Turn lower left, upper right, lower right, then upper left, all counterclockwise.'],
    ],
    archive: ['九个存储槽位复原。机械主控的旧记忆可读。','All nine slots restored. The machine core’s historical memory is readable.'],
  },
]
