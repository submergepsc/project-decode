export const probeOps = ['ac', 'aw', 'ax', 'ar'] as const
export const repairOps = ['br', 'bk', 'bc', 'by', 'bx'] as const
export type LedgerOp = typeof probeOps[number] | typeof repairOps[number]
export const ledgerSolution = 'ax|aw|ar|by|bx|br|bc'

type Owner = 'probe' | 'repair' | null
type Closure = 'commit' | 'rollback' | null
export interface LedgerBoard {
  readonly x: number
  readonly y: number
  readonly lockX: Owner
  readonly lockY: Owner
  readonly probeDraft: number | null
  readonly repairDraft: number | null
  readonly probeEnd: Closure
  readonly repairEnd: Closure
}
export const baseline: LedgerBoard = {
  x: 2, y: 5, lockX: null, lockY: null, probeDraft: null, repairDraft: null, probeEnd: null, repairEnd: null,
}

export function parseLedger(draft: string): LedgerOp[] | undefined {
  if (draft.length > 26) return
  const fields = draft === '' ? [] : draft.split('|')
  if (new Set(fields).size !== fields.length) return
  if (!fields.every(op => [...probeOps, ...repairOps].some(code => code === op))) return
  return fields as LedgerOp[]
}

type LedgerIssue = 'format' | 'incomplete' | 'locked' | 'write' | 'journal' | 'read' | 'closed' | 'wrongOutcome'
export type LedgerResult = { ok: true; board: LedgerBoard }
  | { ok: false; issue: LedgerIssue; board: LedgerBoard; at?: number }

export function checkLedger(draft: string): LedgerResult {
  const plan = parseLedger(draft)
  let board = baseline
  const stop = (issue: LedgerIssue, at?: number): LedgerResult => ({ ok: false, issue, board, at })
  if (!plan) return stop('format')
  for (const [index, op] of plan.entries()) {
    const { probeDraft, repairDraft, lockX, lockY, probeEnd, repairEnd, x, y } = board
    const at = index + 1
    if (op.startsWith('a') ? probeEnd : repairEnd) return stop('closed', at)
    switch (op) {
      case 'ax':
        if (lockX !== null) return stop('locked', at)
        board = { ...board, lockX: 'probe' }
        break
      case 'aw':
        if (lockX !== 'probe') return stop('locked', at)
        board = { ...board, probeDraft: 9 }
        break
      case 'ac':
      case 'ar':
        if (probeDraft === null) return stop('write', at)
        board = { ...board, x: op === 'ac' ? probeDraft : x, lockX: null, probeDraft: null,
          probeEnd: op === 'ac' ? 'commit' : 'rollback' }
        break
      case 'by':
        if (lockY !== null) return stop('locked', at)
        board = { ...board, lockY: 'repair' }
        break
      case 'bx':
        if (lockX !== null) return stop('locked', at)
        if (probeEnd !== 'rollback') return stop('journal', at)
        board = { ...board, lockX: 'repair' }
        break
      case 'br':
        if (lockX !== 'repair' || lockY !== 'repair') return stop('read', at)
        board = { ...board, repairDraft: x + y }
        break
      case 'bc':
        if (repairDraft === null) return stop('write', at)
        board = { ...board, x: repairDraft, lockX: null, lockY: null, repairDraft: null, repairEnd: 'commit' }
        break
      case 'bk':
        if (lockX !== 'repair' && lockY !== 'repair') return stop('locked', at)
        board = { ...board, lockX: null, lockY: null, repairDraft: null, repairEnd: 'rollback' }
        break
    }
  }
  if (board.probeEnd === 'commit' || board.repairEnd === 'rollback') return stop('wrongOutcome')
  if (board.probeEnd !== 'rollback' || board.repairEnd !== 'commit') return stop('incomplete')
  return { ok: true, board }
}

export const incident = { source: 'R03-LAB', port: 'V', local: '19:42:08', clockAhead: 14 } as const
export const telemetry = [6, 9, 8, 13] as const
const mean = telemetry.reduce<number>((sum, n) => sum + n, 0) / telemetry.length
export const clockModes = ['+14', '0', '-14'] as const
export const windows = [
  { version: 'G3', start: '19:41:30', end: '19:41:50' },
  { version: 'G4', start: '19:41:50', end: '19:42:10' },
  { version: 'G5', start: '19:42:10', end: '19:43:00' },
] as const

export const sampleSlots = [0, 1, 2, 3] as const
export type SampleSlot = typeof sampleSlots[number]
export const logs = [
  { id: 'RL-17', source: 'R03-LAB', port: 'V', version: 'G4', registered: '19:42:22', mean: 9, range: 8 },
  { id: 'RL-42', source: 'R03-LAB', port: 'A', version: 'G4', registered: '19:42:22', mean: 9, range: 7 },
  { id: 'RL-05', source: 'R03-LAB', port: 'V', version: 'G5', registered: '19:42:22', mean: 9, range: 7 },
  { id: 'RL-61', source: 'R03-LAB', port: 'V', version: 'G4', registered: '19:42:22', mean: 9, range: 7 },
  { id: 'RL-38', source: 'R02-YARD', port: 'V', version: 'G4', registered: '19:42:22', mean: 9, range: 7 },
  { id: 'RL-75', source: 'R03-LAB', port: 'V', version: 'G4', registered: '19:42:24', mean: 9, range: 7 },
  { id: 'RL-10', source: 'R03-LAB', port: 'V', version: 'G4', registered: '19:42:22', mean: 10, range: 7 },
] as const

export interface AuditDraft {
  readonly clock: string
  readonly samples: readonly SampleSlot[]
  readonly record: string
}
export const auditInitial = '||'
export const auditSolution = '-14|03|RL-61'
export const encodeAudit = ({ clock, samples, record }: AuditDraft) => [clock, samples.join(''), record].join('|')
export function parseAudit(draft: string): AuditDraft | undefined {
  if (draft.length > 12) return
  const [clock, slots, record, extra] = draft.split('|')
  if (extra !== undefined || clock === undefined || slots === undefined || record === undefined) return
  if (clock && !clockModes.some(mode => clock === mode)) return
  if (slots.length > 2 || /[^0-3]/.test(slots)) return
  if (record && !logs.some(log => record === log.id)) return
  const samples = [...slots].map(Number) as SampleSlot[]
  if (new Set(samples).size !== samples.length) return
  return { clock, samples, record }
}

export const signature = (samples: readonly SampleSlot[]) => {
  const [a, b] = samples
  return { mean, range: a !== undefined && b !== undefined ? Math.abs(telemetry[a] - telemetry[b]) : null }
}
export function shifted(time: string, delta: number): string {
  const [h = 0, m = 0, s = 0] = time.split(':').map(Number)
  const day = 24 * 3600
  const total = ((3600 * h + 60 * m + s + delta) % day + day) % day
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .map(n => String(n).padStart(2, '0')).join(':')
}

type AuditIssue = 'format' | 'incomplete' | 'clock' | 'range' | 'route' | 'time' | 'version' | 'statistics'
export type AuditResult = { ok: true } | { ok: false; issue: AuditIssue }
export function checkAudit(draft: string): AuditResult {
  const plan = parseAudit(draft)
  if (!plan) return { ok: false, issue: 'format' }
  const log = logs.find(row => row.id === plan.record)
  if (!log || !plan.clock || plan.samples.length !== 2) return { ok: false, issue: 'incomplete' }
  if (Number(plan.clock) + incident.clockAhead !== 0) return { ok: false, issue: 'clock' }
  const fingerprint = signature(plan.samples)
  if (fingerprint.range !== Math.max(...telemetry) - Math.min(...telemetry)) return { ok: false, issue: 'range' }
  if (log.source !== incident.source || log.port !== incident.port) return { ok: false, issue: 'route' }
  const corrected = shifted(log.registered, Number(plan.clock))
  if (corrected !== incident.local) return { ok: false, issue: 'time' }
  const version = windows.find(row => row.start <= corrected && corrected < row.end)
  if (log.version !== version?.version) return { ok: false, issue: 'version' }
  if (log.mean !== fingerprint.mean || log.range !== fingerprint.range) return { ok: false, issue: 'statistics' }
  return { ok: true }
}
