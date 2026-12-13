import { useEffect, useId, useRef } from 'react'
import { endingTrace } from './ending'
import { IndexIris } from './terrain'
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
    badge: '最终归档 / NEXUS', title: '四区重新连通', subtitle: 'NULL EVENT 复盘完成',
    relay: '通信员 Relay', echo: '档案回执 Echo', proof: '核验记录',
    cause: 'ZERO 把快了 14 秒的登记时间当成标准台时，误选 G5。错版索引广播后，R02 先触发保护性急停，随后才断电。没有设备被摧毁。',
    repair: 'RL-61 校正后属于 G4。你冻结旧索引、稳压并升起桥梁，再把各区的原始档案绑定到正确索引。四区重新认出了彼此。',
    signoff: '最后一条回执来自四个区，内容都一样：收到。',
    recorded: '仪表登记', actual: '台时校正', verified: '恢复回执',
    regions: ['通信恢复', '算力重建', '时基核验', '索引重绑'],
    baseline: '主线档案已经足够还原事故。没有归档井旁证，最终恢复照常完成。',
    corroborated: '已归档的独立旁证补充了事故复盘。未补齐的部分不影响已完成的恢复。',
    complete: '四个独立归档井均已核验。主线和旁证已编入同一份可复盘档案。',
    evidence: '归档井旁证', verifiedDevices: '本章已核验设备', solo: '独立完成', assisted: '辅助完成',
    home: '返回地图', restart: '重新开始',
  },
  en: {
    badge: 'FINAL RECORD / NEXUS', title: 'Four sectors, one network', subtitle: 'NULL EVENT reconstruction complete',
    relay: 'Relay, communications', echo: 'Echo, archive receipt', proof: 'Verified records',
    cause: 'ZERO mistook a timestamp that was 14 seconds fast for the reference time and selected G5. The wrong index went out. R02’s protective stop came before the power loss. The devices were never destroyed.',
    repair: 'Corrected, RL-61 belongs to G4. You froze the old index, stabilized the system, raised the bridge, and rebound the original records. Now all four sectors recognize each other.',
    signoff: 'One last reply came in from all four sectors. They all said the same thing: received.',
    recorded: 'Logged time', actual: 'Corrected time', verified: 'Recovery receipt',
    regions: ['Communications restored', 'Compute rebuilt', 'Clocks verified', 'Index rebound'],
    baseline: 'The main record explains the incident. Recovery is complete without any optional archive evidence.',
    corroborated: 'The recovered archive evidence adds detail to the incident review. The missing records do not affect recovery.',
    complete: 'All four independent archive wells are verified. Their evidence is filed with the original record for replay.',
    evidence: 'Optional archive evidence', verifiedDevices: 'Stations verified in R04', solo: 'Unassisted', assisted: 'With assistance',
    home: 'Return to map', restart: 'Start over',
  },
}

const circuits = [
  'M42 175h112l38 43h116l74 60h78',
  'M42 415h126l40-38h98l78-63h76',
  'M808 175H696l-38 43H542l-74 60h-78',
  'M808 415H682l-40-38h-98l-78-63h-76',
] as const

function Reconciled({ id }: { id: string }) {
  return <svg className="zero-finale__art" aria-hidden="true" viewBox="0 0 850 575" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id={id + '-vas'}>
        <stop stopColor="#693845" /><stop offset=".56" stopColor="#422731" /><stop offset="1" stopColor="#171418" />
      </radialGradient>
      <radialGradient id={id + '-glow'}>
        <stop stopColor="#f4c093" stopOpacity=".41" /><stop offset=".58" stopColor="#db886c" stopOpacity=".16" /><stop offset="1" stopColor="#b45a63" stopOpacity="0" />
      </radialGradient>
      <pattern id={id + '-axes'} width="29" height="29" patternUnits="userSpaceOnUse">
        <path d="M0 29V0h29M14 12v5m-2-2h4" stroke="#c18296" strokeOpacity=".24" fill="none" />
      </pattern>
    </defs>
    <path d="M0 0h850v575H0Z" fill={`url(#${id}-vas)`} />
    <path d="M17 18h816v539H17Z" fill={`url(#${id}-axes)`} />
    <path d="M24 108V24h125m551 0h126v84M24 470v80h125m551 0h126v-80" fill="none" stroke="#b87a8a" strokeOpacity=".72" />
    <path d="M49 187 114 119H734l67 69v205l-67 65H114l-65-65Z" fill="#3a252d" fillOpacity=".8" stroke="#a96377" />
    <path d="M65 202l60-66h598l62 66v180l-62 59H125l-60-59Z" fill="none" stroke="#a9778b" strokeDasharray="4 6" />
    <circle cx="425" cy="295" r="222" fill={`url(#${id}-glow)`} />
    <ellipse cx="425" cy="295" rx="279" ry="188" fill="none" stroke="#b27e86" strokeOpacity=".58" strokeDasharray="27 12 2 6" />
    <ellipse cx="425" cy="295" rx="254" ry="162" fill="none" stroke="#e9ae95" strokeOpacity=".53" strokeDasharray="3 7" />
    <path d="M120 294H729m-304-156v314" fill="none" stroke="#ba858e" strokeDasharray="2 5" />
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {circuits.map(d => <g key={d}>
        <path d={d} stroke="#321e25" strokeWidth="11" />
        <path d={d} stroke="#c48783" strokeWidth="3" />
        <path className="zero-finale__pulse" d={d} stroke="#ffecd0" strokeWidth="2.4" />
      </g>)}
    </g>
    <IndexIris x={425} y={291} scale={1.74} restored />
    {([[152,175],[170,415],[697,175],[681,415]] as const).map(([x,y], i) =>
      <g key={i} transform={`translate(${x} ${y})`}>
        <path d="M-10 0 0-10 10 0 0 10Z" fill="#513139" stroke="#ffe5cd" strokeWidth="1.4" />
        <circle r="2" fill="#ffe8d5" />
      </g>)}
    <path d="M269 481h312m-267 12h226" fill="none" stroke="#cd9792" strokeOpacity=".6" strokeDasharray="6 5 2 5" />
  </svg>
}

export function Finale({ lang, solved, assisted, onMap, onRestart }: FinaleProps) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[lang]
  const result = endingTrace(solved, assisted)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  return <section className="zero-finale" aria-labelledby={id + '-title'} data-zero-trace={result.trace}>
    <div className="zero-finale__hero">
      <Reconciled id={id.replace(/[^A-Za-z0-9_-]/g, '') + '-r04-finale'} />
      <div className="zero-finale__heading">
        <span>{t.badge}</span><h1 id={id + '-title'} ref={heading} tabIndex={-1}>{t.title}</h1><p>{t.subtitle}</p>
      </div>
      <div className="zero-finale__archives">
        <ol>{t.regions.map((label,i) => <li key={label}><b>R0{i + 1}</b><span>{label}</span></li>)}</ol>
        <dl>
          {([[t.verifiedDevices,solved+assisted],[t.solo,solved],[t.assisted,assisted]] as const).map(([label,value]) =>
            <div key={label}><dt>{label}</dt><dd>{String(value).padStart(2, '0')}</dd></div>)}
        </dl>
      </div>
    </div>
    <div className="zero-finale__record">
      <div className="zero-finale__voice"><span aria-hidden="true">R</span><h2>{t.relay}</h2></div>
      <div className="zero-finale__lines"><p>{t.cause}</p><p>{t.repair}</p><p>{t.signoff}</p></div>
      <dl className="zero-finale__proof" aria-label={t.proof}>
        {([[t.recorded,'19:42:22 / G5'],[t.actual,'19:42:08 / G4'],[t.verified,'ZERO-OK / Σ33']] as const).map(([label,value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <aside className="zero-finale__evidence">
        <div className="zero-finale__voice"><span aria-hidden="true">E</span><h2>{t.echo}</h2><b>{result.count} / 4</b></div>
        <small>{t.evidence}</small><p>{t[result.trace]}</p>
      </aside>
      <div className="zero-finale__actions">
        <button type="button" data-home onClick={onMap}>{t.home}</button>
        <button type="button" data-restart onClick={onRestart}>{t.restart}</button>
      </div>
    </div>
  </section>
}
