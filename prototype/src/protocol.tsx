import { useState } from 'react'
import { local } from './copy.ts'
import type { Completion } from './copy.ts'
import { protocolPuzzle } from './content.ts'
import { fillForcedCells } from './protocol-deduction.ts'
import { appendMove, checkBoard, checkPath, countOnes, cycleCell, encodePath, sameCoord, sampleLine, solveProtocol } from './rules.ts'
import type { Cell, Coord, ProtocolSolution } from './rules.ts'
import { BitBoard, coordinate, LevelFrame, Notice } from './ui.tsx'
import type { Feedback, GameProps } from './ui.tsx'

type Mode = 'matrix' | 'route'
const initialBoard = (): Cell[] => Array.from({ length: 36 }, (_, index) => index >= 32 ? 0 : null)
const startingPath = (): Coord[] => [protocolPuzzle.start]
const routeCells: Coord[] = Array.from({ length: 9 }, (_, index) => [Math.floor(index / 3), index % 3])

export function ProtocolGame({ language, level, finish, next }: GameProps) {
  const [board, setBoard] = useState<Cell[]>(initialBoard)
  const [path, setPath] = useState<Coord[]>(startingPath)
  const [mode, setMode] = useState<Mode>('matrix')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [completion, setCompletion] = useState<Completion>()
  const [frame, setFrame] = useState('')
  const { start, end, rows, columns } = protocolPuzzle

  function settle(solution: ProtocolSolution, status: Completion) {
    setBoard(solution.board)
    setPath(solution.path)
    setFrame(solution.frame)
    setCompletion(status)
    setFeedback({ message: ['记录、校验值和路径一致。', 'The record, checksum, and route agree.'], good: true })
    finish(status)
  }

  function check() {
    const checked = mode === 'matrix' ? checkBoard(board, protocolPuzzle) : checkPath(path, protocolPuzzle)
    if (checked.ok) settle(checked.value, 'solved')
    else setFeedback({ issue: checked.code })
  }

  function fillFromCounts() {
    const deduction = fillForcedCells(board, rows, columns)
    if (!deduction.ok) {
      setFeedback({ issue: 'counts' })
      return
    }
    setBoard(deduction.cells)
    const count = deduction.count
    setFeedback({
      message: count > 0
        ? ['按行列计数补齐了 ' + count + ' 格。', 'Filled ' + count + ' cells from the row and column totals.']
        : ['当前行列计数无法确定更多格子。', 'The current totals do not force any more cells.'],
      good: count > 0,
    })
  }

  function setStep(target: Coord) {
    const step = appendMove(path, target)
    if (step.ok) {
      setPath(step.value)
      setFeedback(null)
    } else {
      setFeedback({ issue: step.code })
    }
  }

  function assist() {
    const solution = solveProtocol(protocolPuzzle)
    if (solution) settle(solution, 'assisted')
  }

  function reset() {
    setBoard(initialBoard())
    setPath(startingPath())
    setFeedback(null)
    setFrame('')
    setCompletion(undefined)
  }

  const routePreview = mode === 'route' ? encodePath(path, protocolPuzzle) : null

  return (
    <LevelFrame {...{ language, level, completion, reset, assist, next }}>
      <section className="device-card">
        <div className="device-head protocol-head">
          <div><h2>{local(language, ['路径记录', 'Route record'])}</h2>
            <p>{local(language, ['选择一种视图，两个草稿各自保留。', 'Choose a view. Each keeps its own draft.'])}</p></div>
          <div className="view-switch" role="group" aria-label={local(language, ['解谜视图', 'Puzzle view'])}>
            <button type="button" aria-pressed={mode === 'matrix'} onClick={() => { setMode('matrix'); if (!completion) setFeedback(null) }}>
              {local(language, ['矩阵', 'Matrix'])}
            </button>
            <button type="button" aria-pressed={mode === 'route'} onClick={() => { setMode('route'); if (!completion) setFeedback(null) }}>
              {local(language, ['路径', 'Route'])}
            </button>
          </div>
        </div>
        {mode === 'matrix' ? (
          <div className="board-area">
            <BitBoard language={language} width={6} cells={board} rows={rows} columns={columns}
              readOnly={(index) => Boolean(completion) || index >= 32}
              onEdit={(index) => { setBoard(board.map((cell, pos) => pos === index ? cycleCell(cell) : cell)); setFeedback(null) }} />
          </div>
        ) : (
          <div className="route-area">
            <div className="route-grid" role="group" aria-label={local(language, ['九宫格路径', 'Nine-cell route'])}>
              {routeCells.map((position, index) => {
                const current = sameCoord(path[path.length - 1], position)
                const visits = path.flatMap((point, step) => sameCoord(point, position) ? [step] : [])
                const label = coordinate(...position)
                const pointLabel = sameCoord(start, position)
                  ? local(language, ['起点', 'Start'])
                  : sameCoord(end, position) ? local(language, ['终点', 'End']) : ''
                return (
                  <button key={label} type="button" data-route-index={index} className="route-cell" data-current={current}
                    data-target={sameCoord(end, position)} disabled={Boolean(completion)}
                    onClick={() => setStep(position)} aria-label={[label, pointLabel, ...visits.map(String)].filter(Boolean).join(' · ')}>
                    <span className="route-label">{label}</span>
                    {pointLabel && <small>{pointLabel}</small>}
                    {visits.length > 0 && <strong>{visits.join('·')}</strong>}
                  </button>
                )
              })}
            </div>
            <div className="route-info">
              <div>
                <span className="route-track">{path.map((point) => coordinate(...point)).join(' → ')}</span>
                <span className="device-chip">{path.length - 1} / 5</span>
              </div>
              <button type="button" className="secondary" disabled={path.length === 1 || Boolean(completion)}
                onClick={() => { setPath(path.slice(0, -1)); setFeedback(null) }}>{local(language, ['撤销一步', 'Undo move'])}</button>
            </div>
            {routePreview?.ok && !completion && <dl className="path-tallies">
              <div><dt>{local(language, ['行黑格', 'Row totals'])}</dt><dd>{rows.map((target, row) => countOnes(sampleLine(routePreview.value, 6, row)) + '/' + target).join('  ')}</dd></div>
              <div><dt>{local(language, ['列黑格', 'Column totals'])}</dt><dd>{columns.map((target, col) => countOnes(sampleLine(routePreview.value, 6, col, true)) + '/' + target).join('  ')}</dd></div>
            </dl>}
          </div>
        )}
        {frame && <div className="frame-result">
          <span>{local(language, ['恢复帧', 'Recovered frame'])}</span><code>{frame}</code>
        </div>}
        <div className="device-actions">
          <Notice language={language} feedback={feedback} defaultMessage={mode === 'matrix'
            ? ['Σ 显示当前黑格数／目标。', 'Σ shows current black cells / target.']
            : ['从 B2 出发，走五步到 B3。', 'Take five moves from B2 to B3.']} />
          {!completion && <div className="action-buttons">
            {mode === 'matrix' && <button className="secondary" type="button" onClick={fillFromCounts}>
              {local(language, ['填入确定格', 'Fill forced cells'])}
            </button>}
            <button className="primary" type="button" onClick={check}>
              {local(language, mode === 'matrix' ? ['校验矩阵', 'Check matrix'] : ['校验路径', 'Check route'])}<span aria-hidden="true">→</span>
            </button>
          </div>}
        </div>
      </section>
    </LevelFrame>
  )
}
