type Pair = readonly [zh: string, en: string]
type Verdict = true | Pair

export const captureWindowMs = 20
export const captureDeck = [
  { id: 'S7', time: 30, cycles: 9, mode: 'signal' },
  { id: 'J9', time: 15, cycles: 5, mode: 'self-test' },
  { id: 'K4', time: 10, cycles: 7, mode: 'signal' },
  { id: 'Q2', time: 20, cycles: 11, mode: 'signal' },
] as const
export type Capture = (typeof captureDeck)[number]
export type CaptureId = Capture['id']
export const toneKey = [
  { glyph: 'L', hz: 450 }, { glyph: 'C', hz: 650 }, { glyph: 'R', hz: 350 },
  { glyph: 'K', hz: 250 }, { glyph: 'Y', hz: 550 },
] as const
type Glyph = (typeof toneKey)[number]['glyph']
export type AudioSlot = readonly [capture: CaptureId | '--', glyph: Glyph | '_']

export function captureHz(capture: Capture): number {
  return capture.cycles * 1000 / captureWindowMs
}

export function readAudio(draft: string): readonly AudioSlot[] | null {
  if (draft.length !== 11) return null
  const slots = draft.split('|')
  if (slots.length !== 3 || slots.some(slot => slot.length !== 3)) return null
  const result: AudioSlot[] = []
  const seen = new Set<CaptureId>()
  for (const slot of slots) {
    const id = slot.slice(0,2)
    const letter = slot[2]
    if (id === '--' && letter === '_') { result.push(['--','_']); continue }
    const capture = captureDeck.find(candidate => candidate.id === id)
    const symbol = toneKey.find(entry => entry.glyph === letter)
    if (!capture || (letter !== '_' && !symbol) || seen.has(capture.id)) return null
    seen.add(capture.id)
    result.push([capture.id,symbol?.glyph ?? '_'])
  }
  return result
}

export function writeAudio(slots: readonly AudioSlot[]): string {
  return slots.map(([id,glyph]) => id + glyph).join('|')
}

const order = captureDeck.filter(capture => capture.mode === 'signal').sort((a,b) => a.time - b.time)
function checkAudio(draft: string): Verdict {
  const slots = readAudio(draft)
  if (!slots || slots.some(([id,glyph]) => id === '--' || glyph === '_')) {
    return ['三个槽位都要装入一条缓存和对应字符。','Assign a capture and a matching glyph to each of the three slots.']
  }
  if (slots.some(([id],i) => id !== order[i]?.id)) {
    return ['按时间从早到晚接入有效缓存，排除自检音。','Use the legitimate captures in timestamp order. Omit the self-test tone.']
  }
  const wrong = slots.findIndex(([,glyph],i) => {
    const capture = order[i]
    return !capture || toneKey.find(entry => entry.glyph === glyph)?.hz !== captureHz(capture)
  })
  if (wrong >= 0) return ['第 ' + (wrong + 1) + ' 槽的字符与波形不符。','The glyph at socket ' + (wrong + 1) + ' does not match the waveform.']
  return true
}

export const targetSample = [4,4] as const
export const neighborCount = 3
export const sampleClasses = ['C','V'] as const
type SampleClass = (typeof sampleClasses)[number]
export const sampleDeck = [
  { id: 'D9', x: 7, y: 6, klass: 'C' }, { id: 'K9', x: 3, y: 3, klass: 'C' },
  { id: 'R4', x: 5, y: 4, klass: 'V' }, { id: 'F2', x: 6, y: 1, klass: 'C' },
  { id: 'B3', x: 2, y: 6, klass: 'V' }, { id: 'P6', x: 6, y: 4, klass: 'C' },
  { id: 'N8', x: 4, y: 3, klass: 'V' }, { id: 'S1', x: 8, y: 4, klass: 'C' },
  { id: 'L7', x: 3, y: 5, klass: 'C' },
] as const
export type Sample = (typeof sampleDeck)[number]
export type SampleId = Sample['id']

export function distance(sample: Pick<Sample,'x' | 'y'>): number {
  return Math.abs(sample.x - targetSample[0]) + Math.abs(sample.y - targetSample[1])
}

type KnnDraft = Readonly<{ ids: readonly SampleId[]; klass: SampleClass | '-' }>
export function readKnn(draft: string): KnnDraft | null {
  if (draft.length > 10) return null
  const [raw,variant,...rest] = draft.split('|')
  if (raw === undefined || rest.length || (variant !== 'C' && variant !== 'V' && variant !== '-')) return null
  const parts = raw === '' ? [] : raw.split(',')
  if (parts.length > neighborCount || new Set(parts).size !== parts.length) return null
  const ids: SampleId[] = []
  for (const id of parts) {
    const sample = sampleDeck.find(entry => entry.id === id)
    if (!sample) return null
    ids.push(sample.id)
  }
  return { ids, klass: variant }
}

function checkKnn(draft: string): Verdict {
  const parsed = readKnn(draft)
  if (!parsed || parsed.ids.length !== neighborCount || parsed.klass === '-') {
    return ['请选择三个样本，再选择多数类别。','Select three samples, then pick the majority class.']
  }
  const chosen = sampleDeck.filter(sample => parsed.ids.includes(sample.id))
  const furthest = Math.max(...chosen.map(distance))
  if (sampleDeck.some(sample => !parsed.ids.includes(sample.id) && distance(sample) < furthest)) {
    return ['仍有未选中的样本更近。等距时可任选其一。','At least one unselected sample is closer. Any sample at the tied cutoff is valid.']
  }
  const winner = chosen.filter(sample => sample.klass === 'V').length >= 2 ? 'V' : 'C'
  return parsed.klass === winner ? true : ['所选样本正确，检查三个标签的多数票。','The neighbors are right. Recount their class labels.']
}

export const lines = [
  { id: 'A', period: 4, offset: 1 }, { id: 'B', period: 5, offset: 2 }, { id: 'C', period: 6, offset: 3 },
] as const
export type PhaseLine = (typeof lines)[number]
export const firstAllowed = 26
export const phaseEnd = 119
export const phasePageSize = 24

export function fires(line: PhaseLine, tick: number): boolean {
  return Number.isInteger(tick) && tick >= 0 && tick % line.period === line.offset
}

export function readPhase(draft: string): number | null {
  if (!/^(0|[1-9][0-9]{0,2})$/.test(draft)) return null
  const value = Number(draft)
  return String(value) === draft && value <= phaseEnd ? value : null
}

function checkPhase(draft: string): Verdict {
  const tick = readPhase(draft)
  if (tick === null) return ['请在时间轴选择一个刻度。','Select a tick on the timeline.']
  if (tick < firstAllowed) return ['所选时刻仍在隔离期。','That tick is still in quarantine.']
  if (!lines.every(line => fires(line,tick))) return ['所选时刻并非三路同时脉冲。','All three lines must pulse at the selected tick.']
  for (let earlier = firstAllowed; earlier < tick; earlier++) {
    if (lines.every(line => fires(line,earlier))) return ['三路已对齐，但隔离结束后还有更早的一次。','All lines agree, but there is an earlier alignment after quarantine.']
  }
  return true
}

export const spectraRules = {
  P27: { initial: '--_|--_|--_', solution: 'K4R|Q2Y|S7L', check: checkAudio },
  P32: { initial: '|-', solution: 'R4,N8,K9|V', check: checkKnn },
  P33: { initial: '', solution: '57', check: checkPhase },
}
