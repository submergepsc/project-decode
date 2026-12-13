import { useEffect, useId, useRef } from 'react'
import { optionalTrace } from './ending'
import { PhaseLens } from './terrain'
import './finale.css'

interface FinaleProps {
  readonly lang: 'zh' | 'en'
  readonly solved: number
  readonly assisted: number
  readonly onMap: () => void
  readonly onRestart: () => void
}

const copy = {
  zh: {
    badge: '时基复核 / R03', title: '两只时钟，一条记录', sub: '科研禁区的样本经过了复核',
    relay: '通信员 Relay', echo: '诊断系统 Echo', verified: '校正后的事件记录',
    line1: 'R02 的急停早于断电，不是断电引发了急停。校正仪表时间戳后，确认急停从 R03-LAB 发出。',
    line2: '仪表时钟快了 14 秒。原始记录 RL-61 指向 ZERO，我们知道该去哪里找下一份记录了。',
    baseline: '三条主线记录已保全。旁证还未录入，不影响本次定位。',
    corroborated: '部分支线日志也保全了。后续复核能对照这些记录，而不必只信显示摘要。',
    complete: '七份支线日志全部归档。时钟校准、周期信号和采样检查都能沿原路径复验。',
    raw: '仪表时刻', actual: '实际事件时刻', port: '仪表 / 端口', sample: '源记录 / 指向',
    done: '已核验仪表', solved: '独立完成', assisted: '辅助完成', optional: '支线记录归档',
    back: '返回地图', restart: '重新开始',
  },
  en: {
    badge: 'CLOCK AUDIT / R03', title: 'Two clocks, one record', sub: 'Restricted Lab samples verified',
    relay: 'Relay, communications', echo: 'Echo, diagnostics', verified: 'Corrected event record',
    line1: 'R02’s emergency stop came before the blackout. The blackout didn’t cause it. The corrected timestamp confirms the stop came from R03-LAB.',
    line2: 'The instrument clock was 14 seconds fast. Source record RL-61 points to ZERO. Now we know where to look.',
    baseline: 'Three mainline records secured. No supporting logs yet, but the source is confirmed.',
    corroborated: 'Some supporting logs were secured, too. Follow-up checks can cross-reference them instead of trusting the display summary.',
    complete: 'All seven supporting logs are archived. The clock, signal timing, and sample checks can now be reproduced.',
    raw: 'Instrument time', actual: 'Actual event time', port: 'Instrument / port', sample: 'Source / destination',
    done: 'Instruments verified', solved: 'Unassisted', assisted: 'With assistance', optional: 'Supporting logs archived',
    back: 'Return to map', restart: 'Start over',
  },
}

function Synchronization({ id, raw, actual }: { id: string; raw: string; actual: string }) {
  return <svg className="lab-finale__art" aria-hidden="true" viewBox="0 0 850 580" preserveAspectRatio="xMidYMid meet">
    <defs>
      <radialGradient id={id + '-glass'} cx=".48" cy=".55" r=".7">
        <stop stopColor="#2c584b" /><stop offset=".59" stopColor="#182e2c" /><stop offset="1" stopColor="#111818" />
      </radialGradient>
      <radialGradient id={id + '-afterglow'}>
        <stop stopColor="#a977cf" stopOpacity=".48" /><stop offset="1" stopColor="#aa78df" stopOpacity="0" />
      </radialGradient>
      <pattern id={id + '-grid'} width="36" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 36V0h36M16 18h4m-2-2v4" stroke="#8bc5b1" strokeOpacity=".24" fill="none" />
      </pattern>
    </defs>
    <path d="M0 0H850V580H0Z" fill={`url(#${id}-glass)`} />
    <path d="M19 19H831V561H19Z" fill={`url(#${id}-grid)`} />
    <path d="M25 112V25h134m528 0h138V112M25 469v85h134m528 0h138v-85"
      fill="none" stroke="#6aa99b" strokeOpacity=".7" />
    <path d="M51 193l55-49h638l55 49v275l-56 52H107l-56-51Z" fill="#17312c" fillOpacity=".62" stroke="#547e73" />
    <path d="M91 211l35-37h598l35 37v216l-35 36H126l-35-37Z" fill="none" stroke="#81b9ab" strokeOpacity=".52" />
    <path d="M0 261h134l38-38h112m284 0h102l38 38h142M0 420h123l37-37h124m284 0h124l37 37h121"
      fill="none" stroke="#679f92" strokeWidth="2.2" strokeOpacity=".57" />
    <ellipse cx="547" cy="302" rx="270" ry="204" fill={`url(#${id}-afterglow)`} />
    <g fill="none" strokeWidth="1">
      <path d="M151 358a269 102 0 1 1 536 0M161 354a260 105 0 1 1 519 0" stroke="#7eb5a5" strokeOpacity=".46" strokeDasharray="4 7" />
      <path d="M245 386a185 143 0 1 1 367 0M224 334a206 150 0 1 1 410 0" stroke="#b28bc7" strokeOpacity=".71" strokeDasharray="12 4 4 9" />
      <path d="M85 303H763m-337-134v275" stroke="#729c92" strokeDasharray="2 5" opacity=".63" />
    </g>
    <g fill="none" strokeLinejoin="round">
      <path d="M0 349h62l33-33h156l37 37h274l37-37h152l34 33h65"
        stroke="#4c9486" strokeWidth="4" opacity=".78" />
      <path d="M0 317h67l29-25h141l43 42h288l42-42h146l28 25h66"
        stroke="#9c74ba" strokeWidth="3" opacity=".76" strokeDasharray="4 6" />
      <path className="lab-finale__trace" d="M0 349h62l33-33h156l37 37h274l37-37h152l34 33h65"
        stroke="#d9fff5" strokeWidth="2.4" strokeLinecap="round" />
    </g>
    <PhaseLens x={426} y={317} scale={1.72} />
    <g transform="translate(106 278)">
      <path d="M0 11 11 0H187l11 11v56l-10 10H11L0 66Z" fill="#242438" stroke="#b895d0" />
      <text x="16" y="26" className="lab-finale__legend">{raw}</text>
      <text x="16" y="59" className="lab-finale__timestamp" fill="#e8bbf4">19:42:22</text>
    </g>
    <g transform="translate(548 278)">
      <path d="M0 11 11 0H187l11 11v56l-10 10H11L0 66Z" fill="#1b3530" stroke="#99d9c1" />
      <text x="16" y="26" className="lab-finale__legend">{actual}</text>
      <text x="16" y="59" className="lab-finale__timestamp" fill="#b5ffdc">19:42:08</text>
    </g>
  </svg>
}

export function Finale({ lang, solved, assisted, onMap, onRestart }: FinaleProps) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[lang]
  const trace = optionalTrace(solved, assisted)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return <section className="lab-finale" aria-labelledby={id + '-title'} data-lab-trace={trace.ending}>
    <div className="lab-finale__hero">
      <Synchronization id={id.replace(/[^A-Za-z0-9_-]/g, '') + '-r03-finale'} raw={t.raw} actual={t.actual} />
      <div className="lab-finale__heading">
        <span>{t.badge}</span><h1 id={id + '-title'} ref={heading} tabIndex={-1}>{t.title}</h1><p>{t.sub}</p>
      </div>
      <dl className="lab-finale__metrics">
        {([[t.done, solved + assisted], [t.solved, solved], [t.assisted, assisted]] as const).map(([name, count]) =>
          <div key={name}><dt>{name}</dt><dd>{String(count).padStart(2, '0')}</dd></div>)}
      </dl>
    </div>
    <div className="lab-finale__transcript">
      <div className="lab-finale__voice"><span aria-hidden="true">R</span><h2>{t.relay}</h2></div>
      <div className="lab-finale__lines"><p>{t.line1}</p><p>{t.line2}</p></div>
      <dl className="lab-finale__checks" aria-label={t.verified}>
        {([[t.actual,'19:42:08'],[t.port,'G4 / V'],[t.sample,'RL-61 → ZERO']] as const).map(([label,value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <aside className="lab-finale__echo">
        <div className="lab-finale__voice"><span aria-hidden="true">E</span><h2>{t.echo}</h2><b>{trace.count} / 7</b></div>
        <small>{t.optional}</small><p>{t[trace.ending]}</p>
      </aside>
      <div className="lab-finale__actions">
        <button type="button" data-home onClick={onMap}>{t.back}</button>
        <button type="button" data-restart onClick={onRestart}>{t.restart}</button>
      </div>
    </div>
  </section>
}
