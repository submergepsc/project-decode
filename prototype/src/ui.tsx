import { Fragment, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Bilingual, Completion, Language, LevelCopy } from './copy.ts'
import { issueText, local } from './copy.ts'
import type { Cell, Issue } from './rules.ts'
import { countOnes, sampleLine } from './rules.ts'

export type Feedback = { issue: Issue } | { message: Bilingual; good?: boolean }

export function coordinate(row: number, col: number): string {
  return String.fromCharCode(65 + col) + (row + 1)
}

interface TalliesProps {
  cells: readonly Cell[]
  target?: number
}

function Tally({ cells, target }: TalliesProps) {
  const ones = countOnes(cells)
  const missing = cells.filter((cell) => cell === null).length
  let status: 'open' | 'good' | 'bad' = 'open'
  if (target === undefined && missing === 0) status = ones % 2 === 0 ? 'good' : 'bad'
  if (target !== undefined) {
    if (ones > target || ones + missing < target) status = 'bad'
    else if (missing === 0) status = 'good'
  }
  return (
    <span className="tally" data-state={status}>
      {target === undefined ? ones : ones + '/' + target}
      {status === 'good' && <small>✓</small>}
      {status === 'bad' && <small>!</small>}
    </span>
  )
}

interface BitBoardProps {
  language: Language
  width: 6 | 8
  cells: readonly Cell[]
  readOnly: (index: number) => boolean
  onEdit: (index: number) => void
  rows?: number[]
  columns?: number[]
}

export function BitBoard({ language, width, cells, readOnly, onEdit, rows, columns }: BitBoardProps) {
  const indices = Array.from({ length: width }, (_, index) => index)
  const parity = width === 8
  const columnsStyle = { '--board-width': width } as CSSProperties

  return (
    <div className={parity ? 'bit-board parity-board' : 'bit-board protocol-board'} style={columnsStyle}
      role="group" aria-label={local(language, ['位矩阵', 'Bit matrix'])}>
      <span className="axis axis-start" aria-hidden="true">+</span>
      {indices.map((col) => <span className="axis" key={col}>{parity && col === 7 ? 'P' : String.fromCharCode(65 + col)}</span>)}
      <span className="axis sum-axis">Σ</span>
      {indices.map((row) => (
        <Fragment key={row}>
          <span className="axis">{parity && row === 7 ? 'P' : row + 1}</span>
          {indices.map((col) => {
            const index = row * width + col
            const bit = cells[index]
            const value = bit === null ? 'blank' : bit
            const label = coordinate(row, col) + ' · ' + (bit === null ? local(language, ['空缺', 'blank']) : bit)
            const className = 'bit-cell' + (parity && (row === 7 || col === 7) ? ' parity-bit' : '')
            return readOnly(index)
              ? <span key={col} className={className} data-value={value} data-cell={index} aria-label={label}>{bit ?? '·'}</span>
              : <button type="button" key={col} className={className} data-value={value} data-cell={index}
                onClick={() => onEdit(index)} aria-label={label}>{bit ?? '·'}</button>
          })}
          <Tally cells={sampleLine(cells, width, row)} target={rows?.[row]} />
        </Fragment>
      ))}
      <span className="axis sum-axis">Σ</span>
      {indices.map((col) => (
        <Tally key={col} cells={sampleLine(cells, width, col, true)} target={columns?.[col]} />
      ))}
      <span className="axis axis-end" aria-hidden="true">+</span>
    </div>
  )
}

export function Notice({ language, feedback, defaultMessage }: {
  language: Language
  feedback: Feedback | null
  defaultMessage: Bilingual
}) {
  const tone = feedback ? 'issue' in feedback ? 'error' : feedback.good ? 'good' : 'normal' : 'normal'
  const text = feedback && 'issue' in feedback
    ? issueText(language, feedback.issue)
    : local(language, feedback?.message ?? defaultMessage)
  return <p className="notice" data-tone={tone} role="status"><span aria-hidden="true" />{text}</p>
}

function HintPanel({ language, level, completion, apply }: {
  language: Language
  level: LevelCopy
  completion?: Completion
  apply: () => void
}) {
  const [opened, setOpened] = useState(0)
  return (
    <section className="side-card hint-card" aria-label={local(language, ['分级提示', 'Hints'])}>
      <div className="side-card-head">
        <h2>{local(language, ['分级提示', 'Hints'])}</h2>
        <span className="count-label">{opened}/6</span>
      </div>
      <div className="hint-scale" aria-hidden="true">
        {level.hints.map((hint, index) => <i key={hint[0]} data-open={index < opened} />)}
      </div>
      {opened === 0 && <p className="side-text">
        {local(language, ['从观察方向开始，按需展开。', 'Start with a nudge and reveal more as needed.'])}
      </p>}
      {opened > 0 && <ol className="hint-list">
        {level.hints.slice(0, opened).map((hint, index) => (
          <li key={hint[0]}><span>H{index + 1}</span><p>{local(language, hint)}</p></li>
        ))}
      </ol>}
      {opened < 6
        ? <button type="button" className="secondary hint-button" onClick={() => setOpened(opened + 1)}>
          {local(language, ['查看提示', 'Reveal hint'])} H{opened + 1}
        </button>
        : !completion && <button type="button" className="secondary hint-button" onClick={apply}>
          {local(language, ['应用 H6 辅助解', 'Apply H6 solution'])}
        </button>}
    </section>
  )
}

interface LevelFrameProps {
  level: LevelCopy
  language: Language
  completion?: Completion
  reset: () => void
  assist: () => void
  next?: () => void
  children: ReactNode
}

export function LevelFrame({ level, language, completion, reset, assist, next, children }: LevelFrameProps) {
  return (
    <div className="level-frame" data-level={level.id}>
      <div className="level-heading">
        <div className="heading-content">
          <div className="location-mark"><span>R01</span><span>/</span><span>{level.id}</span><span className="difficulty">{level.difficulty}</span></div>
          <h1>{local(language, level.name)}</h1>
          <p>{local(language, level.description)}</p>
        </div>
        <button className="secondary reset-button" type="button" onClick={reset}>{local(language, ['重置关卡', 'Reset puzzle'])}</button>
      </div>
      <div className="workbench">
        <div className="game-column">
          {children}
          {completion && (
            <div className="completion-card" data-completion={completion}>
              <div className="completion-icon" aria-hidden="true">✓</div>
              <div className="completion-text">
                <strong>{local(language, completion === 'solved' ? ['设备已恢复', 'Device restored'] : ['辅助通关', 'Assisted clear'])}</strong>
                <span>{local(language, ['本次试玩已记录。', 'Recorded for this play session.'])}</span>
              </div>
              {next && <button type="button" className="primary" onClick={next}>{local(language, ['下一台设备', 'Next device'])}<span aria-hidden="true">→</span></button>}
            </div>
          )}
        </div>
        <aside className="help-column">
          <section className="side-card rules-card">
            <div className="side-card-head">
              <h2>{local(language, ['设备说明', 'Device manual'])}</h2>
            </div>
            <ol className="rule-list">
              {level.rulebook.map((rule) => <li key={rule[0]}>{local(language, rule)}</li>)}
            </ol>
          </section>
          <HintPanel language={language} level={level} completion={completion} apply={assist} />
        </aside>
      </div>
    </div>
  )
}

export interface GameProps {
  language: Language
  level: LevelCopy
  finish: (completion: Completion) => void
  next?: () => void
}
