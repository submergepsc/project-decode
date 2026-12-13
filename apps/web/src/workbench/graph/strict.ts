// A bounded JSON reader for imported graphs. Duplicate keys are rejected before
// JSON.parse can silently use the last value; this includes escaped spellings.
const utf8 = new TextEncoder()
export const graphTextLimit = 4 * 1024 * 1024
const maxDepth = 32

export class GraphJsonError extends Error {
  readonly code: 'FORMAT' | 'SIZE'
  constructor(code: 'FORMAT' | 'SIZE') {
    super(code)
    this.code = code
  }
}

export function byteLength(text: string): number {
  return utf8.encode(text).byteLength
}

export function parseGraphJson(text: string): unknown {
  if (typeof text !== 'string') throw new GraphJsonError('FORMAT')
  if (text.length > graphTextLimit || byteLength(text) > graphTextLimit) throw new GraphJsonError('SIZE')

  let at = 0
  const fail = (): never => { throw new GraphJsonError('FORMAT') }
  const whitespace = () => {
    while (text[at] === ' ' || text[at] === '\t' || text[at] === '\n' || text[at] === '\r') at++
  }
  function stringToken(): string {
    const start = at++
    while (at < text.length) {
      if (text[at] === '\\') at += 2
      else if (text[at++] === '"') return text.slice(start, at)
    }
    return fail()
  }
  function walk(depth: number): void {
    if (depth > maxDepth) throw new GraphJsonError('SIZE')
    whitespace()
    const token = text[at]
    if (token === '"') { stringToken(); return }
    if (token === '{') {
      at++
      whitespace()
      if (text[at] === '}') { at++; return }
      const seen = new Set<string>()
      for (;;) {
        whitespace()
        if (text[at] !== '"') fail()
        const name: unknown = JSON.parse(stringToken())
        if (typeof name !== 'string') return fail()
        if (seen.has(name)) fail()
        seen.add(name)
        whitespace()
        if (text[at++] !== ':') fail()
        walk(depth + 1)
        whitespace()
        const separator = text[at++]
        if (separator === '}') return
        if (separator !== ',') fail()
      }
    }
    if (token === '[') {
      at++
      whitespace()
      if (text[at] === ']') { at++; return }
      for (;;) {
        walk(depth + 1)
        whitespace()
        const separator = text[at++]
        if (separator === ']') return
        if (separator !== ',') fail()
      }
    }
    const start = at
    while (at < text.length && !/[\t\n\r ,}\]]/.test(text[at]!)) at++
    if (start === at) fail()
    // The native parser checks literal/number syntax after the structural pass.
  }
  try {
    walk(0)
    whitespace()
    if (at !== text.length) fail()
    return JSON.parse(text) as unknown
  } catch (error) {
    if (error instanceof GraphJsonError) throw error
    return fail()
  }
}
