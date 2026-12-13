import { loopRate, renderLoop } from './music.ts'
import type { MusicScene } from './music.ts'

export type Cue = 'open' | 'hint' | 'error' | 'clear' | 'finale' | 'undo'

type Note = readonly [at: number, hz: number, seconds: number, volume: number]
const scores: Record<Cue, readonly Note[]> = {
  open: [[0, 392, 0.11, 0.055], [0.07, 587, 0.17, 0.045]],
  hint: [[0, 659, 0.12, 0.052], [0.08, 784, 0.15, 0.038]],
  error: [[0, 196, 0.10, 0.065], [0.09, 147, 0.14, 0.044]],
  clear: [[0, 392, 0.14, 0.055], [0.08, 523, 0.15, 0.045], [0.17, 659, 0.22, 0.045]],
  finale: [[0, 262, 0.36, 0.053], [0.12, 392, 0.32, 0.047], [0.24, 523, 0.38, 0.045], [0.36, 784, 0.45, 0.036]],
  undo: [[0, 494, 0.08, 0.036], [0.055, 370, 0.12, 0.034]],
}

interface Engine {
  context: AudioContext
  output: GainNode
  active: Set<() => void>
  cues: Set<() => void>
  ambient: boolean
  music?: { scene: MusicScene; stop: (fade?: boolean) => void }
  buffers: Map<MusicScene, AudioBuffer>
  visibility: () => void
  document: Document
}

let engine: Engine | undefined
let musicScene: MusicScene | null | undefined
const audible = (session: Engine) => engine === session && !session.document.hidden && session.context.state === 'running'
const floor = 0.0001

function oscillator(session: Engine, hz: number, type: OscillatorType, when: number, volume: number, seconds?: number) {
  const source = session.context.createOscillator()
  const gain = session.context.createGain()
  source.type = type
  source.frequency.value = hz
  gain.gain.setValueAtTime(floor, when)
  gain.gain.exponentialRampToValueAtTime(volume, when + (seconds === undefined ? 0.4 : 0.016))
  source.connect(gain).connect(session.output)
  let live = true
  function release() {
    if (!live) return
    live = false
    session.active.delete(stop)
    session.cues.delete(stop)
    source.onended = null
    source.disconnect()
    gain.disconnect()
  }
  function stop() {
    if (!live) return
    try { source.stop() } catch { /* The source may already have ended. */ }
    release()
  }
  source.onended = release
  session.active.add(stop)
  if (seconds !== undefined) session.cues.add(stop)
  try {
    source.start(when)
    if (seconds !== undefined) {
      gain.gain.exponentialRampToValueAtTime(floor, when + seconds)
      source.stop(when + seconds + 0.01)
    }
  } catch (error) {
    stop()
    throw error
  }
}

function stopVoices(session: Engine) {
  for (const stop of session.active) stop()
  session.ambient = false
  session.music = undefined
}

function syncMusic(session: Engine) {
  if (musicScene === undefined) {
    if (!session.ambient) {
      const time = session.context.currentTime
      oscillator(session, 55, 'sine', time, 0.023)
      oscillator(session, 82.4, 'sine', time, 0.012)
      session.ambient = true
    }
    return
  }
  if (session.music?.scene === musicScene) return
  session.music?.stop(musicScene !== null)
  session.music = undefined
  if (musicScene === null) return
  let buffer = session.buffers.get(musicScene)
  if (!buffer) {
    const samples = renderLoop(musicScene)
    buffer = session.context.createBuffer(1, samples.length, loopRate)
    buffer.getChannelData(0).set(samples)
    session.buffers.set(musicScene, buffer)
  }
  const context = session.context, start = context.currentTime
  const source = context.createBufferSource(), level = context.createGain()
  source.buffer = buffer
  source.loop = true
  level.gain.setValueAtTime(floor, start)
  level.gain.exponentialRampToValueAtTime(0.20, start + 0.3)
  source.connect(level).connect(session.output)
  let live = true
  function release() {
    if (!live) return
    live = false
    session.active.delete(stopNow)
    source.onended = null
    source.disconnect()
    level.disconnect()
  }
  function stopNow() {
    if (!live) return
    try { source.stop() } catch { /* Already stopped. */ }
    release()
  }
  function stop(fade?: boolean) {
    if (!fade) { stopNow(); return }
    const now = context.currentTime
    level.gain.cancelScheduledValues(now)
    level.gain.setTargetAtTime(floor, now, 0.045)
    source.stop(now + 0.20)
  }
  source.onended = release
  session.active.add(stopNow)
  try { source.start() } catch (error) { stopNow(); throw error }
  session.music = { scene: musicScene, stop }
}

export function setMusicScene(scene: MusicScene | null) {
  musicScene = scene
  const session = engine
  if (!session || !audible(session)) return
  try { syncMusic(session) } catch { /* A BGM failure must not disable gameplay cues. */ }
}

export function audioIsEnabled() { return Boolean(engine) }

async function resume(session: Engine): Promise<boolean> {
  try {
    if (session.context.state !== 'running') await session.context.resume()
    if (!audible(session)) return false
    if (musicScene === undefined) syncMusic(session)
    else try { syncMusic(session) } catch { /* Preserve cues if playback is unavailable. */ }
    return true
  } catch {
    if (engine === session) disableAudio()
    return false
  }
}

async function enableSession(session: Engine): Promise<boolean> {
  const ready = await resume(session)
  if (!ready && engine === session) disableAudio()
  return ready
}

export async function enableAudio(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || document.hidden) return false
  if (engine) return enableSession(engine)
  if (typeof window.AudioContext !== 'function') return false
  let context: AudioContext | undefined
  try {
    // Construct/resume synchronously inside the caller's direct user gesture.
    context = new window.AudioContext()
    const output = context.createGain()
    output.gain.value = 0.55
    output.connect(context.destination)
    const session: Engine = {
      context, output, active: new Set(), cues: new Set(), ambient: false, buffers: new Map(), document,
      visibility: () => {
        if (engine !== session) return
        if (session.document.hidden) {
          stopVoices(session)
          void session.context.suspend().catch(() => {})
        } else void resume(session)
      },
    }
    engine = session
    document.addEventListener('visibilitychange', session.visibility)
    return enableSession(session)
  } catch {
    if (engine) disableAudio()
    else if (context) void context.close().catch(() => {})
    return false
  }
}

export function disableAudio(): void {
  const session = engine
  if (!session) return
  engine = undefined
  session.document.removeEventListener('visibilitychange', session.visibility)
  stopVoices(session)
  session.output.disconnect()
  void session.context.close().catch(() => {})
}

export function playCue(key: Cue): void {
  const session = engine
  if (!session || !audible(session)) return
  try {
    for (const stop of session.cues) stop()
    const time = session.context.currentTime
    for (const [at, hz, seconds, volume] of scores[key])
      oscillator(session, hz, key === 'error' ? 'triangle' : 'sine', time + at, volume, seconds)
  } catch {
    disableAudio()
  }
}
