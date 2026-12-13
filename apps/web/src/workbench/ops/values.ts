import type { Pair } from '../types.ts'

export const maxText = 1024 * 1024
export const maxItems = 32_768
export const maxSide = 256
const encoder = new TextEncoder()

type Code = 'PARAM_FORMAT' | 'VALUE_TYPE' | 'VALUE_RANGE' | 'SIZE_LIMIT'
export class OperationError extends Error {
  readonly code: Code
  readonly messagePair: Pair
  constructor(code: Code,messagePair: Pair) {
    super(messagePair[1])
    this.name = 'OperationError'
    this.code = code
    this.messagePair = messagePair
  }
}

export const invalidParam = (message: Pair): never => { throw new OperationError('PARAM_FORMAT', message) }
export const invalidType = (message: Pair): never => { throw new OperationError('VALUE_TYPE', message) }
export const invalidRange = (message: Pair): never => { throw new OperationError('VALUE_RANGE', message) }
export const tooLarge = (): never => {
  throw new OperationError('SIZE_LIMIT', ['数据超过此组件的容量上限。', 'Value exceeds this component’s size limit.'])
}

export function text(value: unknown): string {
  if (typeof value !== 'string') return invalidType(['需要文本。', 'A text value is required.'])
  if (value.length > maxText || encoder.encode(value).byteLength > maxText) return tooLarge()
  return value
}

export function int(value: unknown): number {
  if (typeof value !== 'number') return invalidType(['需要整数。', 'An integer is required.'])
  if (!Number.isSafeInteger(value)) return invalidRange(['整数超出安全范围。', 'Integer is outside the safe range.'])
  return value === 0 ? 0 : value
}

export function bool(value: unknown): boolean {
  return typeof value === 'boolean' ? value : invalidType(['需要布尔值。', 'A Boolean value is required.'])
}

export function byte(value: unknown): number {
  const parsed = int(value)
  return parsed >= 0 && parsed <= 255 ? parsed : invalidRange(['字节必须在 0–255 之间。', 'Bytes must be in the range 0–255.'])
}

function bit(value: unknown): number {
  if (value === 0 || value === 1) return value === 0 ? 0 : 1
  return invalidRange(['每一位只能是 0 或 1。', 'Each bit must be 0 or 1.'])
}

function list(value: unknown, read: (v: unknown) => number): number[] {
  if (!Array.isArray(value)) return invalidType(['需要一维数值列表。', 'A one-dimensional numeric array is required.'])
  if (value.length > maxItems) return tooLarge()
  // Array.from cannot silently skip sparse entries the way Array#map does.
  return Array.from({ length: value.length }, (_, index) =>
    read(Object.hasOwn(value, index) ? value[index] : undefined))
}

export const bytes = (value: unknown): number[] => list(value, byte)
export const bits = (value: unknown): number[] => list(value, bit)
export const sequence = (value: unknown): number[] => list(value, int)

export function matrix(value: unknown): number[][] {
  if (!Array.isArray(value)) return invalidType(['需要二维矩阵。', 'A two-dimensional matrix is required.'])
  if (value.length > maxSide) return tooLarge()
  if (value.length === 0) return []
  const first: unknown = value[0]
  if (!Array.isArray(first) || first.length === 0) return invalidType(['矩阵的行必须非空。', 'Matrix rows must not be empty.'])
  const width = first.length
  if (width > maxSide || value.length * width > maxItems) return tooLarge()
  const result = []
  for (let row = 0; row < value.length; row++) {
    const line: unknown = Object.hasOwn(value, row) ? value[row] : undefined
    if (!Array.isArray(line) || line.length !== width) return invalidType(['矩阵必须是规则的长方形。', 'Matrix rows must all have the same width.'])
    result.push(sequence(line))
  }
  return result
}

export function decimal(value: string): number {
  const token = value.trim()
  if (!/^[+-]?\d+$/.test(token)) return invalidParam(['请输入十进制整数。', 'Enter a decimal integer.'])
  return int(Number(token))
}

function csv(value: string, read: (v: unknown) => number): number[] {
  if (value.trim() === '') return []
  const parts = value.split(',')
  if (parts.length > maxItems) return tooLarge()
  return parts.map(part => read(decimal(part)))
}

export const parseBytes = (value: string): number[] => csv(value, byte)
export const parseSequence = (value: string): number[] => csv(value, int)
export function parseBits(value: string): number[] {
  const raw = value.trim()
  if (/^[01]*$/.test(raw)) {
    if (raw.length > maxItems) return tooLarge()
    return Array.from(raw, token => token === '1' ? 1 : 0)
  }
  return csv(value, bit)
}
export function parseMatrix(value: string): number[][] {
  let parsed: unknown
  try { parsed = JSON.parse(value) } catch {
    return invalidParam(['请输入 JSON 矩阵，例如 [[1,2],[3,4]]。', 'Enter a JSON matrix such as [[1,2],[3,4]].'])
  }
  return matrix(parsed)
}
