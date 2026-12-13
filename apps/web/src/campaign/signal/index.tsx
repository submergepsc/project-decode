import { useState } from 'react'
import type { Device, PanelProps } from '../device'
import {
  channelPulse, flipHamming, hammingChecks, hammingFrames, hammingGroups,
  inspectRelay, parseHammingDraft, parsePipeDraft, parseRelayDraft, parseRgbDraft,
  pipeCases, pipeSlots, relayEdges, rgbChannels, rgbPixels, signalRules,
  targetPipe, tracePipe,
} from './rules'
import type { PipeCard, RelayNode, SignalPair } from './rules'
import './style.css'

type Lang = PanelProps['lang']
const t = (lang: Lang, pair: SignalPair) => pair[lang === 'en' ? 1 : 0]
const label = (lang: Lang, zh: string, en: string) => t(lang, [zh, en])
const replace = (value: string, index: number, character: string) =>
  value.slice(0, index) + character + value.slice(index + 1)
const byte = (value: number) => value.toString(2).padStart(8, '0')
const colors = ['#ff8596', '#6bf2b0', '#9cbdff']
const glyphs = [
  ['A', 'G', 'I', 'M', 'N', 'P', 'U'],
  ['D', 'E', 'I', 'K', 'N', 'S', 'Z'],
  ['C', 'E', 'M', 'N', 'S', 'X', 'Z'],
] as const

function BitStrip({ bits }: { bits: string }) {
  return <span className="signal-bit-strip" aria-label={bits}>
    {Array.from(bits, (value, i) => <span key={i} data-on={value === '1'} aria-hidden="true">{value}</span>)}
  </span>
}

function RgbPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [visible, setVisible] = useState(7)
  const { id, word } = parseRgbDraft(draft) ?? { id: '--', word: '___' }
  const pixel = rgbPixels.find(candidate => candidate.id === id)
  return <section className="signal-board" aria-label={label(lang, '三色光谱扫描台', 'Three-channel spectrum scanner')}>
    <div className="signal-toolbar">
      <span className="signal-eyebrow">{label(lang, '定位位扫描', 'LOCATOR BIT SCAN')}</span>
      <div className="signal-inline">
        {rgbChannels.map((channel, i) => <button type="button" key={channel} className="signal-btn"
          style={{ color: colors[i] }} aria-pressed={(visible & 1 << i) !== 0}
          onClick={() => setVisible(visible ^ (1 << i))}>{channel}</button>)}
        <button type="button" className="signal-btn" aria-pressed={visible === 7}
          onClick={() => setVisible(7)}>{label(lang, '叠加', 'Overlay')}</button>
      </div>
    </div>
    <div className="signal-rgb-layout">
      <div className="signal-beacon-grid">
        {rgbPixels.map(candidate => <button type="button" key={candidate.id} className="signal-pixel"
          data-pixel={candidate.id} aria-pressed={id === candidate.id} disabled={disabled}
          aria-label={candidate.id + ' · ' + rgbChannels.map((ch, chIndex) =>
            (visible & 1 << chIndex) === 0 ? ch + ' —' : ch + ' ' + (channelPulse(candidate.bytes[chIndex] ?? 0) ? '1' : '0')).join(' ')}
          onClick={() => { if (id !== candidate.id) setDraft(candidate.id + '|___') }}>
          <strong>{candidate.id}</strong>
          <span className="signal-inline">
            {candidate.bytes.map((value, i) => {
              const show = (visible & 1 << i) !== 0
              const on = show && channelPulse(value)
              return <span key={i} style={{ color: colors[i] }} className="signal-channel" data-on={on}>
                {rgbChannels[i]}<b>{show ? (on ? '1' : '0') : '–'}</b>
              </span>
            })}
          </span>
        </button>)}
      </div>
      <div className="signal-rgb-reader">
        <div className="signal-toolbar">
          <span className="signal-eyebrow">{label(lang, '像素读取', 'PIXEL READOUT')} · {id}</span>
          <output className="signal-rgb-word" aria-label={label(lang, '字符寄存器', 'Glyph register')}>{word}</output>
        </div>
        {pixel ? rgbChannels.map((channel, i) => <div className="signal-byte-row" key={channel}>
          <div className="signal-inline">
            <strong style={{ color: colors[i] }}>{channel}</strong>
            <BitStrip bits={byte(pixel.bytes[i] ?? 0)} />
          </div>
          <div className="signal-glyphs">
            {glyphs[i]?.map(glyph => <button type="button" className="signal-btn signal-glyph"
              key={glyph} data-glyph={channel + glyph} disabled={disabled} aria-pressed={word[i] === glyph}
              aria-label={channel + ' · ' + glyph + ' = ' + glyph.charCodeAt(0)}
              onClick={() => setDraft(id + '|' + replace(word, i, glyph))}>
              {glyph}<small>{glyph.charCodeAt(0)}</small>
            </button>)}
          </div>
        </div>) : <p className="signal-placeholder">{label(lang, '点击任一像素，读取该坐标的三组字节。', 'Select a pixel to read its three channel bytes.')}</p>}
      </div>
    </div>
  </section>
}

function HammingPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const selections = parseHammingDraft(draft) ?? '---'
  return <section className="signal-board" aria-label={label(lang, '单比特纠错工作台', 'Single-bit repair bench')}>
    <div className="signal-toolbar">
      <span className="signal-eyebrow">{label(lang, '收到的信号帧', 'RECEIVED TELEMETRY')}</span>
      <span className="signal-code">Hamming (7,4) · 3 × 7</span>
    </div>
    <div className="signal-frames">
      {hammingFrames.map((raw, i) => {
        const mark = selections[i] ?? '-'
        const corrected = flipHamming(raw, Number(mark)) ?? raw
        const groups = hammingChecks(corrected)
        return <div className="signal-frame" key={raw} data-frame={i + 1}>
          <div className="signal-toolbar">
            <span className="signal-eyebrow">{label(lang, '帧', 'FRAME')} 0{i + 1}</span>
            <button type="button" className="signal-btn" disabled={disabled} data-hamming-bit="0"
              aria-pressed={mark === '0'} onClick={() => setDraft(replace(selections, i, mark === '0' ? '-' : '0'))}>
              {label(lang, '保持原样', 'Keep intact')}
            </button>
          </div>
          <div className="signal-hamming-bits">
            {Array.from(corrected, (value, pos) => {
              const bit = String(pos + 1)
              return <button type="button" className="signal-bit" key={bit} disabled={disabled} data-on={value === '1'}
                data-hamming-bit={bit} aria-pressed={mark === bit}
                aria-label={label(lang, '位置 ', 'Bit ') + bit + ' · ' + value}
                onClick={() => setDraft(replace(selections, i, mark === bit ? '-' : bit))}>
                <small>{bit}</small><b>{value}</b>
              </button>
            })}
          </div>
          <div className="signal-hamming-checks">
            {groups.map((even, j) => <span key={j} data-pass={even}
              title={hammingGroups[j]?.join(', ')}>P{2 ** j} · {even ? label(lang, '偶', 'EVEN') : label(lang, '奇', 'ODD')}</span>)}
          </div>
        </div>
      })}
    </div>
    <div className="signal-groups">{hammingGroups.map((group, j) =>
      <span key={j}><strong>P{2 ** j}</strong> = {group.join(' · ')}</span>)}</div>
  </section>
}

const positions: Record<RelayNode, readonly [number, number]> = {
  S: [40, 87], A: [163, 39], B: [163, 134], C: [300, 39],
  D: [300, 134], E: [437, 39], F: [437, 134], G: [560, 87],
}

function RelayPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const path = parseRelayDraft(draft) ?? (['S'] as const)
  const node = path.at(-1)
  const scan = inspectRelay(path)
  const next = relayEdges.filter(edge => edge.from === node)
  return <section className="signal-board" aria-label={label(lang, '状态机链路图', 'State-machine relay graph')}>
    <div className="signal-toolbar">
      <span className="signal-eyebrow">{label(lang, '链路拓扑', 'RELAY TOPOLOGY')} · S → G</span>
      <span className="signal-code">{label(lang, '当前帧 ', 'FRAME ')}{scan?.word || '—'}</span>
    </div>
    <svg className="signal-relay" viewBox="0 0 600 170" role="img"
      aria-label={label(lang, '箭头表示向右移动；每条边标有 0 或 1', 'Arrows advance to the right; each edge is marked 0 or 1')}>
      {relayEdges.map(({ from, to, bit }) => {
        const [x1, y1] = positions[from]
        const [x2, y2] = positions[to]
        const color = path.some((value, i) => value === from && path[i + 1] === to) ? '#6af5ee' : '#587a91'
        const fx = x1 + 19
        const tx = x2 - 21
        const ratio = y1 === y2 ? .5 : (bit ? .36 : .65)
        const cx = Math.round(x1 + (x2 - x1) * ratio)
        const cy = Math.round(y1 + (y2 - y1) * ratio)
        const edgeSlope = (y2 - y1) / (x2 - x1)
        const fy = y1 + 19 * edgeSlope
        const ty = y2 - 21 * edgeSlope
        return <g key={from + to}>
          <line x1={fx} y1={fy} x2={tx} y2={ty} stroke={color} strokeWidth="1.8" />
          <polyline points={(tx - 8) + ',' + (ty - 5) + ' ' + tx + ',' + ty + ' ' + (tx - 8) + ',' + (ty + 5)}
            fill="none" stroke={color} strokeWidth="1.5" />
          <rect x={cx - 9} y={cy - 10} rx="3" width="18" height="20" fill="#0d2134" stroke={color} />
          <text x={cx} y={cy + 4.5} textAnchor="middle" fill={color}>{bit}</text>
        </g>
      })}
      {(Object.entries(positions) as [RelayNode, readonly [number, number]][]).map(([name, [x, y]]) => {
        const active = node === name
        return <g key={name}>
          <rect x={x - 17} y={y - 17} width="34" height="34" rx="7"
            fill={active ? '#215361' : '#122e46'} stroke={active ? '#6af5ee' : '#547e9b'} />
          <text x={x} y={y + 5} textAnchor="middle" fill="#dce8f5">{name}</text>
        </g>
      })}
    </svg>
    <div className="signal-route-console">
      <div>
        <span className="signal-eyebrow">{label(lang, '已走路径', 'ROUTE TRACE')}</span>
        <output className="signal-route-trace">{path.join(' → ')}</output>
      </div>
      <div className="signal-inline">
        {next.map(edge => <button type="button" key={edge.to} className="signal-btn"
          data-edge={edge.from + edge.to} disabled={disabled} onClick={() => setDraft(path.join('') + edge.to)}>
          {edge.from} → {edge.to} <b>{edge.bit}</b>
        </button>)}
        {node === 'G' && <span className="signal-code">{label(lang, '已抵达出口', 'EXIT REACHED')}</span>}
      </div>
    </div>
    <div className="signal-transition">
      {label(lang, '初态：偶 · 读 0 保持 · 读 1 翻转 · G 仅接受偶态', 'Start: EVEN · Read 0: keep state · Read 1: flip state · G accepts EVEN only')}
    </div>
  </section>
}

// Keep the palette stable in both languages without exposing the rules' solution-first order.
const pipeLabels: Record<PipeCard, SignalPair> = {
  descending: ['数字降序', 'Sort descending'],
  unique: ['去除重复', 'Remove duplicates'],
  first2: ['取前两项', 'Take first two'],
  abs: ['转为绝对值', 'Absolute values'],
  positive: ['保留正数', 'Keep positive'],
  ascending: ['数字升序', 'Sort ascending'],
  dropFirst: ['移除首项', 'Drop first'],
  even: ['保留偶数', 'Keep even'],
}
const pipePalette = Object.keys(pipeLabels) as PipeCard[]

function PipePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [sample, selectSample] = useState(0)
  const cards = parsePipeDraft(draft) ?? []
  const input = pipeCases[sample] ?? []
  const trace = tracePipe(cards, input)
  const numberList = (values: readonly number[]) => '[' + values.join(', ') + ']'
  function swap(index: number, destination: number) {
    const result = [...cards]
    const chosen = result[index]
    const neighbor = result[destination]
    if (!chosen || !neighbor) return
    result[index] = neighbor
    result[destination] = chosen
    setDraft(result.join('|'))
  }
  return <section className="signal-board" aria-label={label(lang, '可编排的批处理工作台', 'Programmable batch processing bench')}>
    <div className="signal-toolbar">
      <span className="signal-eyebrow">{label(lang, '处理卡片', 'PROCESSING CARDS')}</span>
      <span className="signal-code">{cards.length} / {pipeSlots}</span>
    </div>
    <div className="signal-pipe-palette">
      {pipePalette.map(card => <button type="button" key={card} className="signal-btn" data-pipe-card={card}
        disabled={disabled || cards.includes(card) || cards.length >= pipeSlots}
        onClick={() => setDraft([...cards, card].join('|'))}>{t(lang, pipeLabels[card])}</button>)}
    </div>
    <div className="signal-pipe-flow" aria-label={label(lang, '流水线，按顺序执行', 'Pipeline in execution order')}>
      {Array.from({ length: pipeSlots }, (_, index) => {
        const card = cards[index]
        return <div key={index} className="signal-pipe-slot" data-slot={index + 1}>
          <span className="signal-code">0{index + 1} · {card ? t(lang, pipeLabels[card]) : '—'}</span>
          {card ? <>
            <code>{numberList(trace[index + 1] ?? [])}</code>
            <div className="signal-inline">
              <button type="button" className="signal-btn" disabled={disabled || index === 0}
                aria-label={label(lang, '向前移动 ', 'Move earlier · ') + t(lang, pipeLabels[card])}
                onClick={() => swap(index, index - 1)}>↑</button>
              <button type="button" className="signal-btn" disabled={disabled || index === cards.length - 1}
                aria-label={label(lang, '向后移动 ', 'Move later · ') + t(lang, pipeLabels[card])}
                onClick={() => swap(index, index + 1)}>↓</button>
              <button type="button" className="signal-btn" disabled={disabled}
                aria-label={label(lang, '移除 ', 'Remove · ') + t(lang, pipeLabels[card])}
                onClick={() => setDraft(cards.filter((_, i) => i !== index).join('|'))}>×</button>
            </div>
          </> : <span className="signal-idle">{label(lang, '空槽', 'EMPTY')}</span>}
        </div>
      })}
    </div>
    <div className="signal-toolbar signal-sample-tabs">
      <span className="signal-eyebrow">{label(lang, '校准批次', 'CALIBRATION BATCHES')}</span>
      <div className="signal-inline">
        {pipeCases.map((_, i) => <button type="button" className="signal-btn" key={i} aria-pressed={sample === i}
          onClick={() => selectSample(i)} aria-label={label(lang, '批次 ', 'Batch ') + (i + 1)}>0{i + 1}</button>)}
      </div>
    </div>
    <dl className="signal-pipe-results">
      <div><dt>{label(lang, '原始输入', 'INPUT')}</dt><dd>{numberList(input)}</dd></div>
      <div><dt>{label(lang, '实际输出', 'OUTPUT')}</dt><dd>{numberList(trace.at(-1) ?? [])}</dd></div>
      <div><dt>{label(lang, '目标输出', 'TARGET')}</dt><dd>{numberList(targetPipe(input))}</dd></div>
    </dl>
  </section>
}

export const devices: Device[] = [
  {
    id: 'P10', title: ['RGB 分片', 'RGB Shards'], difficulty: 'D2', ...signalRules.P10, Panel: RgbPanel,
    goal: ['找回隐藏在三个颜色通道中的信标短码。', 'Recover the beacon signature hidden across three color channels.'],
    rules: [
      ['每个像素有 R、G、B 三个 8 位字节。定位灯只显示各字节权重为 64 的那一位。', 'Each pixel has R, G, and B bytes, eight bits each. The locator lamp shows the bit worth 64 in each byte.'],
      ['选择三个定位位均为 1 的像素。读取字节时，最左边权重最大，按 R、G、B 顺序写入 ASCII 字符。', 'Find the pixel whose three locator bits are 1. Read most significant bit first and enter the corresponding ASCII glyphs in R–G–B order.'],
    ],
    hints: [
      ['找的不是最亮的像素，而是三个定位位重合的位置。', 'Look for overlap between the three locator bits, not brightness.'],
      ['「叠加」显示三个通道的定位位。颜色只是辅助，数字 1 才是判据。', 'Overlay shows all three locator bits. Use the 1s, not the colors.'],
      ['找到每条定位带都覆盖的交点；任意一位为 0 都不能用。', 'Intersect the three locator layers. Exclude any pixel with a 0.'],
      ['字节的权重从左到右是 128、64、32、16、8、4、2、1。只累加亮位。', 'The bit weights are 128, 64, 32, 16, 8, 4, 2, 1. Add only the 1 bits.'],
      ['交点是 B2。它的 R 字节为 01001110，即 78。字符卡上有十进制值。', 'The overlap is B2. Its R byte is 01001110, or 78. Each glyph card shows its decimal value.'],
      ['选择 B2，依次填入 N、E、X。', 'Select B2 and install N, E, and X in that order.'],
    ],
    archive: ['信标验定：NEX。接收阵列三路同步锁定。', 'Beacon NEX verified. The three receiver channels are now synchronized.'],
  },
  {
    id: 'P11', title: ['汉明灯塔', 'Hamming Beacon'], difficulty: 'D2', ...signalRules.P11, Panel: HammingPanel,
    goal: ['恢复三帧灯塔遥测，每帧最多翻转一个比特。', 'Repair three beacon frames by flipping at most one bit per frame.'],
    rules: [
      ['位置从左到右编号 1–7。三组分别为 P1(1,3,5,7)、P2(2,3,6,7)、P4(4,5,6,7)。合法帧每组都有偶数个 1。', 'Positions run 1–7 from left to right. The checks are P1(1,3,5,7), P2(2,3,6,7), and P4(4,5,6,7). Each group must contain an even number of 1s.'],
      ['一帧最多一处受损。点击位号会预览翻转，再点取消；没出错的帧请选择「保持原样」。', 'Each frame has at most one error. Click a bit to preview a flip, and click again to clear it. Explicitly keep any intact frame.'],
    ],
    hints: [
      ['先看未经修改的帧：哪些校验组标为「奇」？', 'Start with the unmodified frames. Which checks report ODD?'],
      ['翻转某一位只会改变包含它的组。', 'Flipping a bit changes parity only in groups containing that bit.'],
      ['要找的是只属于全部异常组、不属于任何正常组的位置。', 'Find the position belonging to all odd groups and none of the even ones.'],
      ['异常组的标签权值 1、2、4 相加，得到错误位置。和为 0 则不用修。', 'Add the weights 1, 2, and 4 of the odd checks. The sum is the error position; zero means no error.'],
      ['第一帧 P1、P2 不通过，翻第 3 位。以同样方式检查后两帧。', 'The first frame fails P1 and P2. Flip bit 3 and diagnose the other frames the same way.'],
      ['三帧依次选第 3 位、第 6 位、保持原样。', 'For frames 1–3: flip bit 3, flip bit 6, keep intact.'],
    ],
    archive: ['灯塔恢复。三帧记录与偶校验全部一致。', 'The beacon is back on air. All three frames match their parity checks.'],
  },
  {
    id: 'P13', title: ['状态机迷宫', 'State Machine Maze'], difficulty: 'D3', ...signalRules.P13, Panel: RelayPanel,
    goal: ['从 S 向 G 送一串链路信号，抵达时必须是偶态。', 'Route a signal from S to G and arrive in the EVEN state.'],
    rules: [
      ['沿箭头选择一条链路，每条边贡献自己标注的一个比特。信号从偶态开始，读 0 不变，读 1 切换奇偶态。', 'Follow directed edges. Each edge emits its marked bit. The signal starts EVEN. A 0 preserves the state; a 1 switches its parity.'],
      ['G 只接受偶态，不限制你走哪条合法路径。', 'G accepts only EVEN. Any route satisfying that condition is valid.'],
    ],
    hints: [
      ['按图走；同一个节点可以通过不同的历史路线抵达。', 'Follow the graph. The same node can be reached by different histories.'],
      ['0 不改变状态，不影响累积奇偶性。', 'A 0 never affects the accumulated parity.'],
      ['两个 1 会使状态回到原处。整条路径中的 1 必须成对出现。', 'Two 1s restore the state. Pair up all the 1s in the completed route.'],
      ['E → G 的末边是 0；从 E 出发前就要处于偶态。', 'E → G emits 0. You need EVEN before leaving E.'],
      ['从 S 经 A、C，当前信号是 10。去 E 得到另一个 1。', 'From S through A and C, the signal reads 10. Going to E collects another 1.'],
      ['沿 S → A → C → E → G，得到 1010。', 'Take S → A → C → E → G to transmit 1010.'],
    ],
    archive: ['偶态信号通过。G 登记了可达链路的稳定签名。', 'EVEN signal accepted. G recorded a stable route signature.'],
  },
  {
    id: 'P14', title: ['协议工厂', 'Protocol Factory'], difficulty: 'D3', ...signalRules.P14, Panel: PipePanel,
    goal: ['排好处理卡，每个批次都要输出最小的两个不同的正偶数，数字由小到大。', 'Arrange the cards to return the two smallest distinct positive even readings from every batch, in ascending order.'],
    rules: [
      ['从卡池选取至多五张，每张只能使用一次；按槽位顺序从第一步执行到最后一步。上下箭头移动步骤，× 移除步骤。', 'Use up to five cards, at most once each. Slots execute in order. Use the arrows to move a step, or × to remove it.'],
      ['不足两个时输出所有符合条件的值。所有校准批次都要与目标一致，处理顺序不必唯一。', 'Return every qualifying value if fewer than two exist. Match the target in all batches; more than one order is valid.'],
    ],
    hints: [
      ['切换批次，观察较小的数是否会因过早截取而丢失。', 'Switch batches. Watch for small readings lost by trimming too early.'],
      ['0 是偶数，但不是正数。负偶数也不能进入输出。', 'Zero is even, but not positive. Negative evens are also excluded.'],
      ['如果输入出现两次 6，结果仍只能保留一次 6。', 'If 6 occurs twice, it should still appear only once in the output.'],
      ['先找合格值、去重、排好顺序，再截取前两项。', 'Filter, deduplicate, and sort before trimming to two values.'],
      ['先筛正数还是先筛偶数并不重要。把截取卡移到末尾试试。', 'The positive and even filters can be swapped. Try keeping the trim card last.'],
      ['保留正数 → 保留偶数 → 去重 → 数字升序 → 取前两项。', 'Keep positive → Keep even → Remove duplicates → Sort ascending → Take first two.'],
    ],
    archive: ['全部批次校准通过。新流水线可以接管温控读数。', 'Every batch calibrated. The new pipeline can take over temperature readings.'],
  },
]
