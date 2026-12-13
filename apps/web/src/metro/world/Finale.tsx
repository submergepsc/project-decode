import { useEffect, useId, useRef } from 'react'
import { optionalTrace } from './ending'
import { HydraulicCore } from './terrain'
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
    badge: '计算设施重建 / R02', title: '机械都市重新运转', sub: '调度同步，算力回归 NEXUS',
    relay: '通信员 Relay', echo: '诊断系统 Echo', verified: '链路验收',
    line1: '吊机按正确顺序升起，左右读数对齐了。主控已经接入，计算设施重新开始工作。',
    line2: 'R01 的回音不只是一段重播。主控在转接时收到一份异常记录，来源指向科研禁区。',
    baseline: '仅取得主线记录。信号衰减严重，科研禁区仍需重新核验。',
    corroborated: '支线日志补上了部分缺失时标。异常在不止一个本地工位留下痕迹，值得复查源记录。',
    complete: '全部七个辅助工位均已归档。调度、装配与主控的记录彼此吻合，下一步应核验科研禁区的原始记录。',
    order: '调度协议', orderToken: '先稳压 → 再起吊', display: '控制器读数', core: '主控链路', active: '已同步',
    done: '已恢复设备', solved: '独立完成', assisted: '辅助完成', optional: '支线工位归档',
    back: '返回地图', restart: '重新开始',
  },
  en: {
    badge: 'COMPUTE REBUILT / R02', title: 'Mechanical City is running again', sub: 'Dispatch synchronized. NEXUS compute restored.',
    relay: 'Relay, communications', echo: 'Echo, diagnostics', verified: 'Link checks',
    line1: 'The crane lifted in sequence, and the left and right readings agree. The core is online. The city can compute again.',
    line2: 'The echo from R01 wasn’t just a replay. While the core was switching over, it caught a strange log from the research exclusion zone.',
    baseline: 'Mainline records recovered. The weak signal still needs to be checked at its source.',
    corroborated: 'The optional logs filled in missing timestamps. More than one local station recorded the anomaly. The source log is worth another look.',
    complete: 'All seven auxiliary stations are archived. Dispatch, assembly, and core records agree. Next step: verify the original research records.',
    order: 'Dispatch protocol', orderToken: 'Stabilize → Lift', display: 'Controller readout', core: 'Core link', active: 'Synchronized',
    done: 'Devices restored', solved: 'Unassisted', assisted: 'With assistance', optional: 'Optional stations archived',
    back: 'Return to map', restart: 'Start over',
  },
}

function RebuiltFoundry({ id }: { id: string }) {
  return <svg className="metro-finale__art" aria-hidden="true" viewBox="0 0 850 580" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id={id + '-fire'} cx=".52" cy=".56" r=".64">
        <stop stopColor="#774823" /><stop offset=".57" stopColor="#3e2b20" /><stop offset="1" stopColor="#191414" />
      </radialGradient>
      <pattern id={id + '-grating'} width="32" height="22" patternUnits="userSpaceOnUse">
        <path d="M0 22V0h32" fill="none" stroke="#cda47a" strokeOpacity=".2" />
        <circle r="1.1" fill="#cda47a" fillOpacity=".5" />
      </pattern>
      <radialGradient id={id + '-heat'}>
        <stop stopColor="#ffe1a6" stopOpacity=".86" /><stop offset=".43" stopColor="#fa9e4d" stopOpacity=".43" /><stop offset="1" stopColor="#f6a263" stopOpacity="0" />
      </radialGradient>
    </defs>
    <path d="M0 0H850V580H0Z" fill={`url(#${id}-fire)`} />
    <path d="M0 82h850v498H0Z" fill={`url(#${id}-grating)`} />
    <path d="M21 111V20h138m531 0h139v91M21 463v96h138m531 0h139v-96" stroke="#b8875b" fill="none" strokeOpacity=".62" />
    <path d="M0 363 260 303 596 305l254 62v129l-245 70H246L0 510Z" fill="#241c17" stroke="#6f5037" />
    <path d="M0 379 270 314h311l269 64M0 470l255 77h354l241-72M0 441l265-49h307l278 54"
      fill="none" stroke="#9b7950" strokeWidth="1.1" strokeDasharray="2 7" />
    <path d="M240 314 138 553m143-200-46 209m331-209 71 200m-19-236 142 243"
      fill="none" stroke="#9b7950" strokeWidth="1" strokeOpacity=".67" />
    <g fill="#2d221b" stroke="#76583d">
      <path d="M0 143h47v228H0Zm66-91h52v316H66Zm87 88h73v204h-73Zm68-41h46v229h-46Z" />
      <path d="M605 132h61v210h-61Zm75 45h51v167h-51Zm70-110h50v299h-50Zm67 72h37v221h-37Z" />
      <path d="M23 312h123v49H23Zm9-26h60v32H32Zm681 30h128v48H713Z" />
    </g>
    <g fill="none" stroke="#795a3d" strokeWidth="8">
      <path d="M39 275V161h38l27-27h153m-116 134h73l37-37h54M649 233h38l40-39h98m-146 68h133l29 29h26" />
    </g>
    <path d="M39 275V161h38l27-27h153m-116 134h73l37-37h54M649 233h38l40-39h98m-146 68h133l29 29h26"
      fill="none" stroke="#c1905d" strokeWidth="1.2" />
    <path d="M96 95v28m14 14v46m72-18v91m14-91v71m38-86v61m417-53v22m110-77v104m26-102v143"
      stroke="#d9a468" strokeWidth="3" strokeDasharray="2 5" opacity=".7" />
    <path d="M80 254h126l35-35h370l46 41h119M148 263v148m545-150v150" stroke="#9f744c" strokeWidth="10" fill="none" />
    <path d="M80 252h126l35-34h370l46 40h119M148 263v148m545-150v150" stroke="#d2a476" strokeWidth="1.6" fill="none" />
    <circle cx="425" cy="312" r="180" fill={`url(#${id}-heat)`} opacity=".62" />
    <g fill="none" strokeLinejoin="round">
      <path d="M0 420h141l77-38h411l75 38h146M0 466h178l61-41h372l57 41h182" stroke="#241812" strokeWidth="16" />
      <path d="M0 420h141l77-38h411l75 38h146M0 466h178l61-41h372l57 41h182" stroke="#e8a968" strokeWidth="3" />
      <path className="metro-finale__pulse" d="M0 420h141l77-38h411l75 38h146M0 466h178l61-41h372l57 41h182" stroke="#fff0c8" strokeWidth="2.9" opacity=".86" strokeLinecap="round" />
    </g>
    <HydraulicCore x={425} y={310} scale={1.53} />
    <g fill="#ffe0a5" stroke="#453019" strokeWidth="1.1">
      {[84, 161, 220, 634, 700, 777].map((x, i) => <circle key={x} cx={x} cy={i === 2 || i === 3 ? 382 : 420} r="4" />)}
    </g>
    <path d="M594 264v-81l98-42h129" stroke="#cabe9b" strokeDasharray="5 6" fill="none" />
  </svg>
}

export function Finale({ lang, solved, assisted, onMap, onRestart }: FinaleProps) {
  const id = useId()
  const title = useRef<HTMLHeadingElement>(null)
  const t = copy[lang]
  const trace = optionalTrace(solved, assisted)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  return <section className="metro-finale" aria-labelledby={id + '-heading'} data-metro-trace={trace.ending}>
    <div className="metro-finale__hero">
      <RebuiltFoundry id={id.replace(/[^A-Za-z0-9_-]/g, '') + '-r02-finale'} />
      <div className="metro-finale__headline">
        <span>{t.badge}</span><h1 id={id + '-heading'} ref={title} tabIndex={-1}>{t.title}</h1><p>{t.sub}</p>
      </div>
      <dl className="metro-finale__metrics">
        {([[t.done, solved + assisted], [t.solved, solved], [t.assisted, assisted]] as const).map(([key, count]) =>
          <div key={key}><dt>{key}</dt><dd>{String(count).padStart(2, '0')}</dd></div>)}
      </dl>
    </div>
    <div className="metro-finale__transcript">
      <div className="metro-finale__voice">
        <span className="metro-finale__badge" aria-hidden="true">R</span><h2>{t.relay}</h2>
      </div>
      <div className="metro-finale__lines"><p>{t.line1}</p><p>{t.line2}</p></div>
      <dl className="metro-finale__checks" aria-label={t.verified}>
        {([[t.order,t.orderToken],[t.display,'L3 / R5'],[t.core,t.active]] as const).map(([name,value]) =>
          <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <aside className="metro-finale__echo">
        <div className="metro-finale__voice">
          <span className="metro-finale__badge" aria-hidden="true">E</span>
          <h2>{t.echo}</h2><b>{trace.count} / 7</b>
        </div>
        <small>{t.optional}</small>
        <p>{t[trace.ending]}</p>
      </aside>
      <div className="metro-finale__actions">
        <button type="button" data-home onClick={onMap}>{t.back}</button>
        <button type="button" data-restart onClick={onRestart}>{t.restart}</button>
      </div>
    </div>
  </section>
}
