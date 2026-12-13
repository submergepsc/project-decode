import type { Pair } from '../../campaign/device'

type Check = true | Pair
export type Read<T> = { ok: true; value: T } | { ok: false; issue: Pair }
const badLog: Read<never> = { ok: false, issue: ['操作记录无效。', 'The action record is invalid.'] }
const good = <T,>(value: T): Read<T> => ({ ok: true, value })
const bad = (zh: string, en: string): Read<never> => ({ ok: false, issue: [zh, en] })

export const lexTape = 'let x12:=x+007;let2:=0'
export const lexInitial = ''
export const lexSolution = '2:LET;6:ID;8:ASSIGN;9:ID;10:PLUS;13:INT;14:SEMI;18:ID;20:ASSIGN;21:INT'
export const lexKinds = ['ID', 'PLUS', 'INT', 'SEMI', 'LET', 'COLON', 'ASSIGN'] as const
export type LexKind = typeof lexKinds[number]
export type Token = { from: number; end: number; kind: LexKind; text: string }
// Array order breaks ties only; source is inspected as inert text with fixed patterns.
const scanner: readonly [kind: LexKind, pattern: RegExp][] = [
  ['LET', /^let/], ['ASSIGN', /^:=/], ['COLON', /^:/], ['PLUS', /^\+/],
  ['SEMI', /^;/], ['ID', /^[a-z][a-z0-9]*/], ['INT', /^[0-9]+/],
]

export function scanFixedLanguage(source: string): Token[] | null {
  if (source.length > 4096) return null
  const tokens: Token[] = []
  let from = 0
  while (from < source.length) {
    if (source[from] === ' ') { from++; continue }
    let best: Token | null = null
    for (const [kind, pattern] of scanner) {
      const match = pattern.exec(source.slice(from))
      const text = match?.[0]
      if (text && (!best || text.length > best.text.length)) best = { from, end: from + text.length - 1, kind, text }
    }
    if (!best) return null
    tokens.push(best)
    from = best.end + 1
  }
  return tokens
}

export const lexNext = (after: number): number => lexTape[after] === ' ' ? after + 1 : after
export const lexRange = (from: number, end: number): boolean =>
  Number.isInteger(end) && from >= 0 && from <= end && end < lexTape.length && !lexTape.slice(from, end + 1).includes(' ')

export function readLex(draft: string): Read<{ tokens: Token[]; next: number }> {
  if (draft.length > 320) return badLog
  let next = 0
  const tokens: Token[] = []
  for (const op of draft ? draft.split(';') : []) {
    const item = /^(0|[1-9][0-9]?):([A-Z]+)$/.exec(op)
    if (!item) return badLog
    const end = Number(item[1])
    const kind = lexKinds.find(tag => tag === item[2])
    if (!kind || !lexRange(next, end)) return badLog
    tokens.push({ from: next, end, kind, text: lexTape.slice(next, end + 1) })
    next = lexNext(end + 1)
  }
  return good({ tokens, next })
}

export function checkLex(draft: string): Check {
  const read = readLex(draft)
  if (!read.ok) return read.issue
  if (read.value.next !== lexTape.length) return ['还留有未扫描的字符。', 'The strip still has unscanned characters.']
  const expected = scanFixedLanguage(lexTape) ?? []
  const limit = Math.max(expected.length, read.value.tokens.length)
  for (let index = 0; index < limit; index++) {
    const token = read.value.tokens[index]
    const match = expected[index]
    if (!token || !match || token.from !== match.from || token.end !== match.end) {
      return ['切分不符合最长匹配。检查标识符末尾或连续运算符。', 'A boundary breaks longest match. Check identifier tails and adjacent operators.']
    }
    if (token.kind !== match.kind) return ['至少有一个标签不符。若同样长，先判断保留字。', 'A token label does not match. On a tie, check the keyword first.']
  }
  return limit > 0 || ['词法带未装载。', 'The lexical strip is not loaded.']
}

export type Paren = '(' | ')'
export const mazeStart = 'S'
export const mazeInitial = ''
export const mazeSolution = 'ACGJME'
export const mazeFloors = [['S'], ['B','A'], ['D','C'], ['G','H'], ['K','J'], ['M','N'], ['E']] as const
export type Room = typeof mazeFloors[number][number]
type Door = readonly [to: Room, mark: Paren]
export const doors: Readonly<Record<Room, readonly Door[]>> = {
  S: [['B', ')'], ['A', '(']],
  A: [['D', ')'], ['C', '(']],
  B: [['D', '('], ['C', '(']],
  C: [['H', '('], ['G', ')']],
  D: [['H', '('], ['G', ')']],
  G: [['K', '('], ['J', ')']],
  H: [['J', ')'], ['K', ')']],
  J: [['N', ')'], ['M', '(']],
  K: [['N', '('], ['M', ')']],
  M: [['E', ')']],
  N: [['E', '(']],
  E: [],
}

export function inspectGrammar(word: string): { depth: number; peak: number; validPrefix: boolean } {
  let depth = 0, peak = 0
  let validPrefix = true
  for (const mark of word) {
    if (mark === '(') depth++
    else if (mark === ')') depth--
    else validPrefix = false
    if (depth < 0) validPrefix = false
    peak = Math.max(peak, depth)
  }
  return { depth, peak, validPrefix }
}

export function readMaze(draft: string): Read<{ path: Room[]; text: string }> {
  if (!/^[A-Z]{0,6}$/.test(draft)) return badLog
  let room: Room = mazeStart
  const path: Room[] = [room]
  let text = ''
  for (const letter of draft) {
    const edge: Door | undefined = doors[room].find(candidate => candidate[0] === letter)
    if (!edge) return badLog
    room = edge[0]
    path.push(room)
    text += edge[1]
  }
  return good({ path, text })
}

export function checkMaze(draft: string): Check {
  const read = readMaze(draft)
  if (!read.ok) return read.issue
  const { path, text } = read.value
  if (path.at(-1) !== 'E') return ['尚未到达出口 E。', 'You have not reached exit E.']
  const grammar = inspectGrammar(text)
  if (!grammar.validPrefix) return ['途中出现了没有开门对应的右括号。', 'A closing bracket appeared before its matching opener.']
  if (grammar.depth !== 0) return ['出门时仍有未闭合的左括号。', 'An opening bracket is still unmatched at the exit.']
  return grammar.peak >= 2 || ['通道需要至少一次双层嵌套，单层反复开合不够。', 'The tunnel requires a nesting depth of at least two.']
}

export const archiveInitial = ''
export const archiveTape = '10001000111110100000101001'
export const archiveSolution = '4:B3;8:D1;12:A4;17:E2;21:C1;25:D3'
export const prefixTable = [
  ['A', '11'], ['B', '001'], ['C', '10'], ['D', '01'], ['E', '000'],
] as const
export type Glyph = typeof prefixTable[number][0]
export type Run = { from: number; end: number; glyph: Glyph; count: number }
const archiveCapacity = 14

export function readArchive(draft: string): Read<{ runs: Run[]; next: number; size: number }> {
  if (draft.length > 240) return badLog
  const runs: Run[] = []
  let next = 0, size = 0
  for (const op of draft ? draft.split(';') : []) {
    const match = /^(0|[1-9][0-9]?):([A-E])([1-4])$/.exec(op)
    if (!match) return badLog
    const end = Number(match[1])
    const glyph = prefixTable.find(item => item[0] === match[2])?.[0]
    const count = Number(match[3])
    if (!glyph || end >= archiveTape.length || end - next < 3 || end - next > 4) return badLog
    size += count
    if (size > archiveCapacity) return bad('申报的重复次数超出了 14 格档案容量。', 'The claimed repetitions exceed the archive’s 14 slots.')
    runs.push({ from: next, end, glyph, count })
    next = end + 1
  }
  return good({ runs, next, size })
}

export function decodeArchive(bits: string): Run[] | null {
  if (bits.length > 240 || /[^01]/.test(bits)) return null
  const runs: Run[] = []
  let from = 0
  while (from < bits.length) {
    if (from + 4 > bits.length) return null
    const count = Number.parseInt(bits.slice(from, from + 2), 2) + 1
    const glyph = prefixTable.find(item => bits.startsWith(item[1], from + 2))
    if (!glyph) return null
    const end = from + 1 + glyph[1].length
    runs.push({ from, end, glyph: glyph[0], count })
    from = end + 1
  }
  return runs
}

export function checkArchive(draft: string): Check {
  const read = readArchive(draft)
  if (!read.ok) return read.issue
  if (read.value.next !== archiveTape.length || read.value.size !== archiveCapacity) return ['位带未读完，或展开总量不是 14 格。', 'Read the full bit strip and expand into exactly 14 slots.']
  const expected = decodeArchive(archiveTape) ?? []
  if (read.value.runs.length !== expected.length) return ['段数不符，检查变长编码的切分。', 'The run count is wrong. Check the variable-width code boundaries.']
  for (const [index, run] of read.value.runs.entries()) {
    const target = expected[index]
    if (!target || run.end !== target.end || run.glyph !== target.glyph) {
      return ['图标或结束位与前缀表不符。', 'A glyph or run boundary disagrees with the prefix table.']
    }
    if (run.count !== target.count) return ['至少一段的次数不符。头两位是“次数减一”。', 'A repeat count is wrong. The header stores count minus one.']
  }
  return expected.length > 0 || ['档案位带未装载。', 'The archive strip is not loaded.']
}
