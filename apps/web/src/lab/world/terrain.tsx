import { memo } from 'react'

type Point = readonly [number, number]
const chambers: readonly [number, number, number, number, boolean][] = [
  [190, 120, 143, 98, false], [352, 154, 127, 105, true], [245, 408, 147, 101, false],
  [620, 105, 145, 109, false], [813, 155, 150, 99, true], [571, 421, 155, 106, false],
  [789, 440, 156, 100, true],
]
const traces: readonly [string, boolean][] = [
  ['M39 194H103l53-53h29m146 13h38l25-25h104', false],
  ['M39 399h93l48 48h59m151 12h57l40-40h63', false],
  ['M449 179h72l31 31h69m124-21h44l25 25h41', true],
  ['M684 423h70l37 37h34m104 7h63l33-33h98', true],
  ['M642 115h123l39 39h47m120 4h69l37-37h66', false],
  ['M102 529h105l25 25h286m176 0h114l25-25h286', false],
]

function Chamber({ room }: { room: typeof chambers[number] }) {
  const [x, y, w, h, shifted] = room
  const accent = shifted ? '#9a75c2' : '#439782'
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M12 0H${w - 12}L${w} 12V${h - 11}l-12 11H11L0 ${h - 11}V12Z`} fill={shifted ? '#1f2030' : '#142a27'} stroke={accent} strokeOpacity=".59" />
    <path d={`M17 7H${w - 17}l10 9v${h - 32}l-10 9H16L7 ${h - 16}V16Z`} fill={shifted ? '#262437' : '#19332d'} stroke={accent} strokeOpacity=".37" />
    <path d={`M26 9H${w - 21}M26 ${h - 10}H${w - 21}M9 28v${h - 55}m${w - 19} ${55 - h}v${h - 55}`} fill="none"
      stroke={accent} strokeOpacity=".67" strokeDasharray="4 5" />
    {[17,w - 17].flatMap(cx => [18,h - 18].map(cy => <circle key={cx + ',' + cy} cx={cx} cy={cy} r="1.5" fill={accent} />))}
  </g>
}

function PulseTerminal({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-49-47H41l14 14V32H-55v-72Z" fill="#16362f" stroke="#6fbaa4" />
    <rect x="-45" y="-37" width="89" height="43" rx="3" fill="#0c231e" stroke="#448676" />
    <path d="M-37-26H37M-37-16H37M-37-6H37" stroke="#4d8579" strokeOpacity=".54" />
    <path d="M-38-16h11l5-9 7 19 7-13 8 2 6-11 5 24 6-12h21" fill="none" stroke="#8de8c8" strokeWidth="1.5" />
    <path d="M-22 16h42l7 7h-54Z" fill="#377864" stroke="#6fbaa4" />
    <circle cx="-39" cy="19" r="2.3" fill="#aaffdf" /><circle cx="39" cy="19" r="2.3" fill="#b991e7" />
  </g>
}

function ParseBench({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-78-36-57-60H57l21 24v74L57 59H-57l-21-21Z" fill="#153630" stroke="#62b8a3" strokeWidth="1.2" />
    <path d="M-59-35-43-50H43l16 15v49L43 30H-43l-16-16Z" fill="#0d2724" stroke="#4d8f83" />
    <path d="M0-35v12l-25 19v8m25-27 25 19v8m0 0 12 10v6m-12-16-12 10v6" fill="none" stroke="#8cdfc3" strokeWidth="1.65" />
    {([[0,-38],[-25,9],[25,0],[13,20],[37,20]] as const).map(([cx,cy]) =>
      <rect key={cx + ',' + cy} x={cx - 4} y={cy - 3} width="8" height="6" fill="#345d56" stroke="#a2e5ce" />)}
    <path d="M-52 45H52" stroke="#8cd3ba" strokeDasharray="3 5" />
    <path d="M-65-32v59m130-59v59" stroke="#458e7f" strokeWidth="2" />
  </g>
}

export function PhaseLens({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-92-45-66-71H65l27 26v91L65 73H-66l-26-27Z" fill="#191d2a" stroke="#8093a1" />
    <path d="M-80-42-58-63H59l21 21v78L59 59H-58l-22-23Z" fill="#132e2c" stroke="#539789" />
    <path d="M-92 0h36m112 0h36m-92-72v21m0 104v20" stroke="#98b1b6" strokeDasharray="3 4" />
    <circle r="49" fill="#122422" stroke="#64ad99" strokeWidth="1.3" />
    <circle r="44" fill="none" stroke="#6fc0af" strokeWidth="2.6" strokeDasharray="1 5" />
    <circle r="37" fill="#1b3032" stroke="#91dfc7" strokeOpacity=".67" />
    <path d="M-30 9a32 32 0 0 1 45-36M30-9a32 32 0 0 1-45 36" fill="none" stroke="#9df0d6" strokeWidth="2.2" />
    <path d="M-31-12a34 34 0 0 1 44-19M31 12a34 34 0 0 1-44 19" fill="none" stroke="#c29ce8" strokeWidth="1.55" />
    <path d="M0-23V0l18 8m-18-8-11-18" stroke="#daf8ec" fill="none" strokeWidth="1.25" />
    <path d="M0 0-10 18" stroke="#ceaae8" strokeWidth="2" />
    <circle r="2.9" fill="#d7fff1" />
    <path d="M-75-18h13m-13 8h10m-10 8h7m55 53h25" stroke="#a7eed4" strokeWidth="1.2" />
    <path d="M62-18h13m-10 8h10m-7 8h7" stroke="#c9a0e2" strokeWidth="1.2" />
    <circle cx="-67" cy="27" r="2.3" fill="#a7f1d9" /><circle cx="67" cy="27" r="2.3" fill="#d1a5e1" />
  </g>
}

function Oscilloscope() {
  return <g transform="translate(255 162)" fill="none">
    <rect x="-41" y="-24" width="81" height="46" rx="2" fill="#122824" stroke="#538a7e" />
    <path d="M-34 0H34m-23-17v34m-23-34v34" stroke="#2d5b51" />
    <path d="M-36 3c7-17 12-17 18 0s12 17 19 0 12-17 18 0 11 16 17 0" stroke="#91e3c4" strokeWidth="1.3" />
  </g>
}

function Classifier() {
  const dots: readonly Point[] = [[-27,-15],[-20,-7],[-17,-14],[-11,-6],[-9,3],[8,2],[13,11],[17,3],[24,8],[22,17],[30,19]]
  return <g transform="translate(681 151)">
    <rect x="-47" y="-29" width="91" height="53" rx="3" fill="#142b27" stroke="#548d7c" />
    <path d="M-34-21v40h69M-34-5h69m-29-16v40" fill="none" stroke="#3d615a" />
    {dots.map(([cx,cy], i) => <circle key={cx} cx={cx} cy={cy} r={i === 5 ? 3 : 2}
      fill={i < 5 ? '#7bddbf' : i === 5 ? '#e5faeb' : '#b386d6'} />)}
  </g>
}

export const LabArtwork = memo(function LabArtwork({ id, lang, west, east }: {
  id: string; lang: 'zh' | 'en'; west: boolean; east: boolean
}) {
  const zh = lang === 'zh'
  return <>
    <defs>
      <radialGradient id={id + '-ground'} cx=".46" cy=".49" r=".7">
        <stop stopColor="#1b3932" /><stop offset=".58" stopColor="#112620" /><stop offset="1" stopColor="#0b1716" />
      </radialGradient>
      <pattern id={id + '-sampling'} width="34" height="34" patternUnits="userSpaceOnUse">
        <path d="M0 34V0h34" stroke="#69ab96" strokeOpacity=".16" fill="none" />
        <path d="M17 14v6m-3-3h6" stroke="#6b9f90" strokeOpacity=".28" />
      </pattern>
      <linearGradient id={id + '-glass'}>
        <stop stopColor="#2d6255" stopOpacity=".1" /><stop offset=".64" stopColor="#588476" stopOpacity=".28" /><stop offset="1" stopColor="#6b517b" stopOpacity=".18" />
      </linearGradient>
      <linearGradient id={id + '-fog'}>
        <stop stopColor="#1a1c2a" stopOpacity=".13" /><stop offset=".24" stopColor="#1c1b2b" stopOpacity=".89" /><stop offset="1" stopColor="#151723" stopOpacity=".96" />
      </linearGradient>
      <pattern id={id + '-unknown'} width="13" height="13" patternUnits="userSpaceOnUse">
        <path d="M0 13 13 0" stroke="#ae85c8" strokeOpacity=".15" />
      </pattern>
    </defs>
    <path d="M0 0h1200v640H0Z" fill={`url(#${id}-ground)`} />
    <path d="M17 17h1166v606H17Z" fill={`url(#${id}-sampling)`} />
    <path d="M22 121V22h1156v99M22 521v96h1156v-96" stroke="#4d8c7d" strokeOpacity=".7" fill="none" />
    <path d="M35 98V35h60m1010 0h60v63M35 546v58h60m1010 0h60v-58" stroke="#82b7a8" fill="none" />
    <path d="M69 113h1056l32 30v401l-32 24H69l-30-28V143Z" fill={`url(#${id}-glass)`} stroke="#447e70" strokeOpacity=".69" />
    <path d="M43 276 80 248h1065l22 23v116l-30 23H75l-32-31Z" fill="#173831" stroke="#467968" strokeWidth="1.4" />
    <path d="M45 285h1117m-1117 97h1117m-1074-135v166m147-166v166m119-166v166m168-166v166m125-166v166m151-166v166m127-166v166m177-166v166"
      fill="none" stroke="#78bdad" strokeOpacity=".39" strokeDasharray="3 7" />
    <g opacity=".69" fill="none">
      {traces.map(([d, shifted]) => <g key={d}>
        <path d={d} stroke="#102522" strokeWidth="8" />
        <path d={d} stroke={shifted ? '#8665a4' : '#4c937f'} strokeWidth="3" />
        <path d={d} stroke={shifted ? '#ba9cdd' : '#92cbba'} strokeWidth=".9" strokeDasharray={shifted ? '4 5' : undefined} />
      </g>)}
    </g>
    {chambers.map(room => <Chamber key={room[0]} room={room} />)}
    <Oscilloscope /><Classifier />
    <g fill="none" strokeWidth="1.45">
      <path d="M377 199v29l29-13 33 14v-35l31 25" stroke="#b796d2" />
      <path d="M262 450h107m-107 8h107m-107 9h76m-76 9h94" stroke="#639e93" strokeDasharray="13 6 3 4" />
      <path d="M588 448h118m-118 13h118m-118 13h90m-90 13h107" stroke="#78af9c" strokeDasharray="4 5" />
      <path d="M827 481s12-24 23 0 22 24 34 0 20-24 30 0m-86 5s12-20 23 0 22 20 33 0 20-20 29 0" stroke="#a789ce" />
      <path d="M843 183v44m-10-34h21m16-13v42m-10-31h21m17-12v49m-10-31h21" stroke="#ba98d4" />
    </g>
    <PulseTerminal x={130} y={295} /><ParseBench x={549} y={296} /><PhaseLens x={1045} y={299} scale={1.06} />
    {!west && <g>
      <path d="M176 105h487v450H188v-88l-20-20V425l41-40v-93l-36-36v-51l21-30Z" fill={`url(#${id}-fog)`} />
      <path d="M212 105h451v450H209v-88l-20-20V425l40-40v-93l-36-36v-51l20-30Z" fill={`url(#${id}-unknown)`} />
      <path d="M212 119v54l-19 31v50l36 36v95l-39 39v29" fill="none" stroke="#a88bbd" strokeOpacity=".45" strokeDasharray="2 6" />
    </g>}
    {!east && <g>
      <path d="M594 105h565v451H585V450l37-37V276l-43-43V171Z" fill={`url(#${id}-fog)`} />
      <path d="M644 105h515v451H641V449l26-27V278l-43-42V170Z" fill={`url(#${id}-unknown)`} />
      <path d="M641 122v47l-17 8v58l43 43v145l-26 27v91" fill="none" stroke="#a88bbd" strokeOpacity=".47" strokeDasharray="2 6" />
    </g>}
    <g className="lab-world__annotation">
      <text x="57" y="62" className="lab-world__scheme">NEXUS / R03 • INSTRUMENT SURVEY</text>
      <text x="57" y="89">{zh ? '科研禁区 / 只读仪表图' : 'RESTRICTED LAB / READ-ONLY PLAN'}</text>
      <text x="1141" y="62" textAnchor="end">{zh ? '采样时间层' : 'ACQUISITION TIME LAYER'}</text>
      <text x="1141" y="89" textAnchor="end">{zh ? '本地坐标 • 两组时基' : 'LOCAL COORDINATES • DUAL CLOCKS'}</text>
      <text x="66" y="588">{zh ? 'A // 路由检录' : 'A // ROUTING INTAKE'}</text>
      <text x="553" y="588" textAnchor="middle">{zh ? 'B // 程序核验' : 'B // COMPILER BENCH'}</text>
      <text x="1130" y="588" textAnchor="end">{zh ? 'C // 时基复核' : 'C // CLOCK COMPARATOR'}</text>
      {(!west || !east) && <text x={west ? '920' : '760'} y="536" textAnchor="middle">
        {zh ? '采样未校准 / 区段隔离' : 'UNCALIBRATED / ZONE ISOLATED'}
      </text>}
    </g>
  </>
})
