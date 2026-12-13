export type MusicScene = 'r01' | 'r02' | 'r03' | 'r04'

// Original synth score. Eight bars, at 72 BPM. Each sector rearranges the relay motif.
const arrangements = {
  r01: { root: 45, chords: [[0,3,7,14],[-4,0,3,7],[-2,2,5,9],[-5,0,4,7]], motif: [2,3,1,2], air: 0.30 },
  r02: { root: 43, chords: [[0,3,7,12],[-2,2,5,9],[-5,0,3,7],[-4,0,3,7]], motif: [1,2,3,1], air: 0.13 },
  r03: { root: 47, chords: [[0,3,7,14],[-5,0,4,7],[-2,2,5,9],[-4,0,3,7]], motif: [3,1,2,3], air: 0.23 },
  r04: { root: 42, chords: [[0,3,6,13],[-3,0,4,9],[-5,0,3,7],[-2,2,5,8]], motif: [2,1,3,2], air: 0.18 },
} as const

const beat = 60 / 72
const tau = 2 * Math.PI
export const loopRate = 16000
const beatCount = 32

export function renderLoop(scene: MusicScene) {
  const { root, chords, motif, air } = arrangements[scene]
  const samples = new Float32Array(Math.round(loopRate * beat * beatCount))
  function note(pitch: number, when: number, beats: number, volume: number, attack: number, release: number, pluck = false) {
    const step = tau * 440 * 2 ** ((pitch - 69) / 12) / loopRate
    const offset = Math.round(when * beat * loopRate)
    const duration = beats * beat
    for (let i = 0; i < Math.floor(duration * loopRate); i++) {
      const t = i / loopRate, p = step * i
      const envelope = Math.min(1, t / attack, (duration - t) / release)
      const shape = envelope * envelope * (pluck ? Math.exp(-2.5 * t) : 1)
      const wave = Math.sin(p) + air * Math.sin(2 * p + 0.3 * Math.sin(2.2 * t)) + (pluck ? 0.11 * Math.sin(3 * p) : 0)
      const n = (offset + i) % samples.length
      samples[n]! += volume * shape * wave
    }
  }
  for (let section = 0; section < chords.length; section++) {
    const chord = chords[section]!, start = section * 8
    note(root + chord[0] - 12, start, 8.5, 0.11, 0.9, 1.5)
    chord.slice(0,3).forEach((interval,i)=>note(root + interval + 12, start + i * 0.18, 8.25, 0.061, 1.35, 1.65))
    ;[0.5, 2.25, 4.5, 6.75].forEach((offset,i)=>
      note(root + 24 + chord[motif[i]!]!, start + offset, i === 3 ? 2.2 : 1.8, i === 0 ? 0.15 : 0.10, 0.06, 0.48, true))
  }
  return samples
}
