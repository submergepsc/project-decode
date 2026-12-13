import { useEffect, useId, useRef, useState } from 'react'
import {
  coordinates, findRoute, isLabId, isMain, labIds, lengthOf, links, mapHeight, mapWidth, pointAt, polyline,
} from './map-model'
import type { LabId, Point } from './map-model'
import { LabArtwork } from './terrain'
import './style.css'

type Lang = 'zh' | 'en'
type Status = 'locked' | 'open' | 'solved' | 'assisted'
interface Node {
  readonly id: string
  readonly title: string
  readonly required: boolean
  readonly status: Status
}
interface WorldMapProps {
  readonly lang: Lang
  readonly nodes: readonly Node[]
  readonly current: string
  readonly onOpen: (id: string) => void
}
interface Movement {
  readonly id: LabId
  readonly point: Point
  readonly path: readonly Point[]
}

const text = {
  zh: {
    name: '科研禁区', main: '主线仪表', side: '支线设备', rounds: '主线核验',
    radio: '监听记录', scan: '区段校准', scene: '科研禁区仪表图',
    select: '选择一台已开放的仪表', here: '当前位置', moving: '前往',
    status: { locked: '隔离中', open: '可进入', solved: '独立核验', assisted: '辅助核验' },
    relay: [
      'R02 的急停发生在断电之前。实验室留下了进站记录，但两台仪表对同一时刻的说法并不一致。',
      '端口 V 的记录终于可读。原始数据还在，它比显示屏上的摘要可靠。',
      '编译台的结果有了复现。现在我们能把核验步骤和原始采样分开，不让一个错误解释另一个。',
      '急停是从 R03-LAB 发出的。校正后的原始记录给了我们一条更远的线索。',
    ],
    echo: [
      '入口处于隔离。正在保全虚拟路由日志。',
      '确认端口 V，记录已转入只读区。',
      '编译复测值：14。原始采样与校验程序已分别归档。',
      '仪表时钟快 14 秒。校正为 19:42:08；G4、V、RL-61，源记录指向 ZERO。',
    ],
  },
  en: {
    name: 'Restricted Lab', main: 'Mainline instrument', side: 'Optional station', rounds: 'Mainline verified',
    radio: 'Monitor log', scan: 'Zones calibrated', scene: 'Restricted Lab instrument plan',
    select: 'Select an accessible instrument', here: 'Your location', moving: 'Travelling to',
    status: { locked: 'Isolated', open: 'Accessible', solved: 'Verified', assisted: 'Assisted verification' },
    relay: [
      'R02’s emergency stop came before the blackout. The lab kept an incoming record, but two instruments disagree on when it happened.',
      'The record on port V is readable again. The raw data survived. It’s a better witness than the display summary.',
      'We can reproduce the compiler output. Now we can verify the program and the samples independently.',
      'R03-LAB issued the emergency stop. The corrected source record leads somewhere beyond the lab.',
    ],
    echo: [
      'Intake isolated. Preserving virtual routing logs.',
      'Port V confirmed. Record moved to the read-only area.',
      'Compiler result reproduced: 14. Raw samples and verifier archived separately.',
      'Instrument clock was 14 seconds fast. Corrected time: 19:42:08. G4, V, RL-61. Source record points to ZERO.',
    ],
  },
}
const signs = { locked: '−', open: '+', solved: '✓', assisted: '≈' } as const
const reverseLabel = new Set<LabId>(['P35'])
const cleared = (status: Status | undefined) => status === 'solved' || status === 'assisted'

function Analyst({ point, moving }: { point: Point; moving: boolean }) {
  return <g className="lab-world__analyst" transform={`translate(${point[0]} ${point[1] - 21})`} data-moving={moving}>
    <ellipse rx="17" ry="7" cy="15" fill="#5dd7b9" fillOpacity=".16" stroke="#9cf0d9" />
    <path d="M-10-2-6-9H6l4 7-3 10H-7Z" fill="#1a4337" stroke="#d3ffea" strokeWidth="1.35" />
    <path d="M-6-2H6M-4 3h2m4 0h2" stroke="#9debd4" strokeWidth="1.45" />
    <path d="M-13 2h-3m29 0h3m-16-11v-4" stroke="#c49de3" strokeWidth="1.35" />
  </g>
}

export function WorldMap({ lang, nodes, current, onOpen }: WorldMapProps) {
  const section = useId()
  const artId = section.replace(/[^A-Za-z0-9_-]/g, '') + '-r03'
  const copy = text[lang]
  const [inspect, setInspect] = useState<LabId | null>(null)
  const [transit, setTransit] = useState<Movement | null>(null)
  const frame = useRef<number | null>(null)
  const map = new Map(nodes.map(node => [node.id, node]))
  const canPass = (id: LabId) => {
    const node = map.get(id)
    return Boolean(node && node.status !== 'locked')
  }
  const start = isLabId(current) && canPass(current) ? current : 'P26'
  const west = canPass('P30')
  const east = canPass('P35')
  // The playtest can reveal the whole map; Relay still speaks only to completed story checkpoints.
  const script = !cleared(map.get('P26')?.status) ? 0 : !cleared(map.get('P30')?.status) ? 1 : !cleared(map.get('P35')?.status) ? 2 : 3
  const restored = labIds.filter(id => isMain(id) && cleared(map.get(id)?.status)).length
  const preview = map.get(inspect ?? '')
  const marker = transit?.point ?? coordinates[start]

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  function open(id: LabId) {
    if (frame.current !== null || !canPass(id)) return
    const path = findRoute(start, id, canPass)
    if (!path.length) return
    if (path.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onOpen(id)
      return
    }
    const duration = Math.min(820, 210 + lengthOf(path) * .68)
    let first: number | undefined
    setTransit({ id, point: path[0]!, path })
    function step(now: number) {
      first ??= now
      const progress = (now - first) / duration
      if (progress >= 1) {
        frame.current = null
        setTransit(null)
        onOpen(id)
      } else {
        setTransit({ id, point: pointAt(path, progress)!, path })
        frame.current = requestAnimationFrame(step)
      }
    }
    frame.current = requestAnimationFrame(step)
  }

  return <section className="lab-world" aria-labelledby={section + '-heading'}>
    <div className="lab-world__head">
      <div className="lab-world__heading"><span>R03</span><h2 id={section + '-heading'}>{copy.name}</h2></div>
      <details className="lab-world-log">
        <summary>{copy.radio}<span aria-hidden="true">↘</span></summary>
        <div className="lab-world-log__body">
          <p><b>Relay</b>{copy.relay[script]}</p>
          <p><b>Echo</b>{copy.echo[script]}</p>
        </div>
      </details>
    </div>
    <div className="lab-world__stage" aria-label={copy.scene} aria-busy={Boolean(transit)}>
      <svg aria-hidden="true" className="lab-world__art" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <LabArtwork id={artId} lang={lang} west={west} east={east} />
        {links.map(edge => {
          const points = polyline(edge.points)
          const revealed = canPass(edge.a) && canPass(edge.b)
          return <g key={edge.a + edge.b} className="lab-world__corridor"
            data-main={edge.main} data-unlock={revealed} data-status={map.get(edge.b)?.status ?? 'locked'}>
            <polyline className="lab-world__corridor-bed" points={points} />
            <polyline className="lab-world__corridor-lit" points={points} />
            {revealed && edge.points.slice(1, -1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" />)}
          </g>
        })}
        {transit && <polyline className="lab-world__route" points={polyline(transit.path)} />}
        <Analyst point={marker} moving={Boolean(transit)} />
      </svg>
      {labIds.map(id => {
        const node = map.get(id)
        if (!node) return null
        const [x, y] = coordinates[id]
        const primary = node.required || isMain(id)
        const state = copy.status[node.status]
        return <button type="button" key={id} className="lab-world__station" data-map-id={id}
          data-map-status={node.status} data-main={primary} data-reverse={reverseLabel.has(id)}
          data-travel={transit?.id === id}
          style={{ left: `${x * 100 / mapWidth}%`, top: `${y * 100 / mapHeight}%` }}
          aria-disabled={node.status === 'locked' || undefined}
          aria-current={id === start ? 'location' : undefined}
          aria-label={`${id} ${node.title} · ${state} · ${primary ? copy.main : copy.side}${id === start ? ` · ${copy.here}` : ''}`}
          onPointerEnter={() => setInspect(id)}
          onPointerLeave={event => { if (event.currentTarget !== document.activeElement) setInspect(null) }}
          onFocus={() => setInspect(id)} onBlur={() => setInspect(null)}
          onClick={() => open(id)}>
          <span aria-hidden="true" className="lab-world__port">{signs[node.status]}</span>
          <span aria-hidden="true" className="lab-world__tag"><b>{id}</b><span className="lab-world__name">{node.title}</span></span>
        </button>
      })}
    </div>
    <div className="lab-world__foot">
      <div className="lab-world__notice" role="status">
        {transit ? <><strong>{copy.moving}</strong><span>{map.get(transit.id)?.title}</span></> :
          preview ? <><strong>{preview.id} · {preview.title}</strong><span>{copy.status[preview.status]}</span></> :
            <span>{copy.select}</span>}
      </div>
      <div className="lab-world__meters">
        <span className="lab-world__scan">{copy.scan} <b>{1 + Math.min(script, 2)} / 3</b></span>
        <span>{copy.rounds} <b>{restored} / 3</b></span>
      </div>
    </div>
  </section>
}
