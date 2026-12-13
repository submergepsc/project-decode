import { useEffect, useId, useRef, useState } from 'react'
import {
  coordinates, findRoute, isMain, lengthOf, links, mapHeight, mapWidth, pointAt, polyline, worldIds,
} from './map-model'
import type { Point, WorldId } from './map-model'
import { Terrain } from './terrain'
import './style.css'

type NodeStatus = 'locked' | 'open' | 'solved' | 'assisted'
interface Node {
  readonly id: string
  readonly title: string
  readonly required: boolean
  readonly status: NodeStatus
}
interface WorldMapProps {
  readonly lang: 'zh' | 'en'
  readonly nodes: readonly Node[]
  readonly current: string
  readonly onOpen: (id: string) => void
}
interface Travel {
  readonly id: WorldId
  readonly point: Point
  readonly path: readonly Point[]
}

const glyphs: Record<NodeStatus, string> = { locked: '−', open: '＋', solved: '✓', assisted: '≈' }
const nodeStatus = {
  zh: { locked: '未解锁', open: '可接入', solved: '独立恢复', assisted: '辅助恢复' },
  en: { locked: 'Locked', open: 'Accessible', solved: 'Restored', assisted: 'Assist restored' },
} satisfies Record<WorldMapProps['lang'], Record<NodeStatus, string>>
const mapLabel = {
  zh: {
    name: '数字废墟', network: '本地链路', live: '在线', main: '主线设备', routine: '支线设备',
    enter: '选择任一已解锁设备即可前往', routes: '主线恢复', moving: '前往', you: '当前位置',
  },
  en: {
    name: 'Digital Ruins', network: 'Local link', live: 'Online', main: 'Mainline device', routine: 'Optional device',
    enter: 'Select any accessible device to travel', routes: 'Mainline restored', moving: 'Moving to', you: 'Your location',
  },
}
const reverseLabel = new Set<WorldId>(['P14', 'P15'])
const known = (id: string): id is WorldId => worldIds.some(node => node === id)
const cleared = (status: NodeStatus | undefined) => status === 'solved' || status === 'assisted'

function Avatar({ point, moving }: { point: Point; moving: boolean }) {
  return <g className="world-avatar" transform={`translate(${point[0]} ${point[1]})`} data-moving={moving}>
    <ellipse className="world-avatar__ring" cy="4" rx="14" ry="6" fill="#5ff3e4" fillOpacity=".12" stroke="#aaffee" />
    <g transform="translate(0 -17)" className="world-avatar__ship">
      <path d="M0-16 13 7 6 6 0 13-6 6-13 7Z" fill="#143b50" stroke="#c5fff2" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M0-9 5 3 0 6-5 3Z" fill="#affbe8" />
    </g>
  </g>
}

export function WorldMap({ lang, nodes, current, onOpen }: WorldMapProps) {
  const section = useId()
  const artId = section.replace(/[^A-Za-z0-9_-]/g, '')
  const copy = mapLabel[lang]
  const [inspect, setInspect] = useState<WorldId | null>(null)
  const [travel, setTravel] = useState<Travel | null>(null)
  const frame = useRef<number | null>(null)
  const start = known(current) ? current : 'P01'
  const map = new Map(nodes.map(node => [node.id, node]))
  const restoredMain = nodes.filter(node => node.required && cleared(node.status)).length
  const totalMain = nodes.filter(node => node.required).length
  const preview = map.get(inspect ?? '')
  const avatar = travel?.point ?? coordinates[start]

  useEffect(() => () => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current)
      frame.current = null
    }
  }, [])

  function enter(id: WorldId) {
    if (frame.current !== null || map.get(id)?.status === 'locked') return
    const path = findRoute(start, id)
    if (!path.length) return
    if (path.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onOpen(id)
      return
    }
    const duration = Math.min(850, 240 + lengthOf(path) * .66)
    let begin: number | null = null
    setTravel({ id, point: path[0]!, path })
    function step(now: number) {
      begin ??= now
      const progress = (now - begin) / duration
      if (progress >= 1) {
        frame.current = null
        setTravel(null)
        onOpen(id)
      } else {
        setTravel({ id, point: pointAt(path, progress)!, path })
        frame.current = requestAnimationFrame(step)
      }
    }
    frame.current = requestAnimationFrame(step)
  }

  return <section className="world-map" aria-labelledby={section + '-heading'}>
    <div className="world-head">
      <div className="world-heading">
        <span className="world-id">R01</span>
        <h2 id={section + '-heading'}>{copy.name}</h2>
      </div>
      <div className="world-link"><span>{copy.network}</span><strong>{copy.live}</strong></div>
    </div>
    <div className="world-stage" aria-label={copy.name} aria-busy={Boolean(travel)}>
      <svg aria-hidden="true" className="world-art" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <Terrain id={artId} lang={lang} />
        <g className="world-conduits">
          {links.map(edge => {
            const key = edge.a + edge.b
            const state = map.get(edge.b)?.status ?? 'locked'
            const points = polyline(edge.points)
            return <g key={key} className="world-conduit" data-required={edge.main} data-stage={state}>
              <polyline className="world-conduit--base" points={points} />
              <polyline className="world-conduit--trace" points={points} />
              {edge.points.slice(1, -1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.7" />)}
            </g>
          })}
          {travel && <polyline className="world-active-path" points={polyline(travel.path)} />}
        </g>
        <Avatar point={avatar} moving={Boolean(travel)} />
      </svg>
      {worldIds.map(id => {
        const node = map.get(id)
        if (!node) return null
        const [x, y] = coordinates[id]
        const status = nodeStatus[lang][node.status]
        const required = node.required || isMain(id)
        return <button key={id} type="button" className="world-room" data-map-id={id}
          data-map-status={node.status} data-required={required} data-reverse={reverseLabel.has(id)}
          style={{ left: `${x * 100 / mapWidth}%`, top: `${y * 100 / mapHeight}%` }}
          aria-pressed={travel?.id === id ? true : undefined}
          aria-disabled={node.status === 'locked' || undefined}
          aria-current={id === start ? 'location' : undefined}
          aria-label={`${id} ${node.title} · ${status} · ${required ? copy.main : copy.routine}${id === start ? ` · ${copy.you}` : ''}`}
          onPointerEnter={() => setInspect(id)}
          onPointerLeave={event => { if (event.currentTarget !== document.activeElement) setInspect(null) }}
          onFocus={() => setInspect(id)} onBlur={() => setInspect(null)} onClick={() => enter(id)}>
          <span aria-hidden="true" className="world-room__port"><span>{glyphs[node.status]}</span></span>
          <span aria-hidden="true" className="world-room__tag">
            <b>{id}</b><span className="world-room__name">{node.title}</span>
          </span>
        </button>
      })}
    </div>
    <div className="world-foot">
      <div className="world-foot__hint" role="status">
        {travel ? <><strong>{copy.moving}</strong><span>{map.get(travel.id)?.title}</span></> :
          preview ? <><strong>{preview.id} · {preview.title}</strong><span>{nodeStatus[lang][preview.status]}</span></> :
            <span>{copy.enter}</span>}
      </div>
      <div className="world-foot__route" aria-label={copy.routes + ' ' + restoredMain + '/' + totalMain}>
        <span aria-hidden="true">{copy.routes}</span><strong aria-hidden="true">{restoredMain} / {totalMain}</strong>
      </div>
    </div>
  </section>
}
