export const branches = ['A', 'B', 'C', 'D'] as const
export type Branch = typeof branches[number]
export type Tab = Branch | 'F'
export const hex = [...'0123456789ABCDEF'] as readonly string[]

export const parityRecords = [
  { id: 'A7', u: 6, v: 5, nibble: '2' },
  { id: 'A2', u: 5, v: 7, nibble: '8' },
  { id: 'A9', u: 5, v: 6, nibble: '5' },
  { id: 'A4', u: 1, v: 2, nibble: 'E' },
] as const
export const powerRecords = [
  { id: 'B1', order: 'SHC', left: 2, right: 6, nibble: '7' },
  { id: 'B8', order: 'SCH', left: 3, right: 5, nibble: '9' },
  { id: 'B4', order: 'HSC', left: 3, right: 5, nibble: 'A' },
  { id: 'B6', order: 'CSH', left: 4, right: 4, nibble: '0' },
] as const
export const benchTime = '05:46'
export const clockLead = 14
export const clockWindow = { start: '05:42', end: '05:50' } as const
export const clockRecords = [
  { id: 'C6', source: 'ZERO', logged: '06:02', version: 'K7', nibble: '4' },
  { id: 'C2', source: 'ZERO', logged: '06:00', version: 'K7', nibble: '3' },
  { id: 'C7', source: 'RELAY', logged: '06:00', version: 'K7', nibble: '6' },
  { id: 'C3', source: 'ZERO', logged: '06:00', version: 'K8', nibble: 'D' },
] as const
export const edges = [
  { id: 'SJ', cost: 2, pulse: 0 }, { id: 'JT', cost: 2, pulse: 1 },
  { id: 'SK', cost: 3, pulse: 1 }, { id: 'KT', cost: 2, pulse: 0 },
  { id: 'SM', cost: 1, pulse: 1 }, { id: 'MT', cost: 3, pulse: 1 }, { id: 'JK', cost: 1, pulse: 0 },
] as const
export const routeRecords = [
  { id: 'D2', path: 'SMT', nibble: '1' },
  { id: 'D6', path: 'SKT', nibble: 'A' },
  { id: 'D4', path: 'SJKT', nibble: 'B' },
  { id: 'D7', path: 'SJT', nibble: 'C' },
] as const
const records = { A: parityRecords, B: powerRecords, C: clockRecords, D: routeRecords }

export type BranchResult = { ok: true; nibble: string }
  | { ok: false; issue: 'empty' | 'xor' | 'sum' | 'order' | 'power' | 'source' | 'clock' | 'version' | 'edge' | 'cost' | 'pulse' }
const pass = (nibble: string): BranchResult => ({ ok: true, nibble })
const fail = (issue: Extract<BranchResult, { ok: false }>['issue']): BranchResult => ({ ok: false, issue })
const seconds = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export function checkBranch(branch: Branch, pick: string | undefined): BranchResult {
  if (branch === 'A') {
    const row = parityRecords.find(entry => entry.id === pick)
    if (!row) return fail('empty')
    if ((row.u ^ row.v) !== 3) return fail('xor')
    if (row.u + row.v !== 11) return fail('sum')
    if (row.u >= row.v) return fail('order')
    return pass(row.nibble)
  }
  if (branch === 'B') {
    const row = powerRecords.find(entry => entry.id === pick)
    if (!row) return fail('empty')
    if (row.order.indexOf('S') > row.order.indexOf('H')) return fail('order')
    if (row.left > 3 || row.right > 5) return fail('power')
    return pass(row.nibble)
  }
  if (branch === 'C') {
    const row = clockRecords.find(entry => entry.id === pick)
    if (!row) return fail('empty')
    if (row.source !== 'ZERO') return fail('source')
    const corrected = seconds(row.logged) - clockLead
    if (corrected !== seconds(benchTime)) return fail('clock')
    if (row.version !== 'K7' || corrected < seconds(clockWindow.start) || corrected >= seconds(clockWindow.end)) return fail('version')
    return pass(row.nibble)
  }
  const row = routeRecords.find(entry => entry.id === pick)
  if (!row) return fail('empty')
  let cost = 0
  let pulse = 0
  for (let i = 1; i < row.path.length; i++) {
    const edge = edges.find(link => link.id === row.path.slice(i - 1, i + 1))
    if (!edge) return fail('edge')
    cost += edge.cost
    pulse ^= edge.pulse
  }
  if (cost > 4) return fail('cost')
  if (pulse !== 1) return fail('pulse')
  return pass(row.nibble)
}

export interface EvidenceDraft {
  readonly tab: Tab
  readonly picks: Partial<Record<Branch, string>>
  readonly checked: number
  readonly order: readonly Branch[]
  readonly signature: string
}
export const bit = (branch: Branch) => 1 << branches.indexOf(branch)
export const pristine: EvidenceDraft = { tab: 'A', picks: {}, checked: 0, order: [], signature: '' }
export function encodeEvidence({ tab, picks, checked, order, signature }: EvidenceDraft): string {
  return [tab, ...branches.map(branch => picks[branch] ?? ''), checked.toString(16), order.join(''), signature].join('|')
}
export function parseEvidence(draft: string): EvidenceDraft | undefined {
  if (draft.length > 22) return
  const [tab, a, b, c, d, checked, order, signature, extra] = draft.split('|')
  if (extra !== undefined || !(tab === 'F' || branches.some(branch => branch === tab))) return
  if (checked === undefined || checked.length !== 1 || /[^0-9a-f]/.test(checked)) return
  if (order === undefined || order.length > 4 || /[^ABCD]/.test(order) || new Set(order).size !== order.length) return
  if (signature === undefined || signature && !hex.includes(signature)) return
  const picks: EvidenceDraft['picks'] = {}
  const values = [a, b, c, d]
  for (let i = 0; i < branches.length; i++) {
    const branch = branches[i]!
    const value = values[i]
    if (value === undefined || value && !records[branch].some(row => row.id === value)) return
    if (value) picks[branch] = value
  }
  return { tab: tab as Tab, picks, checked: Number.parseInt(checked, 16), order: [...order] as Branch[], signature }
}

export const evidenceInitial = encodeEvidence(pristine)
export const evidenceSolution = encodeEvidence({
  tab: 'F', picks: { A: 'A9', B: 'B8', C: 'C2', D: 'D7' }, checked: 15,
  order: ['C', 'A', 'B', 'D'], signature: '3',
})
export const prerequisites = { A: ['C'], B: [], C: [], D: ['A', 'B'] } as const
const weights = [1, 3, 5, 7] as const
export function weightedSignature(nibbles: string): string {
  return (Array.from(nibbles).reduce((sum, nibble, i) => sum + Number.parseInt(nibble, 16) * (weights[i] ?? 0), 0) % 16)
    .toString(16).toUpperCase()
}

export type EvidenceResult = { ok: true; frame: string }
  | { ok: false; issue: 'format' | 'seals' | 'incomplete' | 'dependencies' | 'signature' }
export function checkEvidence(draft: string): EvidenceResult {
  const state = parseEvidence(draft)
  if (!state) return { ok: false, issue: 'format' }
  const verified: Partial<Record<Branch, string>> = {}
  for (const branch of branches) {
    const result = checkBranch(branch, state.picks[branch])
    if (!result.ok || !(state.checked & bit(branch))) return { ok: false, issue: 'seals' }
    verified[branch] = result.nibble
  }
  if (state.order.length !== 4 || !state.signature) return { ok: false, issue: 'incomplete' }
  const done = new Set<Branch>()
  for (const branch of state.order) {
    if (prerequisites[branch].some(required => !done.has(required))) return { ok: false, issue: 'dependencies' }
    done.add(branch)
  }
  const digits = state.order.map(branch => verified[branch]).join('')
  const expected = weightedSignature(digits)
  return state.signature === expected ? { ok: true, frame: digits + ':' + expected } : { ok: false, issue: 'signature' }
}
