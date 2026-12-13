// P16 and P20 are closed, fictional machines. Every persistent move is represented by the draft.
type Pair = readonly [zh: string, en: string]

export const dispatchNodes = [
  { id: 'S', name: ['传感阵列', 'Sensor array'], before: [] },
  { id: 'P', name: ['电力母线', 'Power bus'], before: [] },
  { id: 'V', name: ['稳压机组', 'Voltage regulator'], before: ['S', 'P'] },
  { id: 'B', name: ['制动线圈', 'Brake coil'], before: ['P'] },
  { id: 'H', name: ['吊机控制', 'Hoist controller'], before: ['V', 'B'] },
  { id: 'G', name: ['检修隔闸', 'Service gate'], before: ['S'] },
  { id: 'C', name: ['中央调度', 'Central dispatch'], before: ['H', 'G'] },
] as const
export type DispatchId = typeof dispatchNodes[number]['id']
export const dispatchInitial = ''
export const dispatchSolution = 'SPVBHGC'
export const dispatchArchive = ['货运档案协议：先稳压再起吊。', 'Freight archive protocol: Stabilize before hoisting.'] as const

export function isDispatchId(raw: string): raw is DispatchId {
  return dispatchNodes.some(node => node.id === raw)
}
export function isDispatchDraft(raw: string): boolean {
  return raw.length <= dispatchNodes.length && [...raw].every(isDispatchId) && new Set(raw).size === raw.length
}
export function dispatchDraft(raw: string): string {
  return isDispatchDraft(raw) ? raw : dispatchInitial
}
export function queueDispatch(raw: string, id: DispatchId): string {
  const draft = dispatchDraft(raw)
  return !isDispatchId(id) || draft.includes(id) ? draft : draft + id
}
export function dispatchConflict(raw: string): { id: DispatchId; missing: readonly DispatchId[] } | null {
  if (!isDispatchDraft(raw)) return null
  const seen = new Set<DispatchId>()
  for (const id of raw) {
    const node = dispatchNodes.find(candidate => candidate.id === id)!
    const prerequisites: readonly DispatchId[] = node.before
    const missing = prerequisites.filter(dep => !seen.has(dep))
    if (missing.length) return { id: node.id, missing }
    seen.add(node.id)
  }
  return null
}
export function checkDispatch(raw: string): true | Pair {
  if (!isDispatchDraft(raw)) {
    return ['每个设备最多排一次；队列只能包含面板上的设备。', 'Use only listed devices, once each.']
  }
  const conflict = dispatchConflict(raw)
  if (conflict) {
    const ids = conflict.missing.join(' / ')
    return [conflict.id + ' 排早了：它需要先启动 ' + ids + '。',
      conflict.id + ' is scheduled too early. Start ' + ids + ' first.']
  }
  return raw.length === dispatchNodes.length || [
    '还有 ' + (dispatchNodes.length - raw.length) + ' 台设备没有排入队列。',
    (dispatchNodes.length - raw.length) + ' devices still need a slot.',
  ]
}

export const segments = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const
export type Segment = typeof segments[number]
export const wireIds = [1, 2, 3, 4, 5, 6, 7] as const
export type WireId = typeof wireIds[number]
export const displayInitial = '.......'
export const displaySolution = 'dbfagce'
export const displayArchive = ['校准档案寄存器：L=3, R=5。', 'Calibration archive, registers: L=3, R=5.'] as const

export const sevenDigit = [
  'abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg',
] as const
export const calibration = [
  { digit: 1, high: [2, 6] },
  { digit: 2, high: [1, 2, 4, 5, 7] },
  { digit: 3, high: [1, 2, 4, 5, 6] },
  { digit: 4, high: [2, 3, 5, 6] },
  { digit: 7, high: [2, 4, 6] },
] as const
export const registers = [
  { id: 'L', high: [1, 2, 4, 5, 6] },
  { id: 'R', high: [1, 3, 4, 5, 6] },
] as const

export function isSegment(raw: string): raw is Segment {
  return segments.some(segment => segment === raw)
}
export function isWireId(raw: number): raw is WireId {
  return wireIds.some(wire => wire === raw)
}
export function isDisplayDraft(raw: string): boolean {
  if (raw.length !== wireIds.length || !/^[a-g.]{7}$/.test(raw)) return false
  const connected = raw.replaceAll('.', '')
  return new Set(connected).size === connected.length
}
export function displayDraft(raw: string): string {
  return isDisplayDraft(raw) ? raw : displayInitial
}
export function connectWire(raw: string, wire: WireId, segment: Segment | '.'): string {
  const draft = displayDraft(raw)
  if (!isWireId(wire) || (segment !== '.' && !isSegment(segment))) return draft
  return [...draft].map((existing, index) => index === wire - 1 ? segment
    : existing === segment ? '.' : existing).join('')
}
export function currentLights(raw: string, high: readonly WireId[]): string {
  const draft = displayDraft(raw)
  const active = new Set(high.map(wire => draft[wire - 1]))
  return segments.filter(segment => active.has(segment)).join('')
}
export function identifyDigit(lights: string): number | null {
  const index = sevenDigit.findIndex(value => value === lights)
  return index < 0 ? null : index
}
export function checkDisplay(raw: string): true | Pair {
  if (!isDisplayDraft(raw)) {
    return ['线序无效：每根线只能占一个段位，段位不能重复。', 'Patch one segment per wire; a segment cannot be shared.']
  }
  if (raw.includes('.')) {
    return ['请接好七根线后再提交。', 'Connect all seven wires before submitting.']
  }
  for (const row of calibration) {
    const got = currentLights(raw, row.high)
    const want = sevenDigit[row.digit]
    if (got !== want) {
      const format = (lit: string) => [...lit].join(' · ') || '—'
      return ['校准 ' + row.digit + ' 未通过：实亮 ' + format(got) + '，应亮 ' + format(want) + '。',
        'Calibration ' + row.digit + ' failed: lit ' + format(got) + '; expected ' + format(want) + '.']
    }
  }
  return true
}
