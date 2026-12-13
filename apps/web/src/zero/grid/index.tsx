import { useState } from 'react'
import type { Device, PanelProps } from '../../campaign/device'
import {
  affected, clueMatches, columns, emptyPlan, loomRule, reachableBoard, readLoom, rows, size,
} from './rules'
import type { ClueState } from './rules'
import './style.css'

type Lang = PanelProps['lang']
const tr = (lang: Lang, zh: string, en: string) => lang === 'zh' ? zh : en
const letter = (index: number) => String.fromCharCode(65+index)
const cellName = (index: number) => letter(index%size)+(Math.floor(index/size)+1)
const edit = (source: string,index: number,value: string) => source.slice(0,index)+value+source.slice(index+1)
const start = readLoom(loomRule.initial)!
const marks = { open: '·', match: '✓', mismatch: '!' }
const panelHelp = {
  open: ['未确定','open'], match: ['游程一致','runs match'], mismatch: ['游程不符','runs differ'],
} as const

function inkName(lang: Lang,value: string) {
  return value==='1' ? tr(lang,'黑','black') : value==='0' ? tr(lang,'白','white') : tr(lang,'未定','unknown')
}

function Clue({ lang,name,clue,status }: { lang:Lang; name:string; clue:readonly number[]; status:ClueState }) {
  return <span className="loom-clue" data-match={status} aria-label={name+' · '+clue.join(', ')+' · '+panelHelp[status][lang==='zh'?0:1]}>
    <b>{name}</b><code>{clue.join('·')}</code><small aria-hidden="true">{marks[status]}</small>
  </span>
}

function Loom({ lang,draft,setDraft,disabled }: PanelProps) {
  const state = readLoom(draft) ?? start
  const [mode,chooseMode] = useState<'board'|'plan'>('board')
  const [hover,preview] = useState<number|null>(null)
  const planning = mode==='plan'
  const current = planning ? state.notes : state.board
  const match = clueMatches(current)
  const armed = new Set(hover===null || planning ? [] : affected(hover))
  const verifiedPlan = !state.notes.includes('?') && reachableBoard(state.notes)
  const planComplete = !state.notes.includes('?')
  const allCorrect = (value: ReturnType<typeof clueMatches>) =>
    [...value.rows,...value.columns].every(line=>line==='match')
  const planClues = allCorrect(clueMatches(state.notes))
  const matched = [...match.rows,...match.columns].filter(line=>line==='match').length
  const change = (i: number) => {
    if (planning) {
      const prior = state.notes[i]
      const next = prior==='?'?'1':prior==='1'?'0':'?'
      setDraft(state.presses+'|'+edit(state.notes,i,next))
    } else setDraft(edit(state.presses,i,state.presses[i]==='1'?'0':'1')+'|'+state.notes)
  }
  return <section className="loom-panel" data-loom-board={state.board} aria-label={tr(lang,'翻转数织仪','Nonogram flip loom')}>
    <header className="loom-heading"><strong>P37 · {tr(lang,'翻转数织','FLIP LOOM')}</strong>
      <span>{tr(lang,'游程吻合','MATCHING CLUES')} {matched} / 10</span>
    </header>
    <div className="loom-layout">
      <div className="loom-main">
        <div className="loom-buttons">
          <button type="button" className="loom-toggle" data-loom-mode="board" aria-pressed={!planning}
            onClick={()=>chooseMode('board')}>{tr(lang,'实际翻转盘','Live board')}</button>
          <button type="button" className="loom-toggle" data-loom-mode="plan" aria-pressed={planning}
            onClick={()=>chooseMode('plan')}>{tr(lang,'目标草图','Target sketch')}</button>
        </div>
        <div className="loom-grid" aria-label={planning?tr(lang,'可标记的目标草图','Editable target sketch'):tr(lang,'可十字翻转的实际盘','Live cross-flip board')}>
          <span className="loom-cross" aria-hidden="true">×</span>
          {columns.map((clue,c)=><Clue key={c} lang={lang} name={letter(c)} clue={clue} status={match.columns[c]??'open'}/>)}
          {rows.map((clue,r)=><div className="loom-row" key={r}>
            <Clue lang={lang} name={String(r+1)} clue={clue} status={match.rows[r]??'open'}/>
            {Array.from({length:size},(_,c)=>{
              const i=r*size+c
              const value=current[i]??'?'
              const diff = !planning && verifiedPlan && planClues && current[i]!==state.notes[i]
              return <button type="button" className="loom-cell" key={i}
                data-loom-press={!planning?i:undefined} data-loom-note={planning?i:undefined}
                data-loom-value={value} data-impact={armed.has(i)} data-deviation={diff}
                aria-label={cellName(i)+' · '+inkName(lang,value)+(diff?tr(lang,' · 与草图不同',' · differs from sketch'):'')}
                disabled={disabled}
                onPointerEnter={()=>preview(i)} onPointerLeave={()=>preview(null)}
                onFocus={()=>preview(i)} onBlur={()=>preview(null)}
                onClick={()=>change(i)}>
                {value==='1'?'●':value==='0'?'○':'?'}
              </button>
            })}
          </div>)}
        </div>
      </div>
      <aside className="loom-notes">
        <h3>{tr(lang,'目标校准','Pattern calibration')}</h3>
        <p>{tr(lang,'行从左到右、列从上到下。数字是连续黑格段的长度；相邻黑段至少隔一格白。','Read rows left to right and columns top to bottom. Digits give black runs, with at least one white cell between runs.')}</p>
        <dl>
          <div><dt>{tr(lang,'实际盘','Live board')}</dt><dd>{tr(lang,'点击一格，翻转本格与四个正交邻格。','Click to flip that cell and its orthogonal neighbors.')}</dd></div>
          <div><dt>{tr(lang,'目标草图','Target sketch')}</dt><dd>{tr(lang,'点格子在未知、黑、白之间切换。草图不替代真正的翻转。','Cycle unknown, black, and white. Sketches do not move real tiles.')}</dd></div>
        </dl>
        <div className="loom-diagnostic" data-loom-plan-status={!planComplete?'incomplete':!planClues?'clues':verifiedPlan?'reachable':'unreachable'} role="status">
          {!planComplete ? tr(lang,'可选：填完整张草图，检验它的游程和可达性。','Optional: finish the sketch to check its runs and reachability.')
            : !planClues ? tr(lang,'草图还未满足全部游程。','The sketch does not match every run.')
              : verifiedPlan ? tr(lang,'草图可达。切到实际盘，虚线框是待修正的格。','This sketch is reachable. Dotted edges on the live board mark cells that differ.')
                : tr(lang,'游程虽然全对，但此草图不能从初态经十字翻转得到。','All runs match, but cross flips cannot reach this sketch from the initial board.')}
        </div>
        {planning && !disabled && state.notes!==emptyPlan && <button type="button" className="loom-toggle" data-loom-clear-plan
          onClick={()=>setDraft(state.presses+'|'+emptyPlan)}>{tr(lang,'清空草图','Clear sketch')}</button>}
      </aside>
    </div>
  </section>
}

export const gridDevices: readonly Device[] = [
  {
    id: 'P37', difficulty: 'D6', title: ['翻转数织','Nonogram Flip Loom'], ...loomRule, Panel: Loom,
    goal: ['让真实面板同时符合所有行列的黑格游程。只接受从初始盘通过合法翻转得到的结果。','Match every row and column run on the live board. The final pattern must be reachable from the opening state by legal flips.'],
    rules: [
      ['1 为黑，0 为白。线索中的数字依次表示连续黑格段的长度，不是黑格总数。','1 is black, 0 is white. Clue digits list the consecutive runs of black cells; they are not totals.'],
      ['每次翻转本格及上、下、左、右四邻。边缘不环绕，不翻转对角。两次相同操作互相抵消。','A click flips its tile and the four orthogonal neighbors. Edges do not wrap and diagonals are unchanged. Repeating the same click twice cancels it.'],
      ['用草图试排任意目标图案，或直接操作。草图只有参考作用，按验证时永远检查实际翻转盘。','Draft any target using the sketch or work directly. The sketch is only a reference: verification always checks the live board.'],
    ],
    hints: [
      ['两组 1·1 中间必须隔白。第 5 行是一段两个相连的黑格。','Separate each 1·1 clue by at least one white cell. Row 5 has exactly one linked pair.'],
      ['D 列 2·1 比较紧：五格内只有三种排法。结合只有一个黑格的第 3 行，先排定这一列。','Column D has 2·1: only three placements fit in five cells. Combine this with row 3, which has just one black tile.'],
      ['满足游程的草图也可能不可达。先用草图验证一个候选，再动实际盘。','A sketch can satisfy the runs and still be unreachable. Verify a candidate sketch first.'],
      ['一种可达目标按行是 01001 / 10010 / 00010 / 10001 / 00110。','One reachable target, row by row, is 01001 / 10010 / 00010 / 10001 / 00110.'],
      ['按固定目标追差分：第一行有最多 32 种按法。选定一种后，从上往下按下方对应格来消除上一行的差异，最后核对底行。','Chase differences toward a fixed target. Try a top-row press pattern (at most 32). Work down by pressing below each mismatch, then check the bottom row.'],
      ['从初始盘各按一次 E1、B2、E2、A4、B4、C4，任意顺序，得到上述可达目标。','From the opening board, press E1, B2, E2, A4, B4, and C4 once each, in any order.'],
    ],
    archive: ['游程与可达性同时成立。数织矩阵已稳定。','Runs and reachability both verified. The loom matrix is stable.'],
  },
]
