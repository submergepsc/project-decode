import type { PuzzleMeta, ValidationResult } from '@decode/core'
import type { PuzzleModule } from './contracts.js'
import { error, isRecord } from './data.js'
import { createPuzzleRegistry } from './registry.js'

type ByteState = { hex: string }
type DialParams = { start: number; target: number }
type DialState = { position: number; target: number }
type DialAction = { direction: -1 | 1 }

const example = (id: string, type: string, zh: string, en: string): PuzzleMeta => ({
  id, type, title: { zh, en }, difficulty: 'D0', profile: [1, 1, 1, 1, 0, 1, 1, 0],
  required: false, knowledgeIds: [], ruleArchiveIds: [], solutionPolicy: 'unique',
})

const invalidParams = () => error('INVALID_PARAMS', 'invalidParams')
const invalidAction = () => error('INVALID_ACTION', 'invalidAction')
const invalidState = () => error('INVALID_STATE', 'invalidState')
const verdict = (ok: boolean, code: string, key: string): ValidationResult =>
  ({ ok, code, feedbackKey: 'sdkDemo.' + key })

const textModule: PuzzleModule<ByteState, never, ByteState> = {
  meta: example('sdk-demo-hex', 'text', '十六进制读数', 'Read a hexadecimal byte'),
  parseParams(raw) {
    if (!isRecord(raw) || typeof raw.hex !== 'string' || !/^[0-9A-F]{2}$/.test(raw.hex)) throw invalidParams()
    return { hex: raw.hex }
  },
  initialize: params => ({ hex: params.hex }),
  parseState(raw) {
    if (!isRecord(raw) || typeof raw.hex !== 'string' || !/^[0-9A-F]{2}$/.test(raw.hex)) throw invalidState()
    return { hex: raw.hex }
  },
  parseAction() { throw invalidAction() },
  reduce() { throw invalidAction() },
  validate(initial, _, answer) {
    if (answer.kind !== 'text' || !/^\d{1,3}$/.test(answer.value.trim())) {
      return verdict(false, 'FORMAT', 'decimalOnly')
    }
    // Compare meaning, not one serialized answer (e.g. 42 and 042 are equivalent).
    return Number(answer.value.trim()) === Number.parseInt(initial.hex, 16)
      ? verdict(true, 'OK', 'solved')
      : verdict(false, 'WRONG_VALUE', 'wrongValue')
  },
}

const isPosition = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4

const dialModule: PuzzleModule<DialState, DialAction, DialParams> = {
  meta: example('sdk-demo-dial', 'state', '拨盘定位', 'Set a dial position'),
  parseParams(raw) {
    if (!isRecord(raw) || !isPosition(raw.start) || !isPosition(raw.target) || raw.start === raw.target) {
      throw invalidParams()
    }
    return { start: raw.start, target: raw.target }
  },
  initialize: params => ({ position: params.start, target: params.target }),
  parseState(raw) {
    if (!isRecord(raw) || !isPosition(raw.position) || !isPosition(raw.target)) throw invalidState()
    return { position: raw.position, target: raw.target }
  },
  parseAction(raw) {
    if (!isRecord(raw) || (raw.direction !== -1 && raw.direction !== 1)) throw invalidAction()
    return { direction: raw.direction }
  },
  reduce(state, action) {
    const position = state.position + action.direction
    if (!isPosition(position)) throw error('OUT_OF_RANGE', 'dialRange', { min: 0, max: 4 })
    return { state: { position, target: state.target }, cost: { steps: 1 } }
  },
  validate(initial, state, answer) {
    const proposed = answer.kind === 'state' ? answer.value : undefined
    if (!isRecord(proposed) || !isPosition(proposed.position) || proposed.position !== state.position) {
      return verdict(false, 'STATE_MISMATCH', 'stateMismatch')
    }
    return state.position === initial.target ? verdict(true, 'OK', 'solved') : verdict(false, 'INCOMPLETE', 'tryDial')
  },
}

export function createSdkDemoRegistry() {
  const registry = createPuzzleRegistry()
  registry.register(textModule)
  registry.register(dialModule)
  return registry
}

export const sdkDemo = Object.freeze({
  text: Object.freeze({ id: textModule.meta.id, seed: 37, params: Object.freeze({ hex: '2A' }) }),
  dial: Object.freeze({ id: dialModule.meta.id, seed: 43, params: Object.freeze({ start: 1, target: 3 }) }),
})
