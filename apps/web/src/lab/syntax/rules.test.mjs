import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  archiveSolution, archiveTape, checkArchive, checkLex, checkMaze, decodeArchive, doors,
  inspectGrammar, lexSolution, lexTape, mazeSolution, prefixTable, readArchive, readLex,
  readMaze, scanFixedLanguage,
} from './rules.ts'

test('P28 treats tokens as fixed inert text, with longest match and keyword ties', () => {
  const tokens = scanFixedLanguage(lexTape)
  assert.deepEqual(tokens.map(item => [item.text, item.kind]), [
    ['let','LET'], ['x12','ID'], [':=','ASSIGN'], ['x','ID'], ['+','PLUS'], ['007','INT'],
    [';','SEMI'], ['let2','ID'], [':=','ASSIGN'], ['0','INT'],
  ])
  assert.deepEqual(scanFixedLanguage('let0 : let').map(item => item.kind), ['ID','COLON','LET'])
  assert.equal(scanFixedLanguage('1 ? 2'), null)
  assert.equal(checkLex(lexSolution), true)
})

test('P28 does not accept shorter matching pieces, wrong ties or omitted regions', () => {
  const tooShort = lexSolution.replace('6:ID', '4:ID;6:INT')
  const wrongTie = lexSolution.replace('2:LET', '2:ID')
  assert.equal(readLex(tooShort).ok, true)
  assert.notEqual(checkLex(tooShort), true)
  assert.notEqual(checkLex(wrongTie), true)
  assert.notEqual(checkLex('2:LET;6:ID'), true)
  assert.equal(readLex('4:ID').ok, false, 'must not jump over ignored whitespace in a span')
})

test('P29 accepts alternative routes, not one required bracket word', () => {
  assert.equal(checkMaze(mazeSolution), true)
  assert.equal(checkMaze('ACGKME'), true)
  assert.equal(readMaze(mazeSolution).value.text, '(())()')
  assert.equal(readMaze('ACGKME').value.text, '(()())')
  const candidates = []
  function walk(current, trail, word) {
    if (current === 'E') {
      let pending = ''
      let deepest = 0
      for (const char of word) {
        if (char === '(') pending += char
        else if (pending) pending = pending.slice(1)
        else return
        deepest = Math.max(deepest, pending.length)
      }
      if (!pending && deepest >= 2) candidates.push(trail)
    }
    for (const [to, mark] of doors[current]) walk(to, trail + to, word + mark)
  }
  walk('S','','')
  assert.ok(candidates.length > 1)
  for (const candidate of candidates) assert.equal(checkMaze(candidate), true)
})

test('P29 checks every prefix, endpoint, and nesting depth', () => {
  assert.deepEqual(inspectGrammar('())('), { depth: 0, peak: 1, validPrefix: false })
  for (const invalid of ['', 'ACGJM', 'ADHJME', 'BCHJME', 'ACE', 'ACGKMEG']) assert.notEqual(checkMaze(invalid), true)
  assert.equal(readMaze('ADHJME').value.text, '()()()')
  assert.equal(readMaze('ACE').ok, false)
})

test('P34 decodes a prefix-free dictionary and per-run repeat counts', () => {
  for (const [letter, code] of prefixTable) {
    assert.ok(prefixTable.every(([other, next]) => other === letter || !next.startsWith(code)))
  }
  const decoded = decodeArchive(archiveTape)
  assert.deepEqual(decoded.map(run => [run.end, run.glyph, run.count]),
    [[4,'B',3], [8,'D',1], [12,'A',4], [17,'E',2], [21,'C',1], [25,'D',3]])
  assert.equal(decoded.map(run => run.glyph.repeat(run.count)).join(''), 'BBBDAAAAEECDDD')
  assert.equal(checkArchive(archiveSolution), true)
  assert.equal(decodeArchive('1000'), null)
  assert.equal(decodeArchive('0'), null)
  assert.equal(decodeArchive('0102'), null)
})

test('P34 rejects wrong segments, glyphs, and repeat counts even with equal total size', () => {
  const invalid = [
    archiveSolution.replace('4:B3', '3:B3'), archiveSolution.replace('4:B3', '4:E3'),
    archiveSolution.replace('4:B3;8:D1', '4:B2;8:D2'), archiveSolution.replace(';25:D3', ''),
  ]
  for (const draft of invalid) {
    assert.equal(readArchive(draft).ok, true)
    assert.notEqual(checkArchive(draft), true)
  }
  assert.equal(readArchive('4:A4;8:B4;12:C4;17:E4').ok, false)
})

test('malformed saved actions are rejected without attempting execution', () => {
  for (const raw of ['{}','A;B','null','0:RUN','script()',';','Z'.repeat(4100)]) {
    for (const [read, check] of [[readLex,checkLex],[readMaze,checkMaze],[readArchive,checkArchive]]) {
      assert.equal(read(raw).ok, false)
      assert.notEqual(check(raw), true)
    }
  }
})
