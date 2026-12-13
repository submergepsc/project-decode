import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  appendMove, checkBoard, checkPath, countOnes, createEditor, cycleCell,
  decodeParity, encodePath, fileText, inspectRegister, lightsOut,
  parseLightsContent, parseParityContent, parseProtocolContent, pressLight,
  restoreParity, runEditor, sampleLine, solveLights, solveProtocol,
} from '../src/rules.ts'

function fixture(id) {
  return JSON.parse(readFileSync(new URL('../../fixtures/' + id + '.json', import.meta.url), 'utf8'))
}

const p01 = fixture('P01')
const p02 = fixture('P02')
const p03 = fixture('P03')
const parity = parseParityContent(p01)
const protocol = parseProtocolContent(p02)
const lights = parseLightsContent(p03)
const protocolBoard = p02.matrix.join('').split('').map(Number)

test('P01 fills all erasures and reads the reference command by column', () => {
  assert.deepEqual(decodeParity(parity.clues, parity.clues), { ok: false, code: 'incomplete' })
  const full = restoreParity(parity.clues)
  assert.deepEqual(full, p01.solutionMatrix.flat())
  assert.deepEqual(decodeParity(full, parity.clues), { ok: true, value: p01.expected })
  const blank = parity.clues.indexOf(null)
  const wrong = full.map((bit, index) => index === blank ? 1 - bit : bit)
  assert.deepEqual(decodeParity(wrong, parity.clues), { ok: false, code: 'parity' })
  assert.equal(cycleCell(cycleCell(cycleCell(null))), null)
})

test('P01 only grants the record after the complete text reaches the virtual + register', () => {
  const state = createEditor(parity.file)
  const regular = runEditor(state, p01.rejected[0], parity.file)
  assert.equal(regular.ok, true)
  assert.equal(regular.value.unnamed, fileText(parity.file))
  assert.deepEqual(inspectRegister(regular.value, parity.file), { ok: false, code: 'register' })
  const partial = runEditor(state, 'V"+y', parity.file)
  assert.equal(partial.ok, true)
  assert.deepEqual(inspectRegister(partial.value, parity.file), { ok: false, code: 'partial' })

  const commands = [p01.expected, 'G V gg "+y']
  for (const command of commands) {
    const executed = runEditor(state, command, parity.file)
    assert.equal(executed.ok, true)
    assert.deepEqual(inspectRegister(executed.value, parity.file), { ok: true, value: fileText(parity.file) })
  }
  assert.deepEqual(runEditor(state, p01.rejected[1], parity.file), { ok: false, code: 'editorKeys' })
  assert.equal(state.selection, null)
  assert.equal(state.unnamed, '')
})

test('P02 matrix and route converge on the same verified record', () => {
  const checked = checkBoard(protocolBoard, protocol)
  assert.equal(checked.ok, true)
  assert.equal(checked.value.frame, p02.expected)
  assert.deepEqual(checked.value.path, p02.path)
  assert.deepEqual(checkPath(p02.path, protocol), checked)
  assert.deepEqual(solveProtocol(protocol), checked.value)
  assert.deepEqual(appendMove([protocol.start], protocol.start), { ok: false, code: 'move' })
})

function withTotals(board) {
  return {
    ...protocol,
    rows: Array.from({ length: 6 }, (_, row) => countOnes(sampleLine(board, 6, row))),
    columns: Array.from({ length: 6 }, (_, col) => countOnes(sampleLine(board, 6, col, true))),
  }
}

test('P02 independently rejects wrong counts, checksum, padding, and endpoint', () => {
  const wrongCounts = protocolBoard.map((bit, index) => index === 0 ? 1 - bit : bit)
  assert.deepEqual(checkBoard(wrongCounts, protocol), { ok: false, code: 'counts' })

  const wrongChecksum = Array.from(Number.parseInt(p02.rejected[0], 16).toString(2).padStart(32, '0') + '0000', Number)
  assert.deepEqual(checkBoard(wrongChecksum, withTotals(wrongChecksum)), { ok: false, code: 'checksum' })

  const wrongPadding = [...protocolBoard.slice(0, 35), 1]
  assert.deepEqual(checkBoard(wrongPadding, withTotals(wrongPadding)), { ok: false, code: 'padding' })
  assert.deepEqual(checkBoard(protocolBoard, { ...protocol, end: [2, 2] }), { ok: false, code: 'endpoint' })
  assert.deepEqual(checkPath(p02.path.slice(0, 5), protocol), { ok: false, code: 'steps' })
})

test('P02 accepts F within the move field and allows revisiting a cell', () => {
  const route = [[1, 1], [2, 2], [0, 0], [1, 1], [1, 2], [2, 1]]
  const encoded = encodePath(route, protocol)
  assert.equal(encoded.ok, true)
  const checked = checkPath(route, withTotals(encoded.value))
  assert.equal(checked.ok, true)
  assert.equal(checked.value.frame[2], 'F')
  assert.deepEqual(checked.value.path, route)
})

function lampIndex(id) {
  return (Number(id[1]) - 1) * 3 + id.charCodeAt(0) - 65
}

test('P03 clips the affected cells at the boundaries', () => {
  const dark = Array(9).fill(0)
  assert.deepEqual(pressLight(dark, 0), [1, 1, 0, 1, 0, 0, 0, 0, 0])
  assert.deepEqual(pressLight(dark, 1), [1, 1, 1, 0, 1, 0, 0, 0, 0])
  assert.deepEqual(pressLight(dark, 4), [0, 1, 0, 1, 1, 1, 0, 1, 0])
  assert.equal(pressLight(dark, 9), dark)
})

test('P03 accepts equivalent action order and uses a verifiable fixed fixture', () => {
  const replay = p03.replay.map(lampIndex)
  const apply = (moves) => moves.reduce(pressLight, lights)
  assert.equal(lightsOut(lights), false)
  assert.equal(lightsOut(apply(replay.slice(0, -1))), false)
  assert.equal(lightsOut(apply(replay)), true)
  assert.equal(lightsOut(apply([8, 8, ...replay.slice().reverse()])), true)
  assert.deepEqual(solveLights(lights), replay)

  const accepted = []
  for (let mask = 0; mask < 512; mask++) {
    const cells = [...lights]
    for (let press = 0; press < 9; press++) {
      if (!(mask & (1 << press))) continue
      const row = Math.floor(press / 3)
      const col = press % 3
      for (let cell = 0; cell < 9; cell++) {
        const deltaRow = Math.abs(row - Math.floor(cell / 3))
        const deltaCol = Math.abs(col - cell % 3)
        if (deltaRow + deltaCol <= 1) cells[cell] ^= 1
      }
    }
    if (cells.every((value) => !value)) accepted.push(mask)
  }
  assert.deepEqual(accepted, [replay.reduce((mask, cell) => mask | (1 << cell), 0)])
})
