import { useState } from 'react'
import type { Device, PanelProps, Pair, Language } from './device'
import { levels, issueText } from '../../../../prototype/src/copy'
import {
  appendMove, checkBoard, checkPath, countOnes, createEditor, cycleCell, decodeParity,
  encodePath, inspectRegister, lightsOut, parseLightsContent, parseParityContent, parseProtocolContent,
  pressLight, restoreParity, runEditor, sampleLine, selectedLine, solveLights, solveProtocol,
} from '../../../../prototype/src/rules'
import type { Bit, Cell, Coord, Issue } from '../../../../prototype/src/rules'
import { fillForcedCells } from '../../../../prototype/src/protocol-deduction'
import p01 from '../../../../fixtures/P01.json'
import p02 from '../../../../fixtures/P02.json'
import p03 from '../../../../fixtures/P03.json'
import './intake.css'

const parity = parseParityContent(p01)
const protocol = parseProtocolContent(p02)
const lamps = parseLightsContent(p03)
const failure = (code: Issue): Pair => [issueText('zh', code), issueText('en', code)]
const coord = (i: number, width: number) => String.fromCharCode(65 + i % width) + (Math.floor(i / width) + 1)
const bits = (values: readonly Cell[]) => values.map(v => v ?? '?').join('')
const cells = (value: string) => Array.from(value, ch => ch === '?' ? null : ch === '1' ? 1 : 0)
const initial = bits(parity.clues)
const repaired = bits(restoreParity(parity.clues))

function Grid({ value, edit, lang, locked }: {
  value: string; edit: (next: string) => void; lang: Language; locked: boolean
}) {
  const board = cells(value)
  const size = value.length === 64 ? 8 : 6
  const axis = Array.from({ length: size }, (_, i) => i)
  function total(n: number, vertical = false) {
    const line = sampleLine(board, size, n, vertical)
    const at = countOnes(line)
    const missing = line.filter(v => v === null).length
    const target = size === 6 ? (vertical ? protocol.columns : protocol.rows)[n] : undefined
    const bad = target === undefined ? !missing && at % 2 : at > target || at + missing < target
    return <span key={'sum' + n} className={bad ? 'in-bad' : !missing ? 'in-pass' : ''}>
      {at}{target !== undefined && '/' + target}{bad ? '!' : !missing ? '✓' : ''}
    </span>
  }
  return <div className={'in-grid in-grid-' + size}>
    <span>+</span>{axis.map(i => <span key={i}>{i === 7 ? 'P' : String.fromCharCode(65 + i)}</span>)}<span>Σ</span>
    {axis.map(r => <div className="in-row" key={r}>
      <span>{r === 7 ? 'P' : r + 1}</span>
      {axis.map(col => {
        const i = r * size + col
        const v = board[i] ?? null
        const fixed = size === 8 ? initial[i] !== '?' : i >= 32
        return <button key={i} type="button" data-cell={i} data-value={v ?? 'blank'}
          disabled={locked || fixed} aria-label={coord(i,size) + ' · ' + (v ?? (lang === 'zh' ? '空缺' : 'Blank'))}
          onClick={() => edit(value.slice(0, i) + (cycleCell(v) ?? '?') + value.slice(i + 1))}>{v ?? '·'}</button>
      })}
      {total(r)}
    </div>)}
    <span>Σ</span>{axis.map(i => total(i, true))}<span/>
  </div>
}

function readClipboard(raw: string) {
  const [matrix, ...commands] = raw.split('|')
  const value = matrix && /^[01?]{64}$/.test(matrix) ? matrix : initial
  const decoded = decodeParity(cells(value), parity.clues)
  let editor = createEditor(parity.file)
  for (const cmd of commands) {
    if (!cmd) continue
    const step = runEditor(editor, cmd, parity.file)
    if (!step.ok) return { value, decoded, editor, open: false }
    editor = step.value
  }
  return { value, decoded, editor, open: decoded.ok && commands.length > 0 }
}
function checkClipboard(raw: string) {
  const { decoded, editor, open } = readClipboard(raw)
  if (!decoded.ok) return failure(decoded.code)
  if (!open) return failure('editorKeys')
  const checked = inspectRegister(editor, parity.file)
  return checked.ok ? true as const : failure(checked.code)
}
function Clipboard({ draft, lang, setDraft, submit, disabled }: PanelProps) {
  const { value, decoded, editor, open } = readClipboard(draft)
  const [message, report] = useState<Issue | null>(null)
  const [keys, type] = useState('')
  const zh = lang === 'zh'
  if (!open || !decoded.ok) return <div className="in-box">
    <Grid value={value} lang={lang} locked={disabled} edit={next => { report(null); setDraft(next) }} />
    <div className="in-inline">
      <span>{message ? issueText(lang,message) : zh ? 'Σ 为 1 的个数' : 'Σ counts the ones'}</span>
      <button data-parity-check className="dc-action" disabled={disabled} onClick={() => {
        if (!decoded.ok) return report(decoded.code)
        report(null)
        setDraft(value + '|')
      }}>{zh ? '校验矩阵' : 'Check matrix'}</button>
    </div>
  </div>
  return <div className="in-box">
    <div className="in-file"><strong>INTAKE.LOG</strong> &nbsp; / &nbsp; VIM
      {parity.file.map((line,i) => <div key={i} data-selected={selectedLine(editor,i)}>
        {editor.cursor === i ? '▸ ' : '  '}{i + 1} &nbsp;{line}
      </div>)}
    </div>
    <p>{zh ? '恢复指令' : 'Recovered keys'}　<code>{decoded.value}</code></p>
    <p>gg · {zh ? '首行' : 'First'}　 G · {zh ? '末行' : 'Last'}　 V · {zh ? '选行' : 'Select'}　 y · {zh ? '复制' : 'Yank'}　 "+y · {zh ? '复制至 +' : 'Yank to +'}</p>
    {!disabled && <form className="in-inline" onSubmit={event => {
      event.preventDefault()
      const result = runEditor(editor, keys, parity.file)
      if (!result.ok) return report(result.code)
      const next = draft + '|' + keys
      const check = inspectRegister(result.value, parity.file)
      type('')
      if (check.ok) { report(null); submit(next) }
      else { report(result.value.unnamed ? check.code : null); setDraft(next) }
    }}>
      <button type="button" className="dc-plain" data-load-keys onClick={() => type(decoded.value)}>{zh ? '载入恢复指令' : 'Load recovered keys'}</button>
      <input id="editor-keys" aria-label={zh ? '终端按键' : 'Terminal keys'} maxLength={96} value={keys} autoComplete="off" onChange={e => type(e.target.value)} />
      <button type="submit" className="dc-action">{zh ? '执行' : 'Run'}</button>
    </form>}
    <p role="status" className={message ? 'in-bad' : ''}>{message ? issueText(lang,message) : inspectRegister(editor, parity.file).ok
      ? (zh ? '已取回完整入口档案' : 'Full record recovered')
      : (zh ? '将全文复制到虚拟 + 寄存器。' : 'Copy every line into the virtual + register.')}</p>
  </div>
}

const emptyProtocol = '?'.repeat(32) + '0000'
const protocolStart = 'm|' + emptyProtocol + '|4'
function readProtocol(raw: string) {
  const [view,matrix,route] = raw.split('|')
  const value = matrix && /^[?01]{32}0000$/.test(matrix) ? matrix : emptyProtocol
  const path = route && /^4[0-8]{0,5}$/.test(route) ? Array.from(route, n => [Math.floor(+n/3),+n%3] as Coord) : [protocol.start]
  return { matrixMode: view !== 'r', value, path }
}
function routeText(path: readonly Coord[]) { return path.map(([r,c]) => r*3+c).join('') }
function validateProtocol(raw: string) {
  const { matrixMode, value, path } = readProtocol(raw)
  return matrixMode ? checkBoard(cells(value),protocol) : checkPath(path,protocol)
}
function solvedProtocol(raw: string) {
  const r = validateProtocol(raw)
  return r.ok ? raw[0] + '|' + bits(r.value.board) + '|' + routeText(r.value.path) : raw
}
function Protocol({ draft, setDraft, lang, disabled }: PanelProps) {
  const { matrixMode, value, path } = readProtocol(draft)
  const zh = lang === 'zh'
  const [info, show] = useState<Pair | null>(null)
  const route = routeText(path)
  const preview = encodePath(path,protocol)
  const result = validateProtocol(draft)
  const [view, switchView] = useState<boolean>()
  const matrixNow = disabled && view !== undefined ? view : matrixMode
  function toggle(mode: boolean) {
    show(null)
    if (disabled) switchView(mode)
    else setDraft((mode ? 'm' : 'r') + '|' + value + '|' + route)
  }
  return <div className="in-box">
    <div className="in-inline">
      <button className="dc-plain" aria-pressed={matrixNow} onClick={() => toggle(true)}>{zh ? '矩阵' : 'Matrix'}</button>
      <button className="dc-plain" aria-pressed={!matrixNow} onClick={() => toggle(false)}>{zh ? '路径' : 'Route'}</button>
      {matrixNow && !disabled && <button className="dc-plain" data-fill onClick={() => {
        const deduced = fillForcedCells(cells(value),protocol.rows,protocol.columns)
        if (!deduced.ok) return show(failure('counts'))
        show(['本轮填入 ' + deduced.count + ' 格。', 'Filled ' + deduced.count + ' cells.'])
        setDraft('m|' + bits(deduced.cells) + '|' + route)
      }}>{zh ? '填入确定格' : 'Fill forced cells'}</button>}
      {disabled && result.ok && <code>{result.value.frame}</code>}
    </div>
    {matrixNow ? <Grid lang={lang} locked={disabled} value={value} edit={next => { show(null); setDraft('m|' + next + '|' + route) }} /> : <>
      <div className="in-nine">{Array.from({length:9},(_,i) =>
        <button key={i} disabled={disabled} data-route-index={i} aria-pressed={String(i) === route.at(-1)}
          onClick={() => {
            const next = appendMove(path,[Math.floor(i/3),i%3])
            if (!next.ok) return show(failure(next.code))
            show(null)
            setDraft('r|' + value + '|' + routeText(next.value))
          }}>
          {coord(i,3)}{i === 4 ? ' ◎' : i === 7 ? ' ⚑' : ''}
          <b>{Array.from(route).flatMap((d,j) => +d === i ? [j] : []).join('·')}</b>
        </button>)}</div>
      <code>{Array.from(route, i => coord(+i,3)).join(' → ')}　{route.length - 1}/5</code>
      {preview.ok && <div className="in-totals">{[protocol.rows,protocol.columns].map((line,i) =>
        <p key={i}>{i ? (zh ? '列' : 'Cols') : (zh ? '行' : 'Rows')}　{line.map((n,j) => countOnes(sampleLine(preview.value,6,j,!!i)) + '/' + n).join(' · ')}</p>)}</div>}
    </>}
    <p role="status">{info ? info[zh ? 0 : 1] : matrixNow ? (zh ? 'Σ 当前黑格 / 目标' : 'Σ black cells / target') : (zh ? '从 B2 到 B3' : 'Travel from B2 to B3')}</p>
  </div>
}
const protocolSolution = solveProtocol(protocol)
if (!protocolSolution) throw new Error('Invalid P02')
function readLights(raw: string) {
  const moves = /^[0-8]*$/.test(raw) ? raw : ''
  return Array.from(moves).reduce<readonly Bit[]>((board,n) => pressLight(board,+n),lamps)
}
function Lights({ draft, lang, setDraft, submit, disabled }: PanelProps) {
  const state = readLights(draft)
  const zh = lang === 'zh'
  return <div className="in-box">
    <p>{zh ? '操作次数' : 'Presses'}　{draft.length}　 / 　{countOnes(state)} {zh ? '盏亮灯' : 'lights on'}</p>
    <div className="in-nine in-lamps">{state.map((v,i) =>
      <button key={i} disabled={disabled} data-light-index={i} data-on={!!v} onClick={() => {
        if (lightsOut(pressLight(state,i))) submit(draft+i)
        else setDraft(draft+i)
      }}>{coord(i,3)}<i/>{v ? (zh ? '亮' : 'On') : (zh ? '灭' : 'Off')}</button>)}</div>
  </div>
}

const intro = levels.map(level => ({
  id: level.id, title: level.name, goal: level.description, rules: level.rulebook,
  hints: level.hints, difficulty: level.difficulty,
}))
export const devices: Device[] = [
  { ...intro[0]!, archive: ['入口 R01-ENTRY · 恢复指令 ggVG"+y', 'Channel R01-ENTRY · Recovered keys ggVG"+y'],
    initial, solution: repaired + '|' + p01.expected, Panel: Clipboard, check: checkClipboard, autoSubmit: true },
  { ...intro[1]!, archive: ['记录完整 · 路由帧 F40D941E', 'Complete route frame · F40D941E'],
    initial: protocolStart, solution: 'm|' + bits(protocolSolution.board) + '|' + routeText(protocolSolution.path),
    Panel: Protocol, solvedDraft: solvedProtocol, check: raw => {
      const result = validateProtocol(raw)
      return result.ok ? true : failure(result.code)
    } },
  { ...intro[2]!, archive: ['九盏灯全部熄灭。供电已稳定。', 'All lamps dark. Power stabilized.'],
    initial: '', solution: solveLights(lamps)!.join(''), Panel: Lights, autoSubmit: true,
    assistDraft: raw => raw + (solveLights(readLights(raw)) ?? []).join(''),
    check: raw => /^[0-8]+$/.test(raw) && lightsOut(readLights(raw)) ? true : failure('lights') },
]
