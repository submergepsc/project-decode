import { memo } from 'react'
import type { Point } from './map-model'

const hues = {
  plate: ['#173b52', '#10263e', '#122e46', '#23485d'],
  dark: ['#112e42', '#0d2031', '#0b1727', '#254255'],
  lit: ['#24516b', '#14304a', '#142637', '#5b9ab2'],
  teal: ['#286778', '#1c475f', '#12334d', '#74c9d2'],
  shadow: ['#0d2337', '#091b2d', '#091726', '#1a3547'],
} as const

function Prism({ x, y, r, depth = 10, height = .46, kind = 'plate', opacity = 1 }: {
  x: number; y: number; r: number; depth?: number; height?: number
  kind?: keyof typeof hues; opacity?: number
}) {
  const a = r * height
  const [top, l, d, edge] = hues[kind]
  return <g opacity={opacity} transform={`translate(${x} ${y})`} strokeLinejoin="round">
    <path d={`M${-r} 0 0 ${a} 0 ${a + depth} ${-r} ${depth}Z`} fill={l} stroke={edge} strokeWidth=".7" />
    <path d={`M0 ${a} ${r} 0 ${r} ${depth} 0 ${a + depth}Z`} fill={d} stroke={edge} strokeWidth=".7" />
    <path d={`M0 ${-a} ${r} 0 0 ${a} ${-r} 0Z`} fill={top} stroke={edge} strokeWidth=".8" />
  </g>
}

const islands: readonly [number, number, number, number][] = [
  [132, 243, 122, 28], [122, 378, 111, 47], [192, 491, 100, 34],
  [290, 202, 156, 50], [350, 378, 118, 37], [384, 503, 110, 37],
  [517, 247, 136, 32], [520, 347, 139, 55], [582, 480, 120, 38],
  [712, 379, 137, 32], [739, 470, 128, 42], [768, 225, 155, 53],
  [926, 222, 130, 31], [905, 429, 118, 47], [1035, 312, 145, 67],
]

const towers: readonly [number, number, number, number, number][] = [
  [54, 337, 18, 39, 2], [81, 251, 22, 57, 2], [140, 229, 15, 43, 3], [184, 236, 12, 61, 2],
  [61, 392, 14, 67, 1], [154, 411, 24, 36, 2], [105, 467, 18, 56, 2], [186, 530, 15, 46, 1],
  [221, 230, 23, 41, 2], [240, 179, 16, 49, 2], [284, 208, 12, 46, 3], [348, 162, 22, 60, 2],
  [367, 299, 13, 54, 1], [407, 369, 23, 57, 2], [433, 358, 16, 78, 2], [386, 423, 15, 38, 2],
  [318, 451, 19, 52, 2], [390, 558, 14, 59, 2], [436, 472, 22, 45, 2], [476, 450, 20, 26, 1],
  [465, 239, 21, 72, 2], [530, 202, 10, 44, 3], [590, 218, 22, 63, 2], [621, 263, 12, 32, 1],
  [503, 375, 14, 45, 1], [589, 391, 13, 55, 2], [612, 361, 21, 47, 2], [617, 480, 22, 55, 2],
  [525, 530, 16, 36, 1], [602, 550, 16, 48, 13], [663, 530, 14, 50, 2], [753, 532, 21, 47, 3],
  [774, 434, 12, 72, 2], [676, 430, 15, 70, 2], [673, 241, 25, 68, 2], [626, 230, 12, 48, 1],
  [721, 186, 15, 59, 3], [778, 144, 23, 65, 1], [804, 154, 16, 58, 2], [849, 224, 22, 67, 2],
  [956, 213, 20, 65, 3], [988, 254, 18, 49, 2], [1034, 230, 18, 75, 3], [1131, 254, 19, 61, 2],
  [1115, 369, 20, 68, 2], [1085, 429, 15, 57, 1], [990, 447, 19, 36, 2], [969, 477, 16, 53, 3],
  [920, 490, 13, 53, 2], [873, 543, 18, 51, 2], [825, 500, 23, 50, 1],
]

function Tower({ spec }: { spec: typeof towers[number] }) {
  const [x, y, r, h, marker] = spec
  return <g>
    <Prism x={x} y={y + 7} r={r + 5} depth={6} kind="dark" />
    <Prism x={x} y={y - h} r={r} depth={h} kind={marker === 3 ? 'lit' : 'dark'} />
    <Prism x={x + 2} y={y - h - 4} r={r * .66} depth={4} kind="plate" />
    <path d={`M${x + r * .4} ${y - 7}v${-h + 12} m3 -3v${h - 20} M${x - r * .5} ${y + 1}v${-h + 10}`}
      fill="none" stroke={marker === 3 ? '#639cab' : '#355c6b'} strokeWidth=".75" opacity=".65" />
    {marker >= 2 && <g fill="#83e9d7">
      <rect x={x + r * .38} y={y - h + 7} width="2.1" height="4.6" opacity=".9" />
      <rect x={x - r * .48} y={y - h + 17} width="2" height="4" opacity=".45" />
    </g>}
    {marker === 3 && <path d={`M${x} ${y - h - 8}v-15m-5 4h10 m-7 -3h4`} fill="none" stroke="#47849b" />}
  </g>
}

function Landmark({ x, y, mark }: { x: number; y: number; mark: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <Prism x={0} y={12} r={74} depth={19} kind="shadow" />
    <Prism x={0} y={5} r={66} depth={9} kind="plate" />
    <Prism x={0} y={0} r={53} depth={7} kind="lit" />
    <path d="M-67 5 0 34 67 5M-57 12 0 37l57-25" stroke="#4f879e" opacity=".52" fill="none" />
    <path d="M-36 0 0-17 36 0 0 17Z" fill="#0f4358" stroke="#5799a5" strokeDasharray="2 5" />
    {mark === 1 && <g>
      <Prism x={-37} y={-43} r={13} depth={42} kind="lit" />
      <Prism x={36} y={-53} r={13} depth={48} kind="lit" />
      <path d="M-40-55 1-71 37-63v10L0-63l-40 18Z" fill="#234c60" stroke="#548699" />
      <path d="M-38-48 0-65l37 8" fill="none" stroke="#8ff5e3" opacity=".8" />
      <path d="M-39-39v26m75-35v27" stroke="#9ef8e7" strokeWidth="2" opacity=".65" />
    </g>}
    {mark === 2 && <g>
      <Prism x={0} y={-52} r={34} depth={38} kind="lit" />
      <Prism x={0} y={-58} r={27} depth={9} kind="teal" />
      <path d="M-21-41v19m5-17v17m6-14v18m24-19v17m7-19v16M0-46v18" stroke="#8de7d3" strokeWidth="1.5" opacity=".78" />
      <path d="M-18-62 0-70l18 8-18 8Z" stroke="#9ef8e7" fill="#286c73" />
    </g>}
    {mark === 3 && <g>
      <Prism x={0} y={-73} r={22} depth={59} kind="lit" />
      <path d="M0-86v-23m-8 12h16" stroke="#8de7d3" strokeWidth="1.4" fill="none" />
      <ellipse cx="0" cy="-77" rx="40" ry="16" fill="#4eabbd" fillOpacity=".08" stroke="#73c1ca" />
      <ellipse cx="0" cy="-77" rx="30" ry="11" fill="none" stroke="#7dd7d1" strokeDasharray="4 4" opacity=".65" />
      <path d="M-36-70 0-60 34-70M-19-54 0-46 19-54" fill="none" stroke="#8ce3db" opacity=".66" />
      <circle cx="0" cy="-109" r="2" fill="#a4f9e8" />
    </g>}
    {mark === 4 && <g>
      {([-25, 0, 25] as const).map((offset, i) =>
        <g key={offset} transform={`translate(${offset} ${Math.abs(offset) * .19})`}>
          <Prism x={0} y={-55 + i * 3} r={13} depth={47 - i * 3} kind={i === 1 ? 'teal' : 'lit'} />
          <path d="M-11-42-2-37v14l-9-5Zm13 5 7-4v14l-7 4Z" fill="#133342" stroke="#518a99" strokeWidth=".8" />
          <path d="M-8-40v10m3-7v10m10-11v11" stroke="#71d4cf" />
        </g>)}
    </g>}
    {mark === 5 && <g>
      <Prism x={0} y={-18} r={46} depth={17} kind="teal" />
      <path d="M0-135 39-100 39-61 0-31-39-61-39-100Z" fill="#24aabc" fillOpacity=".17" stroke="#6bd5d9" />
      <path d="M0-135 0-90 39-100 0-135-39-100 0-90v59m-39-69 0 39L0-77l39 16" fill="none" stroke="#6bd5d9" strokeOpacity=".76" />
      <path d="M0-109 20-83 0-58-20-83Z" fill="#76d8d5" fillOpacity=".55" stroke="#a4f9e8" />
      <path d="M-39-60-39-35m78-25v25M0-30v19" stroke="#7de2dc" opacity=".43" />
      <ellipse cx="0" cy="-84" rx="52" ry="20" stroke="#64c9d3" strokeDasharray="19 9 2 9" fill="none" opacity=".52" />
    </g>}
  </g>
}

const landmarks: readonly [number, number, number][] = [
  [108, 339, 1], [311, 253, 2], [550, 320, 3], [770, 228, 4], [1060, 305, 5],
]

export const Terrain = memo(function Terrain({ id, lang }: { id: string; lang: 'zh' | 'en' }) {
  const en = lang === 'en'
  const flashes: readonly Point[] = [[57, 477], [288, 543], [759, 567], [956, 565], [1139, 445]]
  return <>
    <defs>
      <pattern id={id + '-mesh'} width="36" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 18 18 9l18 9M0 36l18-9 18 9M18 9v18" stroke="#5390a2" strokeOpacity=".12" fill="none" />
        <circle cx="18" cy="9" r="1" fill="#69b0bb" opacity=".38" />
      </pattern>
      <radialGradient id={id + '-sea'} cx=".48" cy=".58" r=".68">
        <stop stopColor="#102c40" />
        <stop offset=".54" stopColor="#0c1e31" />
        <stop offset="1" stopColor="#091525" />
      </radialGradient>
      <linearGradient id={id + '-spill'} x2="0" y2="1">
        <stop stopColor="#3a9aa9" stopOpacity=".38" />
        <stop offset="1" stopColor="#3a9aa9" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d="M0 0H1200V660H0Z" fill={`url(#${id}-sea)`} />
    <path d="M10 10H1190V650H10Z" fill={`url(#${id}-mesh)`} />
    <path d="M22 91V22h124m909 0h123v69M22 568v70h124m909 0h123v-70" stroke="#345366" opacity=".66" fill="none" />
    <path d="M32 83V32h81m975 0h80v51M32 576v52h80m975 0h81v-52" stroke="#57a1b4" opacity=".54" fill="none" />
    <path d="M0 397h33l68 35v58l128 64 59-30 100 50 108-54 116 58 92-46 92 46 93-46 102 52 110-55v-62l86-44h23"
      stroke="#5498a6" opacity=".22" fill="none" />
    <path d="M0 416h25l68 35v59l135 67 60-30 100 50 108-54 116 58 92-46 91 46 94-46 102 52 129-65v-62l68-35h12"
      stroke="#376376" opacity=".27" fill="none" />
    {islands.map(([x, y, r, depth]) => <g key={x + ',' + y}>
      <path d={`M${x - r} ${y + depth - 6}l${r} ${r * .46} ${r} ${-r * .46}v25L${x} ${y + depth + r * .46 + 43} ${x - r} ${y + depth + 25}Z`}
        fill={`url(#${id}-spill)`} opacity=".43" />
      <Prism {...{ x, y, r, depth }} kind="shadow" />
      <Prism x={x + 5} y={y - 4} r={r * .83} depth={7} kind="dark" />
      <path d={`M${x - r * .45} ${y + r * .25 + 7}l${r * .45} ${r * .22} ${r * .45} ${-r * .22}`}
        stroke="#356070" fill="none" opacity=".8" />
    </g>)}
    {towers.filter(spec => spec[1] < 300).map(spec => <Tower key={spec[0] + ',' + spec[1]} spec={spec} />)}
    {towers.filter(spec => spec[1] >= 300).map(spec => <Tower key={spec[0] + ',' + spec[1]} spec={spec} />)}
    {landmarks.map(([x, y, mark]) => <Landmark key={mark} {...{ x, y, mark }} />)}
    {flashes.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`} fill="none" stroke="#549baa" opacity=".34">
      <path d="M-11 0H11M0-11V11M-5-5H5V5H-5Z" />
      <circle r="1.5" fill="#64ead5" />
    </g>)}
    <g className="world-arttext">
      <text x="73" y="74">NEXUS / R01</text>
      <text x="73" y="99">{en ? 'MAPPED SYSTEMS' : '本区设备拓扑'}</text>
      <text x="1127" y="69" textAnchor="end">SECTOR 01</text>
      <text x="1127" y="94" textAnchor="end">{en ? 'DARK MESH' : '暗网格'}</text>
      <path d="M74 112h114l12-9m800 0 9 9h118" stroke="#4f7d8d" fill="none" />
      <text x="73" y="600">{en ? '01 // INTAKE PLATFORM' : '01 // 接入平台'}</text>
      <text x="548" y="601" textAnchor="middle">{en ? '03 // RELAY SPAN' : '03 // 中继跨桥'}</text>
      <text x="1127" y="600" textAnchor="end">{en ? '05 // NEXUS CORE' : '05 // NEXUS 核心'}</text>
      <path d="M75 618H326m45 0h459m44 0h252" stroke="#376073" strokeDasharray="2 7" fill="none" />
    </g>
  </>
})
