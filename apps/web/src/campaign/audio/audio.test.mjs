import assert from 'node:assert/strict'
import { test } from 'node:test'
import { audioIsEnabled, disableAudio, enableAudio, playCue, setMusicScene } from './index.ts'
import { loopRate, renderLoop } from './music.ts'

function setup(t, resumeOverride) {
  const contexts = []
  class FakeDocument extends EventTarget {
    hidden = false
    subscriptions = new Set()
    addEventListener(type, fn) { this.subscriptions.add(fn); super.addEventListener(type, fn) }
    removeEventListener(type, fn) { this.subscriptions.delete(fn); super.removeEventListener(type, fn) }
    visibility(hidden) { this.hidden = hidden; this.dispatchEvent(new Event('visibilitychange')) }
  }
  class FakeGain {
    gain = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }
    connect(to) { return to }
    disconnect() {}
  }
  class FakeOscillator {
    frequency = { value: 0 }
    connect(to) { return to }
    disconnect() { this.disconnected = true }
    start(when) { this.started = when }
    stop(when) { if (when === undefined) this.cancelled = true; else this.endsAt = when }
  }
  class FakeContext {
    state = 'suspended'
    currentTime = 42
    destination = {}
    sources = []
    loops = []
    constructor() { contexts.push(this) }
    async resume() { if (resumeOverride) return resumeOverride(this); this.state = 'running' }
    async suspend() { this.state = 'suspended' }
    async close() { this.state = 'closed' }
    createGain() { return new FakeGain() }
    createOscillator() { const source = new FakeOscillator(); this.sources.push(source); return source }
    createBuffer(_channels, length) { const data = new Float32Array(length); return { getChannelData: () => data } }
    createBufferSource() { const source = new FakeOscillator(); this.loops.push(source); return source }
  }

  const doc = new FakeDocument()
  globalThis.window = { AudioContext: FakeContext }
  globalThis.document = doc
  t.after(() => {
    disableAudio()
    delete globalThis.window
    delete globalThis.document
  })
  return { contexts, doc }
}

test('no API or explicit opt-in means cues are silent and no context is allocated', async t => {
  assert.equal(await enableAudio(), false)
  const { contexts } = setup(t)
  playCue('open')
  assert.equal(contexts.length, 0)
  delete window.AudioContext
  assert.equal(await enableAudio(), false)
  assert.equal(contexts.length, 0)
})

test('enabling once starts two ambient voices; cues replace rather than stack', async t => {
  const { contexts, doc } = setup(t)
  assert.equal(await enableAudio(), true)
  assert.equal(await enableAudio(), true)
  assert.equal(contexts.length, 1)
  const context = contexts[0]
  assert.equal(doc.subscriptions.size, 1)
  assert.deepEqual(context.sources.map(source => source.frequency.value), [55, 82.4])
  playCue('clear')
  assert.equal(context.sources.length, 5)
  assert.ok(context.sources.slice(2).every(source => source.endsAt > source.started))
  playCue('error')
  assert.ok(context.sources.slice(2, 5).every(source => source.cancelled && source.disconnected))
  assert.equal(context.sources.at(-1).type, 'triangle')
  disableAudio()
  disableAudio()
  assert.ok(context.sources.every(source => source.cancelled && source.disconnected))
  assert.equal(doc.subscriptions.size, 0)
  assert.equal(context.state, 'closed')
  playCue('finale')
  assert.equal(context.sources.length, 7)
})

test('hiding cancels sound and pauses; foreground creates fresh ambient voices only while enabled', async t => {
  const { contexts, doc } = setup(t)
  assert.equal(await enableAudio(), true)
  const context = contexts[0]
  playCue('open')
  doc.visibility(true)
  assert.equal(context.state, 'suspended')
  assert.ok(context.sources.every(source => source.cancelled))
  playCue('undo')
  assert.equal(context.sources.length, 4)
  doc.visibility(false)
  await Promise.resolve()
  assert.equal(context.state, 'running')
  assert.deepEqual(context.sources.slice(4).map(source => source.frequency.value), [55, 82.4])
  disableAudio()
  doc.visibility(true)
  doc.visibility(false)
  assert.equal(context.sources.length, 6)
})

test('disable during a pending resume cannot resurrect sound later', async t => {
  let resume
  const { contexts, doc } = setup(t, context => new Promise(resolve => {
    resume = () => { if (context.state !== 'closed') context.state = 'running'; resolve() }
  }))
  const enabled = enableAudio()
  disableAudio()
  resume()
  assert.equal(await enabled, false)
  assert.equal(contexts[0].sources.length, 0)
  assert.equal(doc.subscriptions.size, 0)
})

test('a resume failure degrades to silence and releases all resources', async t => {
  const { contexts, doc } = setup(t, () => Promise.reject(new Error('not permitted')))
  assert.equal(await enableAudio(), false)
  assert.equal(doc.subscriptions.size, 0)
  assert.equal(contexts[0].state, 'closed')
})

test('each sector has a finite, distinct loop with a clean wrap and sensible level', () => {
  const loops = ['r01','r02','r03','r04'].map(renderLoop)
  for (const data of loops) {
    assert.equal(data.length, Math.round(32 * 60 / 72 * loopRate))
    let peak = 0, energy = 0
    for (const sample of data) { peak = Math.max(peak, Math.abs(sample)); energy += sample ** 2 }
    assert.ok(peak > 0.12 && peak < 0.7)
    assert.ok(Math.sqrt(energy / data.length) > 0.04)
    assert.ok(Math.abs(data[0] - data.at(-1)) < 0.015)
  }
  assert.equal(new Set(loops.map(loop => loop.slice(20000,20008).join(','))).size, 4)
})

test('playtest music is opt-in, reuses its context across chapters, and pauses for signal inspection', async t => {
  const { contexts, doc } = setup(t)
  setMusicScene('r01')
  assert.equal(audioIsEnabled(), false)
  assert.equal(contexts.length, 0)
  assert.equal(await enableAudio(), true)
  const context = contexts[0]
  assert.equal(context.sources.length, 0)
  assert.ok(context.loops[0].loop)
  setMusicScene('r01')
  assert.equal(context.loops.length, 1)
  setMusicScene('r03')
  assert.ok(context.loops[0].endsAt > context.currentTime)
  assert.equal(context.loops.length, 2)
  setMusicScene(null)
  assert.ok(context.loops[1].cancelled)
  playCue('open')
  assert.equal(context.sources.length, 2)
  setMusicScene('r03')
  assert.equal(context.loops[1].buffer, context.loops[2].buffer)
  doc.visibility(true)
  assert.ok(context.loops.every(loop => loop.cancelled))
  doc.visibility(false)
  await Promise.resolve()
  assert.equal(contexts.length, 1)
  assert.equal(context.loops.length, 4)
  disableAudio()
  assert.equal(audioIsEnabled(), false)
  assert.ok(context.loops.every(loop => loop.disconnected))
})
