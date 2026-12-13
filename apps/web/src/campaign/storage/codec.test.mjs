import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeSave, encodeSave } from './index.ts'

test('schema 1 export round-trips arbitrary JSON without losing localized strings', () => {
  const payload = { room: '控制台', logs: ['Données', '🏁', 'ggVG"+y'], progress: [0, true, null] }
  const raw = encodeSave(payload)
  const envelope = JSON.parse(raw)
  assert.equal(envelope.format, 'project-decode/r01')
  assert.equal(envelope.schema, 1)
  assert.match(envelope.checksum, /^[0-9a-f]{8}$/)
  assert.deepEqual(decodeSave(raw), payload)
  assert.deepEqual(decodeSave(JSON.stringify(envelope, null, 2)), payload)
})

test('digest agrees with the standard CRC32 check vector for exported JSON', () => {
  assert.equal(JSON.parse(encodeSave(123456789)).checksum, 'cbf43926')
})

test('import rejects syntax damage, changed payload and unknown versions', () => {
  const exportText = encodeSave({ status: 'open' })
  assert.throws(() => decodeSave(exportText.slice(0, -1)), { message: 'SAVE_CORRUPT' })
  assert.throws(() => decodeSave(exportText.replace('"open"', '"done"')), { message: 'SAVE_CORRUPT' })
  assert.throws(() => decodeSave(exportText.replace('"schema":1', '"schema":2')), { message: 'SAVE_SCHEMA' })
  assert.throws(() => decodeSave('{"schema":1}'), { message: 'SAVE_SCHEMA' })
})

test('export preserves JSON semantics by rejecting unsupported scalars and cycles', () => {
  for (const payload of [undefined, NaN, Infinity, 10n, () => 1, { value: undefined }, Array(1)]) {
    assert.throws(() => encodeSave(payload), { message: 'SAVE_NOT_JSON' })
  }
  const circular = {}
  circular.self = circular
  assert.throws(() => encodeSave(circular))
})

test('size guard measures bytes rather than JavaScript characters', () => {
  assert.throws(() => encodeSave('多'.repeat(400000)), { message: 'SAVE_TOO_LARGE' })
  assert.throws(() => decodeSave('多'.repeat(400000)), { message: 'SAVE_TOO_LARGE' })
})
