// Fixed R01 devices. UI merely presents these inputs and submits player actions.
export const rgbChannels = ['R', 'G', 'B'] as const
export type RgbChannel = (typeof rgbChannels)[number]
export type RgbPixel = Readonly<{
  id: string
  bytes: readonly [red: number, green: number, blue: number]
}>

export const rgbPixels: readonly RgbPixel[] = [
  { id: 'A1', bytes: [50, 73, 77] }, { id: 'B1', bytes: [71, 58, 33] }, { id: 'C1', bytes: [65, 68, 52] },
  { id: 'A2', bytes: [85, 55, 83] }, { id: 'B2', bytes: [78, 69, 88] }, { id: 'C2', bytes: [51, 42, 67] },
  { id: 'A3', bytes: [57, 90, 35] }, { id: 'B3', bytes: [80, 48, 37] }, { id: 'C3', bytes: [53, 75, 60] },
]

export const locatorBit = 64
export function channelPulse(byte: number): boolean { return (byte & locatorBit) !== 0 }
export function rgbWord(pixel: RgbPixel): string { return String.fromCharCode(...pixel.bytes) }
export const rgbWitness = { id: 'B2', word: 'NEX' } as const

export function checkRgb(id: string, word: string): 'ok' | 'pixel' | 'order' {
  const pixel = rgbPixels.find(row => row.id === id)
  if (!pixel || !pixel.bytes.every(channelPulse)) return 'pixel'
  return word === rgbWord(pixel) ? 'ok' : 'order'
}

export const hammingFrames = ['0100011', '1100100', '1000011'] as const
export const hammingGroups = [[1, 3, 5, 7], [2, 3, 6, 7], [4, 5, 6, 7]] as const
export const hammingWitness = [3, 6, 0] as const

function isHammingFrame(frame: string): boolean {
  return frame.length === 7 && /^[01]{7}$/.test(frame)
}

export function flipHamming(frame: string, index: number): string | null {
  if (!isHammingFrame(frame) || !Number.isInteger(index) || index < 0 || index > 7) return null
  if (index === 0) return frame
  return frame.slice(0, index - 1) + (frame[index - 1] === '0' ? '1' : '0') + frame.slice(index)
}

export function hammingChecks(frame: string): readonly boolean[] {
  if (!isHammingFrame(frame)) return [false, false, false]
  return hammingGroups.map(positions =>
    positions.reduce<number>((bit, i) => bit ^ Number(frame[i - 1]), 0) === 0)
}

export function checkHamming(selections: readonly number[]): boolean {
  return selections.length === hammingFrames.length && hammingFrames.every((frame, i) => {
    const mark = selections[i]
    const corrected = mark === undefined ? null : flipHamming(frame, mark)
    return corrected !== null && hammingChecks(corrected).every(Boolean)
  })
}

export type RelayNode = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'
export type RelayBit = 0 | 1
export type RelayEdge = Readonly<{ from: RelayNode; to: RelayNode; bit: RelayBit }>
export const relayEdges: readonly RelayEdge[] = [
  { from: 'S', to: 'A', bit: 1 }, { from: 'S', to: 'B', bit: 0 },
  { from: 'A', to: 'C', bit: 0 }, { from: 'A', to: 'D', bit: 1 },
  { from: 'B', to: 'C', bit: 1 }, { from: 'B', to: 'D', bit: 0 },
  { from: 'C', to: 'E', bit: 1 }, { from: 'C', to: 'F', bit: 0 },
  { from: 'D', to: 'E', bit: 1 }, { from: 'D', to: 'F', bit: 0 },
  { from: 'E', to: 'G', bit: 0 }, { from: 'F', to: 'G', bit: 1 },
]

export const relayWitness = ['S', 'A', 'C', 'E', 'G'] as const

export function inspectRelay(path: readonly RelayNode[]): { word: string; parity: 'even' | 'odd' } | null {
  if (path[0] !== 'S') return null
  let word = ''
  let parity = false
  for (let i = 1; i < path.length; i++) {
    const edge = relayEdges.find(candidate => candidate.from === path[i - 1] && candidate.to === path[i])
    if (!edge) return null
    word += edge.bit
    if (edge.bit === 1) parity = !parity
  }
  return { word, parity: parity ? 'odd' : 'even' }
}

export function checkRelay(path: readonly RelayNode[]): 'ok' | 'edge' | 'incomplete' | 'odd' {
  const scan = inspectRelay(path)
  if (!scan) return 'edge'
  if (path.at(-1) !== 'G') return 'incomplete'
  return scan.parity === 'even' ? 'ok' : 'odd'
}

export const pipeCards = ['positive', 'even', 'unique', 'ascending', 'first2', 'descending', 'abs', 'dropFirst'] as const
export type PipeCard = (typeof pipeCards)[number]
export const pipeSlots = 5
export const pipeWitness: readonly PipeCard[] = ['positive', 'even', 'unique', 'ascending', 'first2']
export const pipeCases: readonly (readonly number[])[] = [
  [8, 2, 4, 1, 4, -6, 0], [12, 6, -2, 9, 4, 4, 2], [7, 3, -6, 0, 8], [5, -2, -8, 0], [4, 4, 8, 2, 0],
  // Only 06 repeats the qualifying minimum. Dropping the first item removes 10 (or 0 if sorted), not a 6.
  [10, 6, 6, 0],
]

const operations: Record<PipeCard, (input: readonly number[]) => readonly number[]> = {
  positive: input => input.filter(n => n > 0),
  even: input => input.filter(n => n % 2 === 0),
  unique: input => [...new Set(input)],
  ascending: input => [...input].sort((a, b) => a - b),
  first2: input => input.slice(0, 2),
  descending: input => [...input].sort((a, b) => b - a),
  abs: input => input.map(Math.abs),
  dropFirst: input => input.slice(1),
}

export function tracePipe(cards: readonly PipeCard[], input: readonly number[]): readonly (readonly number[])[] {
  const steps: (readonly number[])[] = [input]
  let data = input
  for (const card of cards) {
    data = operations[card](data)
    steps.push(data)
  }
  return steps
}

// The independent specification picks the minima by comparisons, not board steps.
export function targetPipe(input: readonly number[]): readonly number[] {
  let least = Infinity
  let other = Infinity
  for (const n of input) {
    if (n <= 0 || n % 2 !== 0) continue
    if (n < least) { other = least; least = n }
    else if (n > least && n < other) other = n
  }
  return [least, other].filter(Number.isFinite)
}

export function checkPipe(cards: readonly PipeCard[]): { ok: true } | { ok: false; badCase: number } {
  if (cards.length > pipeSlots || new Set(cards).size !== cards.length || cards.some(card => !pipeCards.includes(card))) {
    return { ok: false, badCase: -1 }
  }
  const badCase = pipeCases.findIndex(input => {
    const actual = tracePipe(cards, input).at(-1) ?? []
    const expected = targetPipe(input)
    return actual.length !== expected.length || actual.some((n, i) => n !== expected[i])
  })
  return badCase < 0 ? { ok: true } : { ok: false, badCase }
}

export type SignalPair = readonly [zh: string, en: string]
type Verdict = true | SignalPair

export function parseRgbDraft(draft: string): { id: string; word: string } | null {
  if (draft.length !== 6 || !/^([A-C][1-3]|--)[|][A-Z_]{3}$/.test(draft)) return null
  return { id: draft.slice(0, 2), word: draft.slice(3) }
}

export function parseHammingDraft(draft: string): string | null {
  return draft.length === 3 && /^[0-7-]{3}$/.test(draft) ? draft : null
}

export function parseRelayDraft(draft: string): readonly RelayNode[] | null {
  if (!/^S[ABCDEFG]{0,4}$/.test(draft)) return null
  const path = Array.from(draft) as RelayNode[]
  return inspectRelay(path) === null ? null : path
}

export function parsePipeDraft(draft: string): readonly PipeCard[] | null {
  if (draft === '') return []
  if (draft.length > 64) return null
  const cards = draft.split('|')
  const isCard = (value: string): value is PipeCard => pipeCards.some(card => card === value)
  return cards.length <= pipeSlots && new Set(cards).size === cards.length && cards.every(isCard) ? cards : null
}

function rgbVerdict(draft: string): Verdict {
  const parsed = parseRgbDraft(draft)
  if (!parsed || parsed.id === '--') return ['先选择一个像素信标。', 'Select a pixel beacon first.']
  const result = checkRgb(parsed.id, parsed.word)
  if (result === 'pixel') return ['此像素没有三个同时点亮的定位位。', 'This pixel does not light all three locator bits.']
  if (result === 'order') return ['位置正确，核对 R、G、B 的字节和字符。', 'Position found. Check the three bytes and their R–G–B order.']
  return true
}

function hammingVerdict(draft: string): Verdict {
  const marks = parseHammingDraft(draft)
  if (!marks || marks.includes('-')) return ['请为每帧选一位，或明确保持原样。', 'For each frame, mark one bit or explicitly keep it unchanged.']
  return checkHamming(Array.from(marks, Number)) ? true
    : ['修复后仍有校验组含奇数个 1。', 'At least one repaired parity group still has an odd number of 1s.']
}

function relayVerdict(draft: string): Verdict {
  const path = parseRelayDraft(draft)
  if (!path) return ['路径含有断开的链路。', 'The route contains a broken link.']
  const status = checkRelay(path)
  if (status === 'ok') return true
  if (status === 'incomplete') return ['尚未抵达 G 出口。', 'The route has not reached exit G.']
  return ['G 已收到信号，但 1 的数量为奇数。尝试另一条路径。', 'G received the signal, but found an odd number of 1s. Try another route.']
}

function pipeVerdict(draft: string): Verdict {
  const cards = parsePipeDraft(draft)
  if (!cards) return ['处理卡冲突或槽位超出限制。', 'Cards conflict or exceed the slot limit.']
  const result = checkPipe(cards)
  if (result.ok) return true
  const sample = String(result.badCase + 1).padStart(2, '0')
  return ['校准批次 ' + sample + ' 未通过。查看下方实际输出与目标。', 'Calibration batch ' + sample + ' failed. Compare actual and target output below.']
}

export const signalRules = {
  P10: { initial: '--|___', solution: rgbWitness.id + '|' + rgbWitness.word, check: rgbVerdict },
  P11: { initial: '---', solution: hammingWitness.join(''), check: hammingVerdict },
  P13: { initial: 'S', solution: relayWitness.join(''), check: relayVerdict },
  P14: { initial: '', solution: pipeWitness.join('|'), check: pipeVerdict },
}
