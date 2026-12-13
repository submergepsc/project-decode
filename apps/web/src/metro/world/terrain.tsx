import { memo } from 'react'

interface ArtworkProps {
  id: string
  lang: 'zh' | 'en'
  west: boolean
  east: boolean
}

const blocks: readonly [x: number, y: number, w: number, h: number, bay: number][] = [
  [55, 223, 58, 84, 3], [57, 393, 75, 115, 4], [141, 429, 40, 80, 2],
  [229, 197, 90, 58, 5], [328, 106, 85, 39, 5], [374, 296, 93, 46, 4],
  [222, 387, 103, 40, 4], [343, 443, 72, 91, 2], [420, 458, 93, 56, 5],
  [461, 130, 72, 83, 3], [545, 105, 75, 76, 3], [681, 198, 85, 53, 4],
  [727, 262, 119, 51, 5], [772, 401, 57, 54, 3], [788, 490, 101, 45, 5],
  [845, 129, 73, 56, 4], [940, 161, 95, 65, 4], [1083, 150, 62, 61, 3],
  [1072, 411, 77, 71, 4], [955, 471, 98, 51, 5], [1054, 507, 72, 40, 5],
]

function MachineShed({ spec }: { spec: (typeof blocks)[number] }) {
  const [x, y, w, h, bays] = spec
  return <g transform={`translate(${x} ${y})`} strokeWidth="1.1">
    <path d={`M0 0H${w}L${w+8} 8v${h}H8L0 ${h}Z`} fill="#1c1814" stroke="#3c3028" />
    <path d={`M3 4H${w-4}V${h-10}H3Z`} fill="#2b2722" stroke="#625040" />
    <path d={`M8 11H${w-9}v${h-34}H8Z`} fill="#3b3228" stroke="#4a4235" />
    <path d={`M5 ${h-10}H${w-4}V${h-3}H5Z`} fill="#211c19" stroke="#534337" />
    {Array.from({length: bays}, (_, i) => {
      const step = (w - 18) / bays
      return <g key={i} transform={`translate(${9 + i * step} 0)`}>
        <path d={`M0 13v${h - 34}h${step - 4}V13Z`} fill="#372d24" stroke="#6f5a40" opacity=".8" />
        <path d={`M3 16H${step-7}M1 ${h-7}H${step-6}`} stroke={i % 3 === bays % 3 ? '#c59454' : '#786246'} opacity=".78" strokeWidth="1.2" />
      </g>
    })}
    <circle cx="5" cy="7" r="1.35" fill="#ad8a62" />
    <circle cx={w - 8} cy={h - 6} r="1.35" fill="#ad8a62" />
  </g>
}

function Chimney({ x, y, size }: { x: number; y: number; size: number }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-17 43 11 38 17 42 15 50-17 54Z" fill="#130f0c" stroke="#564536" />
    <path d="M-9-31 9-31 13 47H-13Z" fill="#2f2921" stroke="#8d7050" />
    <path d="M-7-30 2-29 6 47H-8Z" fill="#624630" />
    <ellipse cy="-31" rx="12" ry="4.8" fill="#120f10" stroke="#ab7950" />
    <path d="M-10-16h20m-21 11h22m-23 40h24" fill="none" stroke="#a66c49" opacity=".7" />
    <path d="M6-24 9 38" fill="none" stroke="#cb965b" opacity=".45" />
  </g>
}

function IntakeCrane() {
  return <g transform="translate(140 282)">
    <path d="M-89 24H89V68H-89Z" fill="#1a1714" stroke="#68523a" />
    <path d="M-78 30H78M-78 42H78M-78 54H78" fill="none" stroke="#654c34" opacity=".62" />
    <path d="M-64 30H-37v19H-64ZM35 30h29v19H35Z" fill="#57442c" stroke="#9f7849" />
    <path d="M-67 13V-86H-53V13Zm119 0V-86H66V13Z" fill="#4d3927" stroke="#b07d48" />
    <path d="M-75-89H75V-72H-75Z" fill="#4f3623" stroke="#c99862" />
    <path d="m-69-86 16 11 16-11 16 11 16-11 16 11 16-11 16 11 16-11 12 8" fill="none" stroke="#ad8056" />
    <path d="M-22-85H17V-72H-22Z" fill="#a57342" stroke="#e6b875" />
    <path d="M-2-73V-29m0 0c-9 0-9 11-2 11 5 0 7-3 7-6" fill="none" stroke="#e3b481" strokeWidth="2" />
    <path d="M-60-71v84m118-84v84" stroke="#ad8056" strokeDasharray="2 9" strokeWidth="5" />
    <path d="M-78 62H78" stroke="#a77841" strokeDasharray="6 5" strokeWidth="3" />
  </g>
}

function SegmentHeader() {
  return <g transform="translate(546 266)">
    <path d="M-54 9H54l12 12v56H-66V21Z" fill="#211b17" stroke="#916038" />
    <path d="M-48 0H48L58 10V85H-58V10Z" fill="#483326" stroke="#d2975b" />
    <rect x="-42" y="7" width="84" height="60" rx="2" fill="#171412" stroke="#895931" />
    <g stroke="#f09a47" strokeWidth="4" strokeLinecap="square" fill="none">
      <path d="M-34 17H-12m0 6v7m0 9v8m-22-17h22m-22 19h22" />
      <path d="M7 17h23M7 22v7m0 4h23m0 7v8M7 52h23" />
    </g>
    <path d="M-33 62H32M-54 74h108" stroke="#a8784a" strokeDasharray="4 5" />
    <path d="M-68 76v-61m136 61v-61" fill="none" stroke="#6e5338" />
  </g>
}

export function HydraulicCore({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} strokeLinejoin="round">
    <path d="M-107 46-74 15H73l34 31v44l-35 18H-72l-35-18Z" fill="#2d231b" stroke="#93613a" />
    <path d="M-102 45-71 20H70l32 25-33 26H-69Z" fill="#5e3e24" stroke="#b48048" />
    <path d="M-98 82-70 104H70l27-22m-166-8v25m140-25v25" fill="none" stroke="#845e3f" />
    <path d="M-88 27v-60h25v65m126 0v-65h25v60" fill="#372820" stroke="#b28255" />
    <path d="M-86-11h21m129 0h20M-83-26v49m161-49v49" fill="none" stroke="#c68f59" opacity=".65" />
    <path d="M-72-28h31m83 0h32" stroke="#c89159" strokeWidth="7" />
    <path d="M-72-28h31m83 0h32" stroke="#543727" strokeWidth="3" />
    <circle r="53" fill="#241917" stroke="#a66e3d" strokeWidth="3" />
    <circle r="46" fill="#37281d" stroke="#dcab72" />
    <circle r="41" fill="none" stroke="#b27649" strokeWidth="5" strokeDasharray="3 6" />
    <circle r="33" fill="#302217" stroke="#e39d56" />
    <g fill="none" stroke="#e6a056" strokeWidth="4">
      <path d="M-17-20H17l9 14H-26l9 14H17M-17 21H17" />
      <circle r="28" strokeWidth="1" strokeDasharray="21 9" />
    </g>
    <circle cx="0" cy="-54" r="2.4" fill="#f8cc87" />
    <circle cx="0" cy="53" r="2.4" fill="#f8cc87" />
    <path d="M-54 52H54" fill="none" stroke="#e7ba76" strokeDasharray="3 5" strokeWidth="1.4" />
  </g>
}

const pipes = [
  'M43 191h78l23-23h68l34-34h74l23-23h133',
  'M28 395h39l56-56h48l49-49h132l33-33h45',
  'M35 535h124l18-17h128l33 33h310l33-33h102l39 39h229',
  'M491 225h82l26-26h32l43-43h152',
  'M700 393h75l29 29h69l36-36h171l35 35h41',
  'M870 178h55l29-29h147l37 37h28',
  'M1012 430h53l25 25h76',
]

export const FoundryArtwork = memo(function FoundryArtwork({ id, lang, west, east }: ArtworkProps) {
  const zh = lang === 'zh'
  return <>
    <defs>
      <radialGradient id={id + '-metal'} cx=".45" cy=".47" r=".65">
        <stop offset="0" stopColor="#36291f" />
        <stop offset=".65" stopColor="#231b17" />
        <stop offset="1" stopColor="#171413" />
      </radialGradient>
      <pattern id={id + '-calibration'} width="30" height="30" patternUnits="userSpaceOnUse">
        <path d="M0 30V0h30" stroke="#9c805e" strokeOpacity=".15" strokeWidth=".9" fill="none" />
        <path d="M-2 0H2M0-2V2" stroke="#b9895a" strokeOpacity=".4" strokeWidth=".85" />
      </pattern>
      <pattern id={id + '-hazard'} width="16" height="9" patternUnits="userSpaceOnUse">
        <path d="M-4 10 4-1m0 11 8-11m0 11 8-11" stroke="#c2945c" strokeOpacity=".48" strokeWidth="4" />
      </pattern>
      <linearGradient id={id + '-west-fog'} x1="0%" x2="100%">
        <stop stopColor="#181410" stopOpacity=".13" />
        <stop offset=".25" stopColor="#181410" stopOpacity=".67" />
        <stop offset="1" stopColor="#151312" stopOpacity=".79" />
      </linearGradient>
      <linearGradient id={id + '-east-fog'} x1="0%" x2="100%">
        <stop stopColor="#161310" stopOpacity="0" />
        <stop offset=".19" stopColor="#181511" stopOpacity=".68" />
        <stop offset="1" stopColor="#181511" stopOpacity=".79" />
      </linearGradient>
    </defs>
    <path d="M0 0h1200v640H0Z" fill={`url(#${id}-metal)`} />
    <path d="M15 15h1170v610H15Z" fill={`url(#${id}-calibration)`} />
    <path d="M19 115V20h1162v95M19 529v91h1162v-91" fill="none" stroke="#755337" opacity=".8" />
    <path d="M29 114V30h43m1050 0h49v84M29 526v84h43m1050 0h49v-84" fill="none" stroke="#b48d5c" />
    <path d="M32 113h1135m-1135 443h1135" fill="none" stroke="#785a42" strokeDasharray="2 7" />
    <g fill="#ab8052" opacity=".88">
      {[33, 1167].flatMap(x => [38, 591].map(y => <circle key={x + ',' + y} {...{cx:x,cy:y}} r="2.4" />))}
    </g>
    <path d="M45 281h1110v106H45Z" fill="#261f1a" stroke="#634d36" />
    <path d="M47 292h1106M47 374h1106" stroke="#8d7352" strokeDasharray="14 7 2 7" strokeOpacity=".57" />
    <path d="M224 132v421m392-426v428m308-427v425" fill="none" stroke="#8e6947" strokeDasharray="3 8" opacity=".55" />
    {pipes.map((pipe, i) => <g key={pipe} fill="none" strokeLinejoin="round">
      <path d={pipe} stroke="#15120f" strokeWidth="9" />
      <path d={pipe} stroke={i % 3 ? '#6a4a32' : '#8d6b45'} strokeWidth="5" />
      <path d={pipe} stroke="#bc8e56" strokeWidth="1" opacity=".66" />
    </g>)}
    <g opacity=".8">{blocks.map(spec => <MachineShed key={spec[0] + ',' + spec[1]} spec={spec} />)}</g>
    <Chimney x={99} y={164} size={.9} /><Chimney x={130} y={144} size={.72} />
    <Chimney x={259} y={402} size={.51} /><Chimney x={450} y={146} size={.8} />
    <Chimney x={529} y={461} size={.78} /><Chimney x={748} y={126} size={.72} />
    <Chimney x={1048} y={187} size={.94} /><Chimney x={1076} y={181} size={.72} />
    <g fill={`url(#${id}-hazard)`}>
      <path d="M67 367h135v9H67Zm409 13h139v10H476Zm493 30h155v9H969Z" />
    </g>
    <IntakeCrane />
    <SegmentHeader />
    <HydraulicCore x={1039} y={303} scale={.86} />
    {!west && <g className="metro-world__obscured">
      <path d="M205 118H687v443H178V368l46-45V230l-43-44Z" fill={`url(#${id}-west-fog)`} />
      <path d="M226 130v68l22 23v101l-44 44v153" fill="none" stroke="#ab8160" strokeDasharray="2 7" strokeOpacity=".5" />
    </g>}
    {!east && <g className="metro-world__obscured">
      <path d="M610 115h557v447H592v-82l37-37V257l-44-41Z" fill={`url(#${id}-east-fog)`} />
      <path d="M663 128v83l27 27v182l-42 42v88" fill="none" stroke="#ab8160" strokeDasharray="2 7" strokeOpacity=".46" />
    </g>}
    <g className="metro-world__maptext">
      <text x="54" y="65" className="metro-world__eyebrow">NEXUS / R02 • FIELD PLAN</text>
      <text x="54" y="90">{zh ? '工业调度图 / 装配轨道' : 'INDUSTRIAL CONTROL / ASSEMBLY TRACKS'}</text>
      <text x="1141" y="68" textAnchor="end">{zh ? '机务区域 02' : 'MACHINERY DIVISION 02'}</text>
      <text x="1141" y="91" textAnchor="end">1200 × 640 • LOCAL GRID</text>
      <text x="66" y="582">{zh ? 'A // 接驳铸造场' : 'A // DISPATCH YARD'}</text>
      <text x="552" y="582" textAnchor="middle">{zh ? 'B // 装配通道' : 'B // ASSEMBLY LINE'}</text>
      <text x="1134" y="582" textAnchor="end">{zh ? 'C // 机械主控' : 'C // CONTROL FOUNDRY'}</text>
      {(!west || !east) && <text x={west ? '915' : '605'} y="537" textAnchor="middle">
        {zh ? '未测区段 / 等待开闸' : 'UNSURVEYED / GATE CLOSED'}
      </text>}
    </g>
  </>
})
