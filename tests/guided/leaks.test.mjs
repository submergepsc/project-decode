import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import * as story from '../../apps/web/src/campaign/story/rules.ts'
import * as circuit from '../../apps/web/src/campaign/circuit/rules.ts'
import * as signal from '../../apps/web/src/campaign/signal/rules.ts'
import * as dispatch from '../../apps/web/src/metro/dispatch/rules.ts'
import * as foundry from '../../apps/web/src/metro/foundry/rules.ts'
import * as cityGrid from '../../apps/web/src/metro/grid/rules.ts'
import * as control from '../../apps/web/src/metro/control/rules.ts'
import * as kernel from '../../apps/web/src/lab/kernel/rules.ts'
import * as spectra from '../../apps/web/src/lab/spectra/rules.ts'
import * as syntax from '../../apps/web/src/lab/syntax/rules.ts'
import * as records from '../../apps/web/src/lab/records/rules.ts'
import * as recovery from '../../apps/web/src/zero/recovery/rules.ts'
import * as loom from '../../apps/web/src/zero/grid/rules.ts'
import * as logic from '../../apps/web/src/zero/logic/rules.ts'
import * as evidence from '../../apps/web/src/zero/evidence/rules.ts'

const fixture = id => JSON.parse(readFileSync(new URL('../../fixtures/' + id + '.json', import.meta.url), 'utf8'))
const [p01, p02, p03] = ['P01','P02','P03'].map(fixture)
const normalized = value => String(value).normalize('NFKC').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").toUpperCase()
const escape = value => normalized(value).replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&')
const bound = fragment => new RegExp('(?:^|[^A-Z0-9])(?:' + fragment + ')(?=$|[^A-Z0-9])', 'u')
const exact = value => bound(escape(value))
const sep = '(?:\\s*(?:[-→⇒›>、,;|/·，；]|再|然后|THEN)\\s*|\\s+)'
const sequence = (parts, allowJoined = false) =>
  bound(parts.map(escape).join(allowJoined ? '(?:' + sep + ')?' : sep))
const chain = word => sequence([...word], true)
const resultNumber = (hint, value) =>
  new RegExp('(?:' + hint + ')\\s*(?:等于|设为|IS|TO|OF|[:=])?\\s*' + escape(value) + '(?=$|[^A-Z0-9])', 'u')
const split = (text, on) => sequence(text.split(on))
const clue = (label, pattern) => ({ label, pattern })
const names = positions => positions.map(i => String.fromCharCode(65 + i % loom.size) + (1 + Math.floor(i / loom.size)))
const makeChecks = (label, patterns) => patterns.map(pattern => clue(label, pattern))

function * permutations(parts) {
  if (!parts.length) yield []
  for (const part of parts) for (const rest of permutations(parts.filter(other => other !== part))) yield [part, ...rest]
}

const p16Orders = [...permutations(dispatch.dispatchNodes.map(node => node.id))].map(list => list.join(''))
  .filter(order => dispatch.checkDispatch(order) === true)
const p19Orders = [...permutations(control.processIds)].map(list => list.join(''))
  .filter(order => control.checkDeadlock(order).ok)
const p36Orders = [...permutations(recovery.stations.map(node => node.id))].map(list => list.join(''))
  .filter(order => recovery.firstConflict(order) === null)
const p40Orders = [...permutations(evidence.branches)].filter(order =>
  order.every((id,i) => evidence.prerequisites[id].every(earlier => order.indexOf(earlier) < i)))
const p40Solution = evidence.parseEvidence(evidence.evidenceSolution)
const p40Frames = p40Orders.map(order => {
  const code = order.map(part => evidence.checkBranch(part, p40Solution.picks[part]).nibble).join('')
  return { code, signature: evidence.weightedSignature(code) }
})

// Only puzzle-specific witness fingerprints are forbidden. Example arithmetic
// may freely use common digits and generic symbols outside a matching solution.
const cases = {
  P01: makeChecks('recovered command or archive line', [exact(p01.expected), exact(p01.clipboardExpected.trim()),
    chain(p01.solutionMatrix.flat().join(''))]),
  P02: makeChecks('verified frame, matrix or route', [exact(p02.expected), chain(p02.matrix.join('')),
    sequence(p02.path.map(([r, c]) => String.fromCharCode(65 + c) + (r + 1)))]),
  P03: makeChecks('actual lamp switches', [...permutations(p03.replay)].map(order => sequence(order))),
  P04: makeChecks('legal switch settings or final record', [
    chain(story.gateSolution.join('')), chain('011'), resultNumber('ARCHIVE(?: CODE)?|档案(?:码|号)|最终(?:结果|输出)', '11'),
  ]),
  P05: makeChecks('solved 4×4 grid', [chain(circuit.sudokuSolution), sequence(circuit.sudokuSolution.match(/.{4}/g))]),
  P06: makeChecks('both actual moves', [exact(circuit.memorySolution), sequence(['B:1','C:6']),
    /(?:^|[^A-Z0-9])B\s*(?:→|>|到|TO)\s*1\b.*(?:^|[^A-Z0-9])C\s*(?:→|>|到|TO)\s*6\b/u]),
  P07: makeChecks('cache trace or final ordered pages', [exact(circuit.cacheSolution),
    chain(circuit.cacheSolution.split('|')[0]), /\b(?:CACHE|RESIDENT|FINAL)(?:\s+[A-Z]+){0,3}\s*[:=]?\s*D\s*[,→>、/]\s*C\b|缓存(?:页|顺序)?\s*[:：]?\s*D\s*[,→>、/]\s*C\b/u]),
  P08: makeChecks('packet IDs or recovered frame', [...story.packetSolution().map(exact), exact('RLY:7H2K/04'), exact('7H2K')]),
  P09: makeChecks('actual knight route', [split(circuit.knightSolution, ','),
    sequence(circuit.knightSolution.split(',').map(Number).map(circuit.knightName))]),
  P10: makeChecks('decoded RGB word', [exact(signal.rgbWitness.word), chain(signal.rgbWitness.word), exact(signal.signalRules.P10.solution)]),
  P11: makeChecks('actual flip positions across the three frames', [sequence(signal.hammingWitness, true)]),
  P12: makeChecks('actual matching log/index', story.archiveSolution.map(exact)),
  P13: makeChecks('actual relay route', [chain(signal.relayWitness.join('')), sequence(['SA','AC','CE','EG'])]),
  P14: makeChecks('complete actual processing pipeline', [exact(signal.signalRules.P14.solution),
    sequence(signal.pipeWitness), sequence(['even','positive',...signal.pipeWitness.slice(2)]),
    /(?:正数|正值).{0,7}偶数.{0,7}去重.{0,7}升序.{0,7}(?:前两|前二|取2)/u]),
  P15: makeChecks('actual archive key, output frame or slot order', [exact(story.solutionDrafts.P15), exact('R01-ENTRY'),
    exact(story.checkRecovery(story.recoverySolution).value), sequence(story.recoverySolution.picks, true)]),
  P16: makeChecks('an actual legal 7-step queue', p16Orders.map(chain)),
  P17: makeChecks('actual heap moves and allocations', [exact(foundry.heapSolution), split(foundry.heapSolution, ';'),
    /A1\s*→\s*A0.{0,15}B0\s*→\s*B1/u]),
  P18: makeChecks('actual paint sequence or final device pattern', [exact(cityGrid.gridRules.P18.solution),
    sequence(['A1','B1','C0']), sequence(['B1','A1','C0']), chain(cityGrid.switchGoal)]),
  P19: makeChecks('an actual safe completion sequence', p19Orders.map(chain)),
  P20: makeChecks('actual wiring or register pair', [chain(dispatch.displaySolution),
    /L\s*=\s*3\s*[,、，/]\s*R\s*=\s*5/u]),
  P21: makeChecks('actual conduit route', [chain(cityGrid.gridRules.P21.solution)]),
  P22: makeChecks('actual move and release log', [exact(foundry.stackSolution), split(foundry.stackSolution, ';')]),
  P23: makeChecks('actual dispatch log', [exact(foundry.lineSolution), split(foundry.lineSolution, ';')]),
  P24: makeChecks('actual rotation sequence', [chain(cityGrid.gridRules.P24.solution)]),
  P25: makeChecks('actual combined startup and wiring', [chain(control.controlSolution),
    sequence(control.controlSolution.match(/../g)), sequence(['S/R','B/R','H/L','C/R','T/R'])]),
  P26: makeChecks('actual routing choices', [chain(kernel.routeSolution),
    /A\s*(?:[→>:]|TO)\s*N.{0,12}B\s*(?:[→>:]|TO)\s*V.{0,12}C\s*(?:[→>:]|TO)\s*S/u]),
  P27: makeChecks('actual confirmed tone tags', [exact(spectra.spectraRules.P27.solution), split(spectra.spectraRules.P27.solution, '|')]),
  P28: makeChecks('actual token tape or completed token endpoints', [exact(syntax.lexTape), exact(syntax.lexSolution),
    split(syntax.lexSolution, ';')]),
  P29: makeChecks('actual grammar-maze route', [chain(syntax.mazeSolution), chain('S'+syntax.mazeSolution)]),
  P30: makeChecks('actual expression or compiler cards', [chain(kernel.chainSolution), chain('LATJO'),
    /(?:^|[^0-9A-Z])2\s*\+\s*3\s*[×*]\s*4(?![0-9A-Z])/u,
    resultNumber('OUTPUT|RESULT|输出|结果', '14')]),
  P31: makeChecks('actual transaction log or final committed pair', [exact(records.ledgerSolution),
    split(records.ledgerSolution, '|'), /X\s*=\s*7\s*[,、;，/]\s*Y\s*=\s*5/u]),
  P32: makeChecks('actual nearest-sample triple', [
    exact(spectra.spectraRules.P32.solution), ...[...permutations(['R4','N8','K9'])].map(positions => sequence(positions)),
  ]),
  P33: makeChecks('actual target time as a result', [
    resultNumber('ANSWER|RESULT|EARLIEST(?: TIME)?|(?<![A-Z])T\\s*=|结果|答案|最早(?:时刻)?', spectra.spectraRules.P33.solution),
  ]),
  P34: makeChecks('actual coded tape or decoded run stream', [chain(syntax.archiveTape),
    exact(syntax.archiveSolution), sequence(syntax.archiveSolution.split(';').map(item => item.split(':')[1]))]),
  P35: makeChecks('actual certified record', [exact(records.auditSolution), exact('RL-61')]),
  P36: makeChecks('real archives, recovery queue, or seal', [exact(recovery.recoverySolution), exact('ZERO-OK'),
    sequence(['A','B','C']), ...p36Orders.map(chain), resultNumber('CHECKSUM|SEAL|Σ|校验(?:盘|和)?', '33')]),
  P37: makeChecks('actual flips or final black pattern', [
    chain(loom.loomRule.solution.split('|')[0]), sequence(names(loom.witness)), sequence(names(loom.alternateWitness)),
    chain(loom.targetAfter(loom.fromPresses(loom.witness))),
    chain(loom.targetAfter(loom.fromPresses(loom.alternateWitness))),
  ]),
  P38: makeChecks('actual packet operation log or target sequence', [exact(logic.factorySolution),
    split(logic.factorySolution, ';'), sequence(logic.factoryTarget, true)]),
  P39: makeChecks('actual door route or token traces', [chain(logic.tunnelSolution), chain('S'+logic.tunnelSolution),
    exact('()(())()'), chain('ABABAAAB')]),
  P40: makeChecks('actual approved records, dependency queue or finished frame', [
    exact(evidence.evidenceSolution), ...Object.values(p40Solution.picks).map(exact),
    ...p40Orders.map(order => chain(order.join(''))),
    ...p40Frames.flatMap(({ code, signature }) => [chain(code), exact(code + ':' + signature)]),
  ]),
}
const chapters = [
  ['r01', 1, 15], ['r02', 16, 25], ['r03', 26, 35], ['r04', 36, 40],
]
for (const [chapter, first, last] of chapters) {
  test(chapter + ' examples do not reveal actual solutions', async () => {
    const guide = (await import('../../apps/web/src/guide/' + chapter + '.ts'))[chapter]
    for (let i = first; i <= last; i++) {
      const id = 'P' + String(i).padStart(2, '0')
      const entry = guide[id]
      assert.ok(entry?.example, id + ' example missing')
      assert.ok(cases[id]?.length, id + ' solution fingerprint missing')
      for (const [lang, sample] of [['zh',entry.example[0]],['en',entry.example[1]]]) {
        for (const { label, pattern } of cases[id]) {
          assert.doesNotMatch(normalized(sample), pattern, id + ' ' + lang + ': example reveals ' + label)
        }
      }
    }
  })
}
