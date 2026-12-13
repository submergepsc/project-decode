type Pair = readonly [zh: string, en: string]

// Closed tabletop exercise. Addresses are labels in TEST-NET; no network I/O occurs here.
export const routeCards = [
  { port: 'T', start: 32, prefix: 27 },
  { port: 'S', start: 36, prefix: 30 },
  { port: 'K', start: 0, prefix: 27 },
  { port: 'N', start: 8, prefix: 29 },
  { port: 'V', start: 24, prefix: 29 },
] as const
export const packets = [
  { id: 'A', label: ['观测缓存', 'Observation cache'], last: 13 },
  { id: 'B', label: ['Relay 转发', 'Relay handoff'], last: 27 },
  { id: 'C', label: ['校准脉冲', 'Calibration pulse'], last: 37 },
] as const
export type PacketId = typeof packets[number]['id']
export type PortId = typeof routeCards[number]['port']
export const routeInitial = '...'
export const routeSolution = 'NVS'
export const routeArchive = ['Relay 路由档案：选中端口 V。', 'Relay routing archive: selected port V.'] as const

export function inExampleSubnet(host: number, start: number, prefix: number): boolean {
  if (![host, start, prefix].every(Number.isInteger)
    || host < 0 || host > 255 || start < 0 || start > 255 || prefix < 24 || prefix > 32) return false
  const block = 2 ** (32 - prefix)
  return start % block === 0 && host >= start && host < start + block
}

export function winningPort(host: number): PortId | null {
  let best: typeof routeCards[number] | undefined
  for (const card of routeCards) {
    if ((!best || card.prefix > best.prefix) && inExampleSubnet(host, card.start, card.prefix)) best = card
  }
  return best?.port ?? null
}
const isPort = (value: string): value is PortId => routeCards.some(card => card.port === value)
export function isRouteDraft(raw: string): boolean {
  return raw.length === packets.length && [...raw].every(p => p === '.' || isPort(p))
}
export function routeDraft(raw: string): string {
  return isRouteDraft(raw) ? raw : routeInitial
}
export function placePort(raw: string, packet: PacketId, port: PortId | '.'): string {
  const draft = routeDraft(raw)
  const index = packets.findIndex(row => row.id === packet)
  return index < 0 || (port !== '.' && !isPort(port)) ? draft : draft.slice(0, index) + port + draft.slice(index + 1)
}
export function checkRoute(raw: string): true | Pair {
  if (!isRouteDraft(raw)) return ['路由稿件格式不正确。', 'The routing draft is malformed.']
  if (raw.includes('.')) return ['给三个数据包都选一个出口。', 'Assign an output port to all three packets.']
  for (const [i, packet] of packets.entries()) {
    const assigned = routeCards.find(card => card.port === raw[i])!
    if (!inExampleSubnet(packet.last, assigned.start, assigned.prefix)) {
      return [packet.id + ' 不在端口 ' + assigned.port + ' 的网段内。', packet.id + ' is outside port ' + assigned.port + '’s subnet.']
    }
    if (assigned.port !== winningPort(packet.last)) {
      return [packet.id + ' 匹配了端口 ' + assigned.port + '，但还有更具体的前缀。',
        packet.id + ' matches port ' + assigned.port + ', but a more specific prefix also matches.']
    }
  }
  return true
}

export const stages = [
  { id: 'lex', label: ['词法', 'Tokens'] },
  { id: 'ast', label: ['语法树', 'Syntax tree'] },
  { id: 'types', label: ['类型', 'Types'] },
  { id: 'ir', label: ['中间指令', 'IR'] },
  { id: 'out', label: ['输出', 'Output'] },
] as const
export type StageId = typeof stages[number]['id']

// Deliberately shuffled. This is data for one fixed exhibit, not a runtime language.
export const chainCards = [
  { id: 'B', phase: 'ast', label: ['加法先合成', 'Addition grouped first'], lines: ['*(+(2, 3), 4)'] },
  { id: 'I', phase: 'ir', label: ['乘积暂存', 'Product to a temporary'], lines: ['t0 ← MUL 3, 4', 'out ← ADD 2, t0'] },
  { id: 'W', phase: 'out', label: ['整数', 'Integer'], lines: ['INT · 20'] },
  { id: 'E', phase: 'lex', label: ['数字被集中', 'Numbers grouped'], lines: ['NUM(2) NUM(3) NUM(4) + *'] },
  { id: 'X', phase: 'types', label: ['加号转文本', 'Plus joins text'], lines: ['INT × INT → INT', 'TEXT + TEXT → TEXT'] },
  { id: 'A', phase: 'ast', label: ['乘法先合成', 'Multiplication grouped first'], lines: ['+(2, *(3, 4))'] },
  { id: 'O', phase: 'out', label: ['整数', 'Integer'], lines: ['INT · 14'] },
  { id: 'U', phase: 'ir', label: ['加和暂存', 'Sum to a temporary'], lines: ['t0 ← ADD 2, 3', 'out ← MUL t0, 4'] },
  { id: 'L', phase: 'lex', label: ['按源码顺序', 'Keep source order'], lines: ['NUM(2) + NUM(3) * NUM(4)'] },
  { id: 'J', phase: 'ir', label: ['交换一个操作的左右数值', 'Swap operand order'], lines: ['r1 ← MUL 4, 3', 'out ← ADD r1, 2'] },
  { id: 'T', phase: 'types', label: ['保留整数运算', 'Keep integer arithmetic'], lines: ['INT × INT → INT', 'INT + INT → INT'] },
] as const
export type CardId = typeof chainCards[number]['id']
export const chainInitial = '.....'
export const chainSolution = 'LATIO'
export const chainArchive = ['编译链核验档案：输出为整数 14。', 'Compiler-chain archive: verified integer output 14.'] as const

const isCard = (id: string): id is CardId => chainCards.some(card => card.id === id)
export function isChainDraft(raw: string): boolean {
  if (raw.length !== stages.length || ![...raw].every(id => id === '.' || isCard(id))) return false
  const used = raw.replaceAll('.', '')
  return new Set(used).size === used.length
}
export function chainDraft(raw: string): string {
  return isChainDraft(raw) ? raw : chainInitial
}
export function fitCard(raw: string, stage: StageId, card: CardId | '.'): string {
  const draft = chainDraft(raw)
  const index = stages.findIndex(step => step.id === stage)
  if (index < 0 || (card !== '.' && !isCard(card))) return draft
  return [...draft].map((current, i) => i === index ? card : current === card ? '.' : current).join('')
}

const wrongCard: Readonly<Record<StageId, Pair>> = {
  lex: ['词法阶段必须保留源表达式里的 token 顺序。', 'The token stage must preserve source order.'],
  ast: ['语法树的乘法节点应是加法的右子树。', 'The multiply node belongs on the right branch of the add node.'],
  types: ['两个运算的输入、输出都为整数，不做文本拼接。', 'Both operations take and return integers; no text concatenation.'],
  ir: ['中间指令应先写下乘积，再用乘积计算总和。', 'Store the product first, then add it to the remaining integer.'],
  out: ['输出应为编译链计算出的整数，不是加法先算的结果。', 'The integer output must match the chain, not addition-first grouping.'],
}
const allowed: Readonly<Record<StageId, readonly CardId[]>> = {
  lex: ['L'], ast: ['A'], types: ['T'], ir: ['I', 'J'], out: ['O'],
}
export function checkChain(raw: string): true | Pair {
  if (!isChainDraft(raw)) return ['编译稿件格式不正确，卡片不能重复。', 'The chain draft is malformed or repeats a card.']
  if (raw.includes('.')) return ['五个阶段都需要卡片。', 'Place a card in each of the five stages.']
  for (const [i, stage] of stages.entries()) {
    const card = chainCards.find(candidate => candidate.id === raw[i])!
    if (card.phase !== stage.id) {
      return [stage.label[0] + ' 槽内放的是另一阶段的卡片。', 'The ' + stage.label[1] + ' slot holds a card from another stage.']
    }
    if (!allowed[stage.id].includes(card.id)) return wrongCard[stage.id]
  }
  return true
}
