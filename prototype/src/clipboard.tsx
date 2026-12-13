import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { local } from './copy.ts'
import type { Completion } from './copy.ts'
import { parityPuzzle } from './content.ts'
import { createEditor, cycleCell, decodeParity, inspectRegister, restoreParity, runEditor, selectedLine } from './rules.ts'
import type { Cell } from './rules.ts'
import { BitBoard, LevelFrame, Notice } from './ui.tsx'
import type { Feedback, GameProps } from './ui.tsx'

export function ClipboardGame({ language, level, finish, next }: GameProps) {
  const { clues, file } = parityPuzzle
  const [board, setBoard] = useState<Cell[]>(() => [...clues])
  const [instruction, setInstruction] = useState<string | null>(null)
  const [editor, setEditor] = useState(() => createEditor(file))
  const [input, setInput] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [terminalFeedback, setTerminalFeedback] = useState<Feedback | null>(null)
  const [completion, setCompletion] = useState<Completion>()
  const inputRef = useRef<HTMLInputElement>(null)
  const remaining = board.filter((cell) => cell === null).length

  useEffect(() => {
    if (instruction && !completion) inputRef.current?.focus()
  }, [instruction, completion])

  function revise(index: number) {
    setBoard(board.map((cell, position) => position === index ? cycleCell(cell) : cell))
    setFeedback(null)
  }

  function checkMatrix() {
    const checked = decodeParity(board, clues)
    if (!checked.ok) {
      setFeedback({ issue: checked.code })
      return
    }
    setInstruction(checked.value)
    setFeedback({ message: ['校验通过，终端已解锁。', 'Parity checks passed. Terminal unlocked.'], good: true })
  }

  function runKeys(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (completion) return

    const ran = runEditor(editor, input, file)
    if (!ran.ok) {
      setTerminalFeedback({ issue: ran.code })
      return
    }
    setEditor(ran.value)
    setInput('')

    const copied = inspectRegister(ran.value, file)
    if (copied.ok) {
      setTerminalFeedback({ message: ['已从虚拟 + 寄存器取回入口档案。', 'Entry record recovered from the virtual + register.'], good: true })
      setCompletion('solved')
      finish('solved')
    } else if (ran.value.unnamed || ran.value.plus) {
      setTerminalFeedback({ issue: copied.code })
    } else {
      setTerminalFeedback({ message: ['按键已执行。观察光标和选中行。', 'Keys executed. Check the cursor and selected lines.'] })
    }
  }

  function assist() {
    const restored = restoreParity(clues)
    const checked = decodeParity(restored, clues)
    if (!checked.ok) return
    const ran = runEditor(createEditor(file), checked.value, file)
    if (!ran.ok || !inspectRegister(ran.value, file).ok) return

    setBoard(restored)
    setInstruction(checked.value)
    setEditor(ran.value)
    setInput('')
    setFeedback({ message: ['校验通过，终端已解锁。', 'Parity checks passed. Terminal unlocked.'], good: true })
    setTerminalFeedback({ message: ['已应用校验结果并取回档案。', 'Recovered the record using the parity solution.'], good: true })
    setCompletion('assisted')
    finish('assisted')
  }

  function reset() {
    setBoard([...clues])
    setInstruction(null)
    setEditor(createEditor(file))
    setInput('')
    setFeedback(null)
    setTerminalFeedback(null)
    setCompletion(undefined)
  }

  return (
    <LevelFrame {...{ language, level, completion, reset, assist, next }}>
      <section className="device-card">
        <div className="device-head">
          <div><h2>{local(language, ['损坏的数据矩阵', 'Damaged data matrix'])}</h2>
            <p>{local(language, ['恢复缺失位并检查奇偶性。', 'Restore the erased bits and check parity.'])}</p></div>
          <span className="device-chip">8 × 8</span>
        </div>
        <div className="board-area">
          <BitBoard language={language} width={8} cells={board} onEdit={revise}
            readOnly={(index) => instruction !== null || clues[index] !== null} />
        </div>
        <div className="device-actions">
          <Notice language={language} feedback={feedback}
            defaultMessage={[remaining + ' 个空缺 · Σ 为 1 的个数', remaining + ' blanks · Σ counts the 1s']} />
          {!instruction && <button className="primary" type="button" onClick={checkMatrix}>
            {local(language, ['校验矩阵', 'Check matrix'])}<span aria-hidden="true">→</span>
          </button>}
        </div>
      </section>
      {!instruction && <div className="terminal-lock">
        <span className="lock-icon" aria-hidden="true">&gt;_</span>
        <span>{local(language, ['矩阵校验后可进入虚拟终端。', 'The virtual terminal opens after parity checks pass.'])}</span>
      </div>}
      {instruction && (
        <section className="device-card terminal-card" aria-labelledby="terminal-heading">
          <div className="device-head">
            <div><h2 id="terminal-heading">{local(language, ['虚拟终端', 'Virtual terminal'])}</h2>
              <p>INTAKE.LOG</p></div>
            <span className="device-chip">VIM</span>
          </div>
          <div className="file-lines" aria-label={local(language, ['虚拟文件内容', 'Virtual file contents'])}>
            {file.map((line, index) => (
              <div key={index} className="file-line" data-cursor={editor.cursor === index} data-selected={selectedLine(editor, index)}>
                <span aria-hidden="true">{index + 1}</span><code>{line}</code>
              </div>
            ))}
          </div>
          <dl className="terminal-data">
            <div><dt>{local(language, ['恢复指令', 'Recovered keys'])}</dt><dd><code>{instruction}</code></dd></div>
            <div><dt>{local(language, ['虚拟 + 寄存器', 'Virtual + register'])}</dt>
              <dd>{editor.plus ? local(language, ['已写入', 'Written']) : local(language, ['空', 'Empty'])}</dd></div>
          </dl>
          {!completion && <form className="terminal-form" onSubmit={runKeys}>
            <label htmlFor="editor-keys">{local(language, ['终端按键', 'Terminal keys'])}</label>
            <div className="terminal-entry">
              <input id="editor-keys" ref={inputRef} autoComplete="off" spellCheck={false} maxLength={96}
                value={input} onChange={(event) => setInput(event.target.value)} />
              <button className="primary" type="submit">{local(language, ['执行', 'Run'])}</button>
            </div>
            <button className="text-action" type="button" onClick={() => {
              setInput(instruction)
              inputRef.current?.focus()
            }}>{local(language, ['载入恢复指令', 'Load recovered keys'])}</button>
          </form>}
          <dl className="key-reference">
            {([
              ['gg', ['首行', 'First line']],
              ['G', ['末行', 'Last line']],
              ['V', ['行选择', 'Line select']],
              ['y', ['复制到默认寄存器', 'Yank to default register']],
              ['"+y', ['复制到 + 寄存器', 'Yank to + register']],
            ] as const).map(([key, description]) =>
              <div key={key}><dt><kbd>{key}</kbd></dt><dd>{local(language, description)}</dd></div>)}
          </dl>
          <div className="device-actions">
            <Notice language={language} feedback={terminalFeedback}
              defaultMessage={['将全文复制到虚拟 + 寄存器。', 'Copy the complete record into the virtual + register.']} />
          </div>
        </section>
      )}
    </LevelFrame>
  )
}
