import { useEffect, useId, useRef } from 'react'
import './finale.css'

interface FinaleProps {
  readonly lang: 'zh' | 'en'
  readonly solved: number
  readonly assisted: number
  readonly onMap: () => void
  readonly onRestart: () => void
}

const words = {
  zh: {
    badge: '区段恢复 / R01', title: '数字废墟已重新上线', log: '本地通信已恢复',
    relay: '通信员 Relay', sources: '原始信号校验',
    line1: '入口档案已核验。11 号通道畅通，主控帧验证通过。',
    line2: 'NULL EVENT 没有摧毁设备，而是让各设施的索引彼此错位。你把它们重新对齐，R01 的通信恢复了。',
    line3: '等一下，有一条回音。信号来自一块仍然失联的区域。',
    echo: '未识别信号', reply: '“……我听见你了。”',
    intake: '入口档案', channel: '通信通道', frame: '主控帧',
    clears: '已恢复设备', solo: '独立完成', assist: '辅助完成',
    map: '返回地图', restart: '重新开始',
  },
  en: {
    badge: 'SECTOR RESTORED / R01', title: 'Digital Ruins is back online', log: 'Local communications restored',
    relay: 'Relay, communications', sources: 'Verified signals',
    line1: 'Entry archive confirmed. Channel 11 is clear, and the core frame checks out.',
    line2: 'The NULL EVENT left the devices intact, but shifted their indexes out of alignment. You put them back in sync. R01 can talk again.',
    line3: 'Wait. There’s an echo. It’s coming from a sector we still can’t reach.',
    echo: 'Unknown signal', reply: '“…I heard you.”',
    intake: 'Entry archive', channel: 'Relay channel', frame: 'Core frame',
    clears: 'Devices restored', solo: 'Unassisted', assist: 'With assistance',
    map: 'Return to map', restart: 'Start over',
  },
}

const towers: readonly [number, number, number, number][] = [
  [42, 322, 20, 54], [84, 267, 21, 70], [134, 238, 17, 49], [157, 300, 15, 74],
  [214, 391, 20, 82], [260, 345, 15, 33], [274, 232, 18, 69], [318, 218, 13, 89],
  [353, 183, 15, 64], [512, 200, 18, 69], [552, 240, 17, 94], [591, 235, 12, 45],
  [659, 274, 18, 80], [697, 313, 18, 61], [737, 300, 14, 87], [772, 369, 21, 41],
  [594, 387, 19, 58], [531, 418, 17, 69], [466, 460, 13, 38], [349, 420, 19, 45], [141, 424, 20, 39],
]

function RelitCity({ ids }: { ids: string }) {
  return <svg className="world-finale__city" aria-hidden="true" viewBox="0 0 820 480"
    preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id={ids + '-light'} cx=".5" cy=".46" r=".57">
        <stop offset="0" stopColor="#377e8c" />
        <stop offset=".48" stopColor="#143b50" />
        <stop offset="1" stopColor="#070f1d" />
      </radialGradient>
      <pattern id={ids + '-lattice'} patternUnits="userSpaceOnUse" width="76" height="38">
        <path d="M0 19 38 0l38 19-38 19Z" fill="none" stroke="#80b6c2" strokeOpacity=".18" />
        <circle cx="38" cy="0" r="1.3" fill="#85d3d1" fillOpacity=".5" />
      </pattern>
      <linearGradient id={ids + '-crystal'} x1="0%" x2="100%" y1="100%" y2="0%">
        <stop stopColor="#299bc1" stopOpacity=".62" />
        <stop offset=".65" stopColor="#72f7e2" stopOpacity=".74" />
        <stop offset="1" stopColor="#d8fff7" stopOpacity=".92" />
      </linearGradient>
      <filter id={ids + '-glow'} x="-.75" y="-.75" width="2.5" height="2.5">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>
    <path fill={`url(#${ids}-light)`} d="M0 0h820v480H0Z" />
    <path fill={`url(#${ids}-lattice)`} d="M0 89h820v391H0Z" opacity=".57" />
    <path d="M25 110V25h84m601 0h84v85M25 370v85h84m601 0h84v-85"
      fill="none" stroke="#6bacb4" strokeOpacity=".66" />
    <path d="M37 72V37h35m676 0h35v35M37 407v35h35m676 0h35v-35"
      fill="none" stroke="#89ddda" strokeOpacity=".74" />
    <g fill="none" stroke="#497e90" opacity=".68">
      <path d="M0 337 118 277l58 29 56-28 101 50 166-82 51 25 122-61 146 73" />
      <path d="M0 406 139 336l55 27 60-30 96 48 114-57 96 48 42-21 72 36 146-73" />
      <path d="M0 469l164-82 75 37 55-27 70 35 85-42 107 54 110-55 39 20 116-59" />
    </g>
    <g stroke="#346071" strokeWidth="1" strokeLinejoin="round">
      {towers.map(([x, y, r, h], i) => <g key={x} transform={`translate(${x} ${y})`}>
        <path d={`M${-r} ${-h} 0 ${9 - h}V9L${-r} 0Z`} fill={i % 5 ? '#142e42' : '#21495c'} />
        <path d={`M0 ${9 - h} ${r} ${-h}V0L0 9Z`} fill="#132438" />
        <path d={`M${-r} ${-h} 0 ${-h - 9} ${r} ${-h} 0 ${9 - h}Z`} fill={i % 5 ? '#21495c' : '#3b7785'} />
        <path d={`M${-r + 6} ${10 - h}v${Math.min(24, h - 13)} M${r - 6} ${11 - h}v${Math.min(16, h - 15)}`}
          stroke="#79d6cb" fill="none" strokeOpacity={i % 2 ? '.76' : '.4'} />
        <circle cx={-r + 6} cy={10 - h} r="1.5" fill="#a9ffec" stroke="none" />
      </g>)}
    </g>
    <g transform="translate(410 314)" strokeLinejoin="round">
      <path d="M0-88 181 0 0 92-181 0Z" fill="#29586a" stroke="#7cd6d2" />
      <path d="M-181 0 0 92v24L-181 23Z" fill="#153b50" stroke="#487c88" />
      <path d="M0 92 181 0v23L0 116Z" fill="#11273a" stroke="#3d6e79" />
      <path d="M0-74 148 0 0 74-148 0Z" fill="#163d52" stroke="#89e6db" />
      <path d="M0-57 115 0 0 57-115 0ZM0-37 75 0 0 37-75 0Z" fill="#44afba" fillOpacity=".18" stroke="#76d7d0" />
      <path d="M0-26 48 0 0 24-48 0Z" fill="#a8ffef" opacity=".76" filter={`url(#${ids}-glow)`} />
      <path d="M0-86V-5m-31-65v65m62-65v65" fill="none" stroke="#98fff0" strokeOpacity=".32" />
    </g>
    <g fill="none" strokeLinejoin="round">
      <path d="M37 340 125 295h40l78-40 69 34 98 25 97-49 70 5 99-49 34 17 70-35M410 314l150 76 79-39h133"
        stroke="#6bf9e5" strokeOpacity=".72" strokeWidth="6" filter={`url(#${ids}-glow)`} />
      <path d="M37 340 125 295h40l78-40 69 34 98 25 97-49 70 5 99-49 34 17 70-35M410 314l150 76 79-39h133"
        stroke="#77dccf" strokeOpacity=".64" strokeWidth="1.7" />
      <path className="world-finale__pulse" d="M37 340 125 295h40l78-40 69 34 98 25 97-49 70 5 99-49 34 17 70-35M410 314l150 76 79-39h133"
        stroke="#ddfff5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M669 222v-60l44-22h67" stroke="#c0a8fa" strokeDasharray="3 5" strokeWidth="1.5" />
    </g>
    {[[37,340], [165,295], [243,255], [577,270], [676,221], [780,203], [560,390], [772,351]].map(([x,y]) =>
      <g key={x + ',' + y} transform={`translate(${x} ${y})`} fill="none" stroke="#9affe9">
        <path d="M0-6 6 0 0 6-6 0Z" /><circle r="1.5" fill="#dafff4" />
      </g>)}
    <g className="world-finale__core" transform="translate(410 187)">
      <path d="M0-83 67-33v61L0 90-67 28v-61Z" fill="#60efd5" opacity=".66" filter={`url(#${ids}-glow)`} />
      <path d="M0-84 63-39v62L0 89-63 23v-62Z" stroke="#aaffec" strokeWidth="1.7"
        fill={`url(#${ids}-crystal)`} fillOpacity=".6" />
      <path d="M0-84 0-20 63-39 0-84-63-39 0-20v109m-63-128v62L0-4l63 27" fill="none" stroke="#ddfff4" strokeOpacity=".8" />
      <path d="M0-49 27-4 0 47-27-4Z" fill="#caffef" fillOpacity=".74" stroke="#eefff7" />
      <ellipse cy="3" rx="106" ry="33" fill="none" stroke="#8bf0de" strokeDasharray="16 11 3 10" opacity=".86" />
      <ellipse cy="3" rx="126" ry="42" fill="none" stroke="#9ae7e3" strokeDasharray="1 7" opacity=".64" />
    </g>
  </svg>
}

export function Finale({ lang, solved, assisted, onMap, onRestart }: FinaleProps) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const t = words[lang]
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return <section className="world-finale" aria-labelledby={id + '-finale'}>
    <div className="world-finale__hero">
      <RelitCity ids={id.replace(/[^A-Za-z0-9_-]/g, '') + '-r01'} />
      <div className="world-finale__head">
        <span>{t.badge}</span>
        <h1 id={id + '-finale'} tabIndex={-1} ref={heading}>{t.title}</h1>
        <p>{t.log}</p>
      </div>
      <dl className="world-finale__metrics">
        {([[t.clears, solved + assisted], [t.solo, solved], [t.assist, assisted]] as const).map(([name,count]) =>
          <div key={name}><dt>{name}</dt><dd>{String(count).padStart(2, '0')}</dd></div>)}
      </dl>
    </div>
    <div className="world-finale__panel">
      <div className="world-finale__label">
        <span className="world-finale__avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 4 7v6l8 8 8-8V7Zm0 4 4 2v3l-4 4-4-4V9Z" /></svg></span>
        <h2>{t.relay}</h2>
      </div>
      <div className="world-finale__lines">
        <p>{t.line1}</p><p>{t.line2}</p><p>{t.line3}</p>
      </div>
      <dl className="world-finale__proof" aria-label={t.sources}>
        {([[t.intake,'R01-ENTRY'],[t.channel,'11'],[t.frame,'27KH']] as const).map(([name,token]) =>
          <div key={token}><dt>{name}</dt><dd><code>{token}</code></dd></div>)}
      </dl>
      <div className="world-finale__echo"><span>{t.echo}</span><p>{t.reply}</p></div>
      <div className="world-finale__actions">
        <button type="button" data-home onClick={onMap}>{t.map}</button>
        <button type="button" data-restart onClick={onRestart}>{t.restart}</button>
      </div>
    </div>
  </section>
}
