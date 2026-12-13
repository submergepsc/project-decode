import { useState } from 'react'
import { local } from './copy.ts'
import type { Completion } from './copy.ts'
import { lightsPuzzle } from './content.ts'
import { countOnes, lightsOut, pressLight, solveLights } from './rules.ts'
import type { Bit } from './rules.ts'
import { coordinate, LevelFrame, Notice } from './ui.tsx'
import type { GameProps } from './ui.tsx'

export function LightsGame({ language, level, finish, next }: GameProps) {
  const [history, setHistory] = useState<(readonly Bit[])[]>([])
  const [completion, setCompletion] = useState<Completion>()
  const board = history.at(-1) ?? lightsPuzzle
  const remaining = countOnes(board)

  function press(index: number) {
    const updated = pressLight(board, index)
    setHistory([...history, updated])
    if (lightsOut(updated)) {
      setCompletion('solved')
      finish('solved')
    }
  }

  function assist() {
    const presses = solveLights(board)
    if (!presses) return

    const states = []
    let state = board
    for (const index of presses) {
      state = pressLight(state, index)
      states.push(state)
    }
    if (!lightsOut(state)) return
    setHistory([...history, ...states])
    setCompletion('assisted')
    finish('assisted')
  }

  function reset() {
    setHistory([])
    setCompletion(undefined)
  }

  return (
    <LevelFrame {...{ language, level, completion, reset, assist, next }}>
      <section className="device-card">
        <div className="device-head">
          <div><h2>{local(language, ['诊断灯组', 'Diagnostic lights'])}</h2>
            <p>{local(language, ['操作次数', 'Presses'])} <span className="mono">{history.length}</span></p></div>
          <span className="device-chip">{remaining} / 9 {local(language, ['亮', 'ON'])}</span>
        </div>
        <div className="light-area">
          <div className="light-grid" role="group" aria-label={local(language, ['九盏诊断灯', 'Nine diagnostic lights'])}>
            {board.map((bit, index) => {
              const label = coordinate(Math.floor(index / 3), index % 3)
              const state = local(language, bit ? ['亮', 'On'] : ['灭', 'Off'])
              return <button key={index} data-light-index={index} type="button" className="lamp" data-on={Boolean(bit)}
                disabled={Boolean(completion)} onClick={() => press(index)} aria-label={label + ' · ' + state}>
                <span className="lamp-label">{label}</span><span className="lamp-lens" aria-hidden="true" /><strong>{state}</strong>
              </button>
            })}
          </div>
        </div>
        <div className="device-actions">
          <Notice language={language}
            feedback={completion ? { message: ['九盏灯已全部熄灭。', 'All nine lights are off.'], good: true } : null}
            defaultMessage={['操作任意灯，观察它和邻灯的变化。', 'Press a lamp and watch it and its neighbors change.']} />
          <button className="secondary" type="button" disabled={!history.length || Boolean(completion)}
            onClick={() => setHistory(history.slice(0, -1))}>
            {local(language, ['撤销一步', 'Undo press'])}
          </button>
        </div>
      </section>
    </LevelFrame>
  )
}
