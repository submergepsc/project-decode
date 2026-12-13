import { useEffect, useId, useRef, useState } from 'react'
import {
  coordinates, findRoute, isMain, isMetroId, lengthOf, links, mapHeight, mapWidth, metroIds, pointAt, polyline,
} from './map-model'
import type { MetroId, Point } from './map-model'
import { FoundryArtwork } from './terrain'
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
interface Transit {
  readonly id: MetroId
  readonly point: Point
  readonly path: readonly Point[]
}

const text = {
  zh: {
    name: '机械都市', main: '主线设备', side: '支线设备', rounds: '主线恢复',
    role: '调度频道', scan: '区域扫描', scene: '机械都市轨道图',
    start: '选择一个已解锁的站点', current: '当前位置', travel: '沿轨前往',
    status: { locked: '隔离中', open: '可进入', solved: '独立恢复', assisted: '辅助恢复' },
    relay: [
      '这里是 Relay。废墟的回音就是从这条铁路送出的。信号里能听见空车经过。',
      '吊机已经离地。调度中心还在记录那一刻的压力曲线，像在反复检查一件事。',
      '两块数码管同时亮了，装配线也有了回声。主控台那边，终于有人接线。',
      '城市重新有了算力。这一次，收音机里听到的是科研禁区的声音。',
    ],
    echo: [
      '检测到港区断电。调度协议因失序中断。',
      '调度记录保全。协议确认：先稳压，再起吊。',
      '双通道校验保全。左侧 L3，右侧 R5。',
      '本地计算设施同步。检出一个不属于本区的异常日志。',
    ],
  },
  en: {
    name: 'Mechanical City', main: 'Mainline station', side: 'Optional station', rounds: 'Mainline restored',
    role: 'Dispatch channel', scan: 'Survey', scene: 'Mechanical City track plan',
    start: 'Select an accessible station', current: 'Your location', travel: 'Travelling to',
    status: { locked: 'Isolated', open: 'Accessible', solved: 'Restored', assisted: 'Assisted restore' },
    relay: [
      'Relay here. The echo from the ruins came across this railway. You can hear an empty carriage roll through the signal.',
      'The load is finally off the ground. Dispatch keeps replaying the pressure trace from that moment, like it’s checking something.',
      'Both displays lit at once. The foundry answered, and someone finally picked up at the core.',
      'The city has its compute back. This time, the voice on the radio is from the research exclusion zone.',
    ],
    echo: [
      'Yard power is out. A sequencing fault interrupted dispatch.',
      'Dispatch record secured. Confirmed protocol: stabilize pressure before lifting.',
      'Dual-channel readout secured. L3 on the left, R5 on the right.',
      'Local compute synchronized. An anomalous log does not belong to this sector.',
    ],
  },
}
const statusSign = { locked: '−', open: '+', solved: '✓', assisted: '≈' } as const
const reverse = new Set<MetroId>(['P23', 'P25'])
const done = (status: Status | undefined) => status === 'solved' || status === 'assisted'

function Tram({ point, moving }: { point: Point; moving: boolean }) {
  return <g className="metro-world__tram" data-moving={moving} transform={`translate(${point[0]} ${point[1] - 19})`}>
    <path d="M-11 5H11l4 4v6H-15V9Z" fill="#4b3523" stroke="#f9d09c" />
    <path d="M-8 5v-9H8v9" fill="#3d2b22" stroke="#f8d3a1" />
    <path d="M-4-1H4m-11 8H7" stroke="#fde1ae" strokeWidth="2" />
    <path d="M-10 12H-7m14 0h3" stroke="#ffd588" strokeWidth="2.8" />
    <circle cx="-8" cy="15" r="2.5" fill="#26515c" stroke="#b8cbd0" />
    <circle cx="8" cy="15" r="2.5" fill="#26515c" stroke="#b8cbd0" />
  </g>
}

export function WorldMap({ lang, nodes, current, onOpen }: WorldMapProps) {
  const section = useId()
  const artId = section.replace(/[^A-Za-z0-9_-]/g, '') + '-r02'
  const copy = text[lang]
  const [inspect, setInspect] = useState<MetroId | null>(null)
  const [transit, setTransit] = useState<Transit | null>(null)
  const frame = useRef<number | null>(null)
  const map = new Map(nodes.map(node => [node.id, node]))
  const canPass = (id: MetroId) => {
    const node = map.get(id)
    return Boolean(node && node.status !== 'locked')
  }
  const start = isMetroId(current) && canPass(current) ? current : 'P16'
  const west = canPass('P20')
  const east = canPass('P25')
  // The playtest can reveal the whole map; Relay still speaks only to completed story checkpoints.
  const script = !done(map.get('P16')?.status) ? 0 : !done(map.get('P20')?.status) ? 1 : !done(map.get('P25')?.status) ? 2 : 3
  const restored = metroIds.filter(id => isMain(id) && done(map.get(id)?.status)).length
  const preview = map.get(inspect ?? '')
  const tram = transit?.point ?? coordinates[start]

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  function travelTo(id: MetroId) {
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
    function tick(now: number) {
      first ??= now
      const progress = (now - first) / duration
      if (progress >= 1) {
        frame.current = null
        setTransit(null)
        onOpen(id)
      } else {
        setTransit({ id, point: pointAt(path, progress)!, path })
        frame.current = requestAnimationFrame(tick)
      }
    }
    frame.current = requestAnimationFrame(tick)
  }

  return <section className="metro-world" aria-labelledby={section + '-map-heading'}>
    <div className="metro-world__head">
      <div className="metro-world__heading">
        <span>R02</span>
        <h2 id={section + '-map-heading'}>{copy.name}</h2>
      </div>
      <details className="metro-brief">
        <summary>{copy.role}<span aria-hidden="true">↘</span></summary>
        <div className="metro-brief__body">
          <p><b>Relay</b>{copy.relay[script]}</p>
          <p><b>Echo</b>{copy.echo[script]}</p>
        </div>
      </details>
    </div>
    <div className="metro-world__stage" aria-label={copy.scene} aria-busy={Boolean(transit)}>
      <svg aria-hidden="true" className="metro-world__art" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <FoundryArtwork id={artId} lang={lang} west={west} east={east} />
        {links.map(edge => {
          const state = map.get(edge.b)?.status ?? 'locked'
          const visible = canPass(edge.a) && canPass(edge.b)
          const points = polyline(edge.points)
          return <g key={edge.a + edge.b} className="metro-world__track" data-main={edge.main}
            data-unlock={visible} data-status={state}>
            <polyline className="metro-world__ballast" points={points} />
            <polyline className="metro-world__ties" points={points} />
            <polyline className="metro-world__rails" points={points} />
            {visible && edge.points.slice(1, -1).map(([x, y], index) =>
              <circle key={index} cx={x} cy={y} r="2.4" />)}
          </g>
        })}
        {transit && <polyline className="metro-world__route" points={polyline(transit.path)} />}
        <Tram point={tram} moving={Boolean(transit)} />
      </svg>
      {metroIds.map(id => {
        const node = map.get(id)
        if (!node) return null
        const [x, y] = coordinates[id]
        const primary = node.required || isMain(id)
        const state = copy.status[node.status]
        return <button type="button" key={id} className="metro-world__station" data-map-id={id}
          data-map-status={node.status} data-main={primary} data-reverse={reverse.has(id)}
          data-travel={transit?.id === id}
          style={{ left: `${x * 100 / mapWidth}%`, top: `${y * 100 / mapHeight}%` }}
          aria-disabled={node.status === 'locked' || undefined}
          aria-current={id === start ? 'location' : undefined}
          aria-label={`${id} ${node.title} · ${state} · ${primary ? copy.main : copy.side}${id === start ? ` · ${copy.current}` : ''}`}
          onPointerEnter={() => setInspect(id)}
          onPointerLeave={event => { if (event.currentTarget !== document.activeElement) setInspect(null) }}
          onFocus={() => setInspect(id)} onBlur={() => setInspect(null)}
          onClick={() => travelTo(id)}>
          <span aria-hidden="true" className="metro-world__port">{statusSign[node.status]}</span>
          <span aria-hidden="true" className="metro-world__tag">
            <b>{id}</b><span className="metro-world__name">{node.title}</span>
          </span>
        </button>
      })}
    </div>
    <div className="metro-world__foot">
      <div className="metro-world__notice" role="status">
        {transit ? <><strong>{copy.travel}</strong><span>{map.get(transit.id)?.title}</span></> :
          preview ? <><strong>{preview.id} · {preview.title}</strong><span>{copy.status[preview.status]}</span></> :
            <span>{copy.start}</span>}
      </div>
      <div className="metro-world__meters">
        <span className="metro-world__scan">{copy.scan} <b>{1 + Math.min(script, 2)} / 3</b></span>
        <span>{copy.rounds} <b>{restored} / 3</b></span>
      </div>
    </div>
  </section>
}
