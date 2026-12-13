import { memo } from 'react'

function Glyph({ mark }: { mark: number }) {
  const shapes = [
    'M-20-18h40v36h-40ZM0-18v36m-20-18h40m-31-11h9v8h-9Zm18 18h9v8h-9Z',
    'M-24 12h12l11-12h12l10-11h9m-41 23h23l12 10m-20-22-1-13m-11 13-12-12',
    'M-24 16-10-17h21l12 33ZM-10-17 0 3l11-20M-24 16 0 3l23 13',
    'M0-22 21-8l-7 23-28 0-7-23ZM0-22 0 20M-21-8 14 15M21-8-14 15',
  ]
  const points = [
    [[-20,-18],[20,18],[0,0]], [[-24,12],[30,-11],[24,22]], [[-24,16],[0,3],[11,-17]], [[0,-22],[-21,-8],[14,15]],
  ][mark]!
  return <g fill="none" strokeWidth="1.65">
    <path d={shapes[mark]} stroke="#e7a0af" />
    {points.map(([cx,cy], i) => <circle key={i} {...{ cx,cy }} r="2.5" fill="#ffc2cb" stroke="#5d263a" />)}
  </g>
}

function Vault({ x, y, mark, clear }: { x: number; y: number; mark: number; clear: boolean }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-116-40-80-75H80l36 35v65L80 61H-80l-36-36Z" fill={clear ? '#3a242d' : '#271a23'} stroke="#774156" />
    <path d="M-105-34-75-65H75l30 31v52L75 51H-75l-30-33Z" fill="#361e2a" stroke="#8e5166" />
    <path d="M-94-30-65-59H65l29 29v44L65 43H-65l-29-29Z" fill="#251b24" stroke="#623448" />
    <path d="M-89-25h36m106 0h36m-177 7h23m131 0h23m-177 12h18m141 0h18m-177 16h23m131 0h23"
      fill="none" stroke="#a36376" strokeDasharray="2 4" />
    <path d="M-49-15-26-40H26l23 25v30L26 36H-26l-23-21Z" fill={clear ? '#562f37' : '#421f2e'} stroke={clear ? '#e8a8b0' : '#b55f75'} />
    <g transform="translate(0 -2)"><Glyph mark={mark} /></g>
    <circle cx="-67" cy="-40" r="2.2" fill="#c38a9c" />
    <circle cx="67" cy="-40" r="2.2" fill="#c38a9c" />
  </g>
}

export function IndexIris({ x, y, scale = 1, restored = false }: {
  x: number; y: number; scale?: number; restored?: boolean
}) {
  const light = restored ? '#ffe2c5' : '#ffc2ca'
  const middle = restored ? '#d78a76' : '#d75878'
  return <g transform={`translate(${x} ${y}) scale(${scale})`} strokeLinejoin="round">
    <path d="M-139-38-84-92H83l56 54v78l-56 53H-84l-55-53Z" fill="#261923" stroke="#93445d" />
    <path d="M-126-34-78-81H78l48 47v68L78 81H-78l-48-47Z" fill="#361e2b" stroke="#aa5770" />
    <path d="M-111-24-68-69H68l43 45v47L68 65H-68l-43-42Z" fill="#482734" stroke="#87425c" />
    <circle r="70" fill="#241725" stroke="#b65c77" />
    <circle r="64" fill="none" stroke={middle} strokeOpacity=".8" strokeDasharray="1 5" strokeWidth="4" />
    <circle r="55" fill="#391d2b" stroke={middle} />
    {[0, 60, 120, 180, 240, 300].map(a => <g key={a} transform={`rotate(${a})`}>
      <path d="M0-54C26-54 47-45 51-21L19-9 9-28-17-48Z" fill={restored ? '#653638' : '#4a2337'} stroke={middle} strokeWidth=".9" />
      <path d="M3-62h10" stroke={light} strokeWidth="1.15" />
    </g>)}
    <circle r={restored ? 31 : 22} fill={restored ? '#733e3c' : '#221623'} stroke={light} strokeWidth="2" />
    <path d={restored ? 'M0-22 22 0 0 22-22 0ZM-10 0h20m-10-10v20' : 'M0-15 15 0 0 15-15 0ZM-8 0H8'}
      fill="none" stroke={light} strokeWidth="1.65" />
    <circle r="2.4" fill={light} />
    <path d="M-123 8h28m190 0h28M-123 13h28m190 0h28" stroke={middle} strokeDasharray="3 5" />
    <path d="M0-80v10m0 140v10" stroke={light} strokeOpacity=".7" />
  </g>
}

const shardCells: readonly [number, number, number, number][] = [
  [55,233,26,9],[110,279,41,6],[78,414,47,11],[128,492,20,8],[90,161,46,7],
  [365,267,33,9],[410,186,27,12],[466,462,38,8],[540,506,18,14],[593,119,40,13],
  [706,176,31,10],[754,493,38,7],[817,252,25,7],[1136,228,33,10],[1115,384,42,12],
  [1076,475,20,8],[1095,154,38,10],[377,538,23,6],[654,549,28,9],[981,532,41,14],
]

export const ZeroArtwork = memo(function ZeroArtwork({ id, lang, cleared }: {
  id: string; lang: 'zh' | 'en'; cleared: readonly string[]
}) {
  const zh = lang === 'zh'
  return <>
    <defs>
      <radialGradient id={id + '-well'} cx=".5" cy=".52" r=".65">
        <stop stopColor="#3c222d" /><stop offset=".57" stopColor="#251922" /><stop offset="1" stopColor="#101016" />
      </radialGradient>
      <pattern id={id + '-nexus'} width="29" height="29" patternUnits="userSpaceOnUse">
        <path d="M0 29V0h29M0 0l7 7m15 15 7 7" fill="none" stroke="#a26076" strokeOpacity=".19" />
        <circle cx="14.5" cy="14.5" r="1" fill="#a26076" fillOpacity=".32" />
      </pattern>
      <linearGradient id={id + '-panel'} x1="0%" x2="100%">
        <stop stopColor="#513142" stopOpacity=".43" /><stop offset=".5" stopColor="#321f2b" stopOpacity=".66" /><stop offset="1" stopColor="#513142" stopOpacity=".45" />
      </linearGradient>
    </defs>
    <path d="M0 0h1200v626H0Z" fill={`url(#${id}-well)`} />
    <path d="M17 17h1166v592H17Z" fill={`url(#${id}-nexus)`} />
    <path d="M25 122V24h1150v98M25 504v98h1150v-98" fill="none" stroke="#784354" />
    <path d="M37 89V36h60m1006 0h60v53M37 538v52h60m1006 0h60v-52" fill="none" stroke="#b37385" strokeOpacity=".65" />
    <path d="M77 175 144 108H1056l67 67v270l-72 73H151l-74-74Z" fill={`url(#${id}-panel)`} stroke="#583445" />
    <path d="M116 184 179 121H1021l63 63v246l-62 62H178l-62-62Z" fill="none" stroke="#875265" strokeOpacity=".68" strokeDasharray="3 6" />
    <path d="M104 304H1096M103 322H1097m-982 16h971" fill="none" stroke="#bf7b94" strokeOpacity=".22" strokeDasharray="1 5" />
    <path d="M477 199l52-53h142l52 53v202l-52 47H529l-52-47Z" fill="#39232f" fillOpacity=".81" stroke="#804c60" />
    <path d="M468 205l57-64h150l57 64v191l-57 62H525l-57-62Z" fill="none" stroke="#9c536a" strokeOpacity=".54" strokeDasharray="2 8" />
    <ellipse cx="600" cy="306" rx="302" ry="183" fill="none" stroke="#bc6988" strokeOpacity=".4" strokeDasharray="2 9" />
    <ellipse cx="600" cy="306" rx="252" ry="169" fill="none" stroke="#96566a" strokeOpacity=".55" strokeDasharray="33 12 2 7" />
    {shardCells.map(([x,y,w,h], i) =>
      <path key={i} d={`M${x} ${y}h${w}l${-h} ${h}h${-w}Z`} fill="#a95a78" fillOpacity=".17" stroke="#b46781" strokeOpacity=".42" />)}
    <Vault x={270} y={161} mark={0} clear={cleared.includes('P37')} />
    <Vault x={284} y={424} mark={1} clear={cleared.includes('P38')} />
    <Vault x={930} y={161} mark={2} clear={cleared.includes('P39')} />
    <Vault x={916} y={424} mark={3} clear={cleared.includes('P40')} />
    <IndexIris x={600} y={298} restored={cleared.includes('P36')} />
    <g className="zero-world__annotation">
      <text x="55" y="64" className="zero-world__scheme">NEXUS / R04 • RECONCILIATION</text>
      <text x="55" y="91">{zh ? '零号空间 / 归档井' : 'ZERO SPACE / ARCHIVE WELLS'}</text>
      <text x="1145" y="66" textAnchor="end">{zh ? '独立旁证 / 环形走廊' : 'INDEPENDENT EVIDENCE / PERIMETER'}</text>
      <text x="1145" y="91" textAnchor="end">{zh ? '主索引室 • 只读地图' : 'INDEX CHAMBER • READ-ONLY PLAN'}</text>
      <text x="70" y="568">{zh ? '环廊 01—02' : 'PERIMETER 01—02'}</text>
      <text x="600" y="568" textAnchor="middle">{zh ? '归档对齐 / ZERO' : 'INDEX RECONCILIATION / ZERO'}</text>
      <text x="1130" y="568" textAnchor="end">{zh ? '环廊 03—04' : 'PERIMETER 03—04'}</text>
    </g>
  </>
})
