import { useEffect, useId, useRef, useState } from 'react'
import { traceFromCount } from './ending'
import {
  coordinates, findRoute, isZeroId, lengthOf, links, mainId, mapHeight, mapWidth, pointAt, polyline, zeroIds,
} from './map-model'
import type { Point, ZeroId } from './map-model'
import { ZeroArtwork } from './terrain'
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
interface Transit { readonly id: ZeroId; readonly path: readonly Point[]; readonly position: Point }

const copy = {
  zh: {
    name: '零号空间', main: '主线', optional: '独立极限挑战', monitor: '监听档案', scene: '零号空间归档图',
    here: '当前位置', travel: '穿过环廊', choose: '请选择一个开放节点', archive: '本地留档',
    optionalRules: '可选旁证只改变尾声的档案细节。完成 P36 即可结局。',
    counts: ['0 · 主线记录', '1–3 · 部分复盘', '4 · 完整复盘'],
    evidence: '已核验旁证',
    relay: '前三区段把我们带到这里。先看留下来的记录，不要猜是谁做的。',
    echo: 'RL-61 已保全。中心是主索引室，四个极限归档井可独立查证。',
    relayDone: '四区重新互认了。主索引恢复，环廊的档案井仍然开放。',
    echoDone: 'ZERO-OK / Σ33。重新绑定后的索引已归档。',
    state: { locked: '不可进入', open: '可进入', solved: '独立核验', assisted: '辅助核验' },
  },
  en: {
    name: 'Zero Space', main: 'Mainline', optional: 'Independent extreme challenge', monitor: 'Archive monitor', scene: 'Zero Space archive plan',
    here: 'Your location', travel: 'Travelling to', choose: 'Select an accessible node', archive: 'Local record',
    optionalRules: 'Optional evidence only changes the epilogue’s archive detail. Clear P36 to finish.',
    counts: ['0 · Main record', '1–3 · Partial reconstruction', '4 · Complete reconstruction'],
    evidence: 'Optional evidence verified',
    relay: 'Three sectors led us here. Read what they left behind before deciding who or what did this.',
    echo: 'RL-61 preserved. The index chamber is central. All four extreme vaults are open for independent inspection.',
    relayDone: 'The four sectors recognize each other again. The master index is restored. The archive wells are still open.',
    echoDone: 'ZERO-OK / Σ33. The rebound index is archived.',
    state: { locked: 'Unavailable', open: 'Accessible', solved: 'Verified', assisted: 'Assisted verification' },
  },
}
const marks = { locked: '−', open: '+', solved: '✓', assisted: '≈' } as const
const tags = ['baseline', 'corroborated', 'complete'] as const
const reverse = new Set<ZeroId>(['P39', 'P40'])
const done = (status: Status | undefined) => status === 'solved' || status === 'assisted'

function BeamAvatar({ position, moving }: { position: Point; moving: boolean }) {
  return <g className="zero-world__avatar" data-moving={moving} transform={`translate(${position[0]} ${position[1] - 20})`}>
    <ellipse cy="16" rx="15" ry="6" fill="#dd7889" fillOpacity=".19" stroke="#f4afba" />
    <path d="M0-14 12-6V6L0 13-12 6V-6Z" fill="#4c2737" stroke="#ffdae0" strokeWidth="1.5" />
    <path d="M0-8 6-4v7L0 7-6 3v-7Z" fill="none" stroke="#ffbbc6" />
    <circle r="1.7" fill="#fff1ef" />
  </g>
}

export function WorldMap({ lang, nodes, current, onOpen }: WorldMapProps) {
  const section = useId()
  const id = section.replace(/[^A-Za-z0-9_-]/g, '') + '-r04'
  const t = copy[lang]
  const [inspect, setInspect] = useState<ZeroId | null>(null)
  const [transit, setTransit] = useState<Transit | null>(null)
  const frame = useRef<number | null>(null)
  const map = new Map(nodes.map(node => [node.id, node]))
  const canPass = (id: ZeroId) => {
    const node = map.get(id)
    return Boolean(node && node.status !== 'locked')
  }
  const start = isZeroId(current) && canPass(current) ? current : mainId
  const completed = zeroIds.filter(id => done(map.get(id)?.status))
  const restored = completed.includes(mainId)
  const count = completed.filter(id => id !== mainId).length
  const trace = traceFromCount(count)
  const preview = map.get(inspect ?? '')
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  function enter(id: ZeroId) {
    if (frame.current !== null || !canPass(id)) return
    const path = findRoute(start, id, canPass)
    if (!path.length) return
    if (path.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onOpen(id)
      return
    }
    const duration = Math.min(825, 225 + lengthOf(path) * .68)
    let first: number | undefined
    setTransit({ id, path, position: path[0]! })
    function move(now: number) {
      first ??= now
      const progress = (now - first) / duration
      if (progress >= 1) {
        frame.current = null
        setTransit(null)
        onOpen(id)
      } else {
        setTransit({ id, path, position: pointAt(path, progress)! })
        frame.current = requestAnimationFrame(move)
      }
    }
    frame.current = requestAnimationFrame(move)
  }
  return <section className="zero-world" aria-labelledby={section + '-map-heading'}>
    <div className="zero-world__head">
      <div className="zero-world__heading"><span>R04</span><h2 id={section + '-map-heading'}>{t.name}</h2></div>
      <details className="zero-world-log">
        <summary>{t.monitor}<span aria-hidden="true">↘</span></summary>
        <div className="zero-world-log__body">
          <p><b>Relay</b>{restored ? t.relayDone : t.relay}</p>
          <p><b>Echo</b>{restored ? t.echoDone : t.echo}</p>
          <p><b>{t.archive}</b><code>R03-LAB / RL-61 → ZERO</code></p>
        </div>
      </details>
    </div>
    <div className="zero-world__stage" aria-label={t.scene} aria-busy={Boolean(transit)}>
      <svg aria-hidden="true" className="zero-world__art" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
        <ZeroArtwork id={id} lang={lang} cleared={completed} />
        {links.map(edge => {
          const points = polyline(edge.points)
          return <g key={edge.a + edge.b} className="zero-world__walk"
            data-main={edge.main} data-unlock={canPass(edge.a) && canPass(edge.b)} data-status={map.get(edge.b)?.status}>
            <polyline className="zero-world__walk-shell" points={points} />
            <polyline className="zero-world__walk-seam" points={points} />
            {edge.points.slice(1,-1).map(([cx,cy], i) => <circle key={i} {...{cx,cy}} r="2" />)}
          </g>
        })}
        {transit && <polyline className="zero-world__route" points={polyline(transit.path)} />}
        <BeamAvatar position={transit?.position ?? coordinates[start]} moving={Boolean(transit)} />
      </svg>
      {zeroIds.map(id => {
        const node = map.get(id)
        if (!node) return null
        const [x,y] = coordinates[id]
        const primary = id === mainId
        const state = t.state[node.status]
        return <button type="button" key={id} className="zero-world__station"
          data-map-id={id} data-map-status={node.status} data-main={primary} data-reverse={reverse.has(id)}
          data-travel={transit?.id === id}
          style={{ left:`${x * 100 / mapWidth}%`, top:`${y * 100 / mapHeight}%` }}
          aria-label={`${id} ${node.title} · ${state} · ${primary ? t.main : t.optional}${id === start ? ` · ${t.here}` : ''}`}
          aria-disabled={node.status === 'locked' || undefined}
          aria-current={id === start ? 'location' : undefined}
          onFocus={() => setInspect(id)} onBlur={() => setInspect(null)}
          onPointerEnter={() => setInspect(id)}
          onPointerLeave={event => { if (event.currentTarget !== document.activeElement) setInspect(null) }}
          onClick={() => enter(id)}>
          <span className="zero-world__port" aria-hidden="true">{marks[node.status]}</span>
          <span className="zero-world__tag" aria-hidden="true"><b>{id}</b><span>{node.title}</span></span>
        </button>
      })}
    </div>
    <div className="zero-world__foot">
      <div className="zero-world__status" role="status">
        {transit ? <><strong>{t.travel}</strong><span>{map.get(transit.id)?.title}</span></> :
          preview ? <><strong>{preview.id} · {preview.title}</strong><span>{t.state[preview.status]}</span></> : <span>{t.choose}</span>}
      </div>
      <div className="zero-world__count">{t.evidence} <b>{count} / 4</b></div>
    </div>
    <div className="zero-world__disclosure">
      <p>{t.optionalRules}</p>
      <ul>{t.counts.map((value, i) => <li key={value} aria-current={tags[i] === trace ? 'true' : undefined}>{value}</li>)}</ul>
    </div>
  </section>
}
