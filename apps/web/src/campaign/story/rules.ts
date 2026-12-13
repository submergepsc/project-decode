export const storyIds = ['P04', 'P08', 'P12', 'P15'] as const
export type StoryId = typeof storyIds[number]
export type Bit = 0 | 1
export type Gate = readonly [Bit, Bit, Bit]
export type Issue = 'incomplete' | 'gate' | 'packet' | 'sequence' | 'device' | 'window' | 'index'
  | 'entry' | 'bank' | 'direction' | 'restore'
export type Check<T> = Readonly<{ ok: true; value: T } | { ok: false; issue: Issue }>
const bad = (issue: Issue): Check<never> => ({ ok: false, issue })
const ok = <T>(value: T): Check<T> => ({ ok: true, value })

// Store what both legal switch settings have in common, not the setting that happened to win.
export const entryRecord = { channel: 'R01-ENTRY', keys: 'ggVG"+y' } as const
export function checkGate([a, b, c]: Gate): Check<string> {
  return (a ^ b) === 1 && c === 1 ? ok('11') : bad('gate')
}
export const gateSolution: Gate = [1, 0, 1]

export const packets = [
  { id: 'K-42', sequence: 6, payload: '2K' },
  { id: 'K-76', sequence: 0, payload: 'RL' },
  { id: 'K-19', sequence: 8, payload: '/04' },
  { id: 'K-35', sequence: 2, payload: 'Y' },
  { id: 'K-63', sequence: 3, payload: ':7H' },
] as const
export const packetLength = 11
export function reconstruct(ids: readonly string[]): Check<{ frame: string; payload: string }> {
  if (ids.length < packets.length) return bad('incomplete')
  if (ids.length > packets.length || new Set(ids).size !== ids.length) return bad('packet')
  let frame = ''
  for (const id of ids) {
    const packet = packets.find(row => row.id === id)
    if (!packet) return bad('packet')
    if (packet.sequence !== frame.length) return bad('sequence')
    frame += packet.payload
  }
  const payload = /^RLY:([A-Z0-9]{4})\/04$/.exec(frame)?.[1]
  return frame.length === packetLength && payload ? ok({ frame, payload }) : bad('packet')
}
export const packetSolution = () => [...packets].sort((a, b) => a.sequence - b.sequence).map(({ id }) => id)

export const devices = [
  { id: 'RX-04', port: 'P07' },
  { id: 'RX-07', port: 'P09' },
  { id: 'RX-12', port: 'P12' },
] as const
export const maintenance = [
  { id: 'M-18', port: 'P09', start: '06:20', end: '06:50', index: 'A-03' },
  { id: 'M-26', port: 'P07', start: '06:00', end: '06:40', index: 'A-11' },
  { id: 'M-35', port: 'P07', start: '06:40', end: '07:10', index: 'A-19' },
  { id: 'M-47', port: 'P07', start: '07:10', end: '08:00', index: 'A-23' },
  { id: 'M-59', port: 'P12', start: '06:30', end: '07:15', index: 'A-29' },
] as const
export const archiveRows = [
  { id: 'A-03', slots: [2, 1, 4, 3] },
  { id: 'A-11', slots: [1, 3, 4, 2] },
  { id: 'A-19', slots: [3, 1, 4, 2] },
  { id: 'A-23', slots: [3, 4, 1, 2] },
  { id: 'A-29', slots: [4, 2, 3, 1] },
] as const
export const archiveTarget = { device: 'RX-04', time: '06:40' } as const
export const archiveSolution = ['RX-04', 'M-35', 'A-19'] as const
export type ArchiveSelection = readonly [device: string, maintenance: string, index: string]

export function checkArchive([deviceId, maintenanceId, indexId]: ArchiveSelection):
  Check<{ index: string; slots: readonly number[] }> {
  if (!deviceId || !maintenanceId || !indexId) return bad('incomplete')
  const device = devices.find(row => row.id === deviceId)
  const log = maintenance.find(row => row.id === maintenanceId)
  const index = archiveRows.find(row => row.id === indexId)
  if (!device || device.id !== archiveTarget.device || !log || log.port !== device.port) return bad('device')
  if (archiveTarget.time < log.start || archiveTarget.time >= log.end) return bad('window')
  if (!index || index.id !== log.index) return bad('index')
  return ok({ index: index.id, slots: index.slots })
}

export const gateRecord = { bank: '11' } as const
export const relayRecord = { payload: '7H2K' } as const
export const indexRecord = { id: 'A-19', slots: [3, 1, 4, 2] } as const
export const channels = ['R01-BACKUP', 'R01-ENTRY', 'R02-ENTRY'] as const
export const banks = ['00', '01', '10', '11'] as const
export const directions = ['forward', 'reverse'] as const
export interface RestoreSelection {
  readonly channel: string
  readonly bank: string
  readonly direction: string
  readonly picks: readonly number[]
}
export const recoverySolution: RestoreSelection = {
  channel: entryRecord.channel, bank: gateRecord.bank, direction: 'forward', picks: indexRecord.slots,
}
export function checkRecovery(selection: RestoreSelection): Check<string> {
  const { channel, bank, direction, picks } = selection
  if (!channel || !bank || !direction || picks.length < relayRecord.payload.length) return bad('incomplete')
  if (channel !== entryRecord.channel) return bad('entry')
  if (bank !== gateRecord.bank) return bad('bank')
  // The archived virtual command moves to the first line (gg) before it marks
  // a range (V) and extends to the last line (G). Follow the same direction.
  if (direction !== 'forward') return bad('direction')
  if (picks.length !== indexRecord.slots.length || picks.some((slot, i) => slot !== indexRecord.slots[i])) {
    return bad('restore')
  }
  return ok(picks.map(slot => relayRecord.payload[slot - 1]).join(''))
}

export function decodeGate(draft: string): Gate | undefined {
  if (!/^[01]{3}$/.test(draft)) return
  return [draft[0] === '1' ? 1 : 0, draft[1] === '1' ? 1 : 0, draft[2] === '1' ? 1 : 0]
}

export function decodePackets(draft: string): string[] | undefined {
  if (draft.length > 24) return
  const ids = draft ? draft.split('|') : []
  return ids.length <= packets.length && new Set(ids).size === ids.length
    && ids.every(id => packets.some(packet => packet.id === id)) ? ids : undefined
}

export function decodeArchive(draft: string): ArchiveSelection | undefined {
  if (draft.length > 16) return
  const [a, b, c, extra] = draft.split('|')
  if (extra !== undefined || a === undefined || b === undefined || c === undefined) return
  if (a && !devices.some(row => row.id === a)) return
  if (b && !maintenance.some(row => row.id === b)) return
  if (c && !archiveRows.some(row => row.id === c)) return
  return [a, b, c]
}

export function decodeRestore(draft: string): RestoreSelection | undefined {
  if (draft.length > 28) return
  const [channel, bank, direction, slots, extra] = draft.split('|')
  if (extra !== undefined || channel === undefined || bank === undefined || direction === undefined
    || slots === undefined || !/^[1-4]{0,4}$/.test(slots)) return
  if (channel && !channels.some(id => id === channel)) return
  if (bank && !banks.some(id => id === bank)) return
  if (direction && !directions.some(id => id === direction)) return
  const picks = Array.from(slots, Number)
  if (picks.length !== new Set(picks).size) return
  return { channel, bank, direction, picks }
}

export const encodeRestore = ({ channel, bank, direction, picks }: RestoreSelection): string =>
  [channel, bank, direction, picks.join('')].join('|')

export const initialDrafts = { P04: '000', P08: '', P12: '||', P15: '|||' } as const
export const solutionDrafts = {
  P04: gateSolution.join(''),
  P08: packetSolution().join('|'),
  P12: archiveSolution.join('|'),
  P15: encodeRestore(recoverySolution),
} as const

export function checkStoryDraft(id: StoryId, draft: string): Check<unknown> {
  if (id === 'P04') {
    const gate = decodeGate(draft)
    return gate ? checkGate(gate) : bad('gate')
  }
  if (id === 'P08') {
    const order = decodePackets(draft)
    return order ? reconstruct(order) : bad('packet')
  }
  if (id === 'P12') {
    const archive = decodeArchive(draft)
    return archive ? checkArchive(archive) : bad('index')
  }
  const recovery = decodeRestore(draft)
  return recovery ? checkRecovery(recovery) : bad('restore')
}
