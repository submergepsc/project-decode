type Pair = readonly [zh: string, en: string]

// Fixed recovered clues, supplied again on this standalone final console.
export const sources = [
  { id: 'r01', label: 'R01 / P15', fact: ['参考帧 27KH，通道 11。', 'Reference frame 27KH, channel 11.'] },
  { id: 'r02', label: 'R02 / P16–P25', fact: ['先稳压再起吊；L=3、R=5，急停记录来源 R03-LAB。', 'Stabilize before hoisting; L=3 and R=5; stop tagged R03-LAB.'] },
  { id: 'r03', label: 'R03 / P26–P35', fact: ['Relay 端口 V；记录仪快 14 秒；可信记录是 ZERO 的 RL-61 / G4。', 'Relay port V; logger ahead 14 seconds; certified ZERO record RL-61 / G4.'] },
] as const
export type SourceId = typeof sources[number]['id']

const radioRows = [
  { id: 'D', channel: 11, frame: '27HK' },
  { id: 'A', channel: 11, frame: '27KH' },
  { id: 'G', channel: 12, frame: '27KH' },
] as const
const freightRows = [
  { id: 'H', l: 4, r: 4, source: 'R03-LAB' },
  { id: 'E', l: 3, r: 5, source: 'R02-YARD' },
  { id: 'B', l: 3, r: 5, source: 'R03-LAB' },
] as const
const auditRows = [
  { id: 'I', offset: 14, log: 'RL-05', edition: 'G5', port: 'V' },
  { id: 'C', offset: 14, log: 'RL-61', edition: 'G4', port: 'V' },
  { id: 'F', offset: 12, log: 'RL-61', edition: 'G4', port: 'V' },
] as const
export const archiveOptions = [
  radioRows.map(row => ({ id: row.id, mark: 'CH ' + row.channel + ' / ' + row.frame })),
  freightRows.map(row => ({ id: row.id, mark: 'L' + row.l + ' · R' + row.r + ' / ' + row.source })),
  auditRows.map(row => ({ id: row.id, mark: row.log + ' / ' + row.edition + ' · V · +' + row.offset + 's' })),
] as const

export const stations = [
  { id: 'I', name: ['隔离旧表', 'Isolate old table'], before: [], x: 6, y: 50 },
  { id: 'S', name: ['稳压', 'Stabilize'], before: ['I'], x: 24, y: 25 },
  { id: 'H', name: ['升起桥梁', 'Raise bridge'], before: ['S'], x: 43, y: 25 },
  { id: 'T', name: ['校正时钟', 'Correct clock'], before: ['I'], x: 24, y: 75 },
  { id: 'V', name: ['核验版本', 'Verify edition'], before: ['T'], x: 43, y: 75 },
  { id: 'R', name: ['回绑索引', 'Rebind index'], before: ['H', 'V'], x: 66, y: 50 },
  { id: 'C', name: ['重连提交', 'Commit link'], before: ['R'], x: 88, y: 50 },
] as const
export type StationId = typeof stations[number]['id']
export type SealPlace = 'tens' | 'ones'

export const recoveryInitial = '...||00'
export const recoverySolution = 'ABC|ISHTVRC|33'
export const recoverySeal = 'ZERO-OK / Σ33'
export const recoveryArchive = [
  '恢复凭证 ZERO-OK / Σ33。NULL EVENT：ZERO 同步器误用快 14 秒的登记钟，把 G4 时段当成 G5，广播了错版索引。各站保护性停机，设备未被摧毁；已回绑索引并恢复通信。',
  'Recovery seal ZERO-OK / Σ33. NULL EVENT: ZERO’s synchronizer used a logger 14 seconds ahead, mistook the G4 slot for G5 and broadcast the wrong index. The sites stopped to protect themselves; their hardware survived. The verified index and communications are restored.',
] as const

export interface RecoveryDraft {
  readonly evidence: string
  readonly order: string
  readonly seal: string
}
export function parseRecovery(raw: string): RecoveryDraft | undefined {
  if (raw.length > 14) return
  const [evidence, order, seal, extra] = raw.split('|')
  if (extra !== undefined || evidence?.length !== sources.length || order === undefined
    || seal?.length !== 2 || !/^\d{2}$/.test(seal)) return
  if (![...evidence].every((id, i) => id === '.' || archiveOptions[i]?.some(option => option.id === id))) return
  if (order.length > stations.length || new Set(order).size !== order.length
    || ![...order].every(id => stations.some(station => station.id === id))) return
  return { evidence, order, seal }
}
export function recoveryDraft(raw: string): RecoveryDraft {
  return parseRecovery(raw) ?? { evidence: '...', order: '', seal: '00' }
}
export function serializeRecovery(value: RecoveryDraft): string {
  return value.evidence + '|' + value.order + '|' + value.seal
}

export function selectArchive(raw: string, section: SourceId, id: string): string {
  const state = recoveryDraft(raw)
  const index = sources.findIndex(source => source.id === section)
  if (index < 0 || !archiveOptions[index]?.some(option => option.id === id)) return serializeRecovery(state)
  return serializeRecovery({ ...state, evidence: state.evidence.slice(0, index) + id + state.evidence.slice(index + 1) })
}
export function enqueueStation(raw: string, id: StationId): string {
  const state = recoveryDraft(raw)
  if (!stations.some(station => station.id === id) || state.order.includes(id)) return serializeRecovery(state)
  return serializeRecovery({ ...state, order: state.order + id })
}
export function removeStation(raw: string, all = false): string {
  const state = recoveryDraft(raw)
  return serializeRecovery({ ...state, order: all ? '' : state.order.slice(0, -1) })
}
export function turnSeal(raw: string, place: SealPlace, direction: 1 | -1): string {
  const state = recoveryDraft(raw)
  if ((place !== 'tens' && place !== 'ones') || (direction !== 1 && direction !== -1)) return serializeRecovery(state)
  const i = place === 'tens' ? 0 : 1
  const digit = (Number(state.seal[i]) + direction + 10) % 10
  return serializeRecovery({ ...state, seal: i === 0 ? digit + state.seal.slice(1) : state.seal[0] + String(digit) })
}

export function computeChecksum(evidence: string): number | null {
  const radio = radioRows.find(row => row.id === evidence[0])
  const freight = freightRows.find(row => row.id === evidence[1])
  const audit = auditRows.find(row => row.id === evidence[2])
  return radio && freight && audit ? radio.channel + freight.l + freight.r + audit.offset : null
}
function formatClock(seconds: number): string {
  const hms = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return hms.map(n => String(n).padStart(2, '0')).join(':')
}
const editionAt = (seconds: number) => {
  const boundary = 19 * 3600 + 42 * 60 + 10
  return seconds < boundary ? 'G4' : 'G5'
}
export function recoveryTrace() {
  const registered = 19 * 3600 + 42 * 60 + 22
  const corrected = registered - 14
  return { registered: formatClock(registered), corrected: formatClock(corrected),
    rawEdition: editionAt(registered), correctEdition: editionAt(corrected) } as const
}

export function firstConflict(order: string): { device: StationId; missing: readonly StationId[] } | null {
  const seen = new Set<StationId>()
  for (const id of order) {
    const node = stations.find(station => station.id === id)
    if (!node) continue
    const deps: readonly StationId[] = node.before
    const missing = deps.filter(dep => !seen.has(dep))
    if (missing.length) return { device: node.id, missing }
    seen.add(node.id)
  }
  return null
}
export function checkRecovery(raw: string): true | Pair {
  const state = parseRecovery(raw)
  if (!state) return ['无法读取恢复稿件。检查档案槽、队列与校验盘。', 'Invalid recovery draft. Check archive slots, queue, and checksum dials.']
  const { evidence, order, seal } = state
  if (evidence.includes('.')) return ['先在三个区域各选一份档案。', 'Select one archive record from each of the three sectors.']
  const radio = radioRows.find(row => row.id === evidence[0])
  if (radio?.channel !== 11 || radio.frame !== '27KH') {
    return ['R01 通道或参考帧与原档案不符。', 'The R01 channel or frame does not match the original archive.']
  }
  const freight = freightRows.find(row => row.id === evidence[1])
  if (freight?.l !== 3 || freight.r !== 5 || freight.source !== 'R03-LAB') {
    return ['R02 必须逐项核对两侧负荷和来报来源，不能只看容量总数。', 'Match both R02 buses and the source; total load alone cannot identify the record.']
  }
  const audit = auditRows.find(row => row.id === evidence[2])
  if (audit?.offset !== 14 || audit.log !== 'RL-61' || audit.edition !== recoveryTrace().correctEdition || audit.port !== 'V') {
    return ['R03 核对 RL-61、校正后的版本、Relay 端口与钟差。', 'Match RL-61, the corrected edition, Relay port, and the logger offset.']
  }
  const conflict = firstConflict(order)
  if (conflict) {
    const ids = conflict.missing.join(' / ')
    return [conflict.device + ' 排得太早；需先安排 ' + ids + '。', conflict.device + ' is too early; queue ' + ids + ' first.']
  }
  if (order.length !== stations.length) return ['还没安排完全部七项恢复步骤。', 'Queue all seven recovery steps first.']
  if (Number(seal) !== computeChecksum(evidence)) {
    return ['待提交校验和不相符。相加时取通道号、双总线总容量与钟差秒数。', 'Checksum mismatch. Add the channel number, both bus capacities, and the offset in seconds.']
  }
  return true
}
