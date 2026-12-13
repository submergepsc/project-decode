import { useState } from 'react'
import type { Device, PanelProps } from '../device'
import {
  cacheAccesses, cacheDraft, cacheInitial, cachePages, cacheSolution, checkCache,
  checkKnight, checkMemory, checkSudoku, knightInitial, knightIssue, knightName,
  knightPath, knightRelays, knightSolution, knightTarget, longestRun, memoryBlocks,
  memoryInitial, memorySlots, memorySolution, moveBlock, readMemory, sudokuDraft,
  sudokuInitial, sudokuSolution, xorSensors,
} from './rules'
import './style.css'

type Pair = readonly [zh: string, en: string]
type Language = PanelProps['lang']
function text(lang: Language, pair: Pair) { return pair[lang === 'zh' ? 0 : 1] }
const padAddress = (address: number) => String(address).padStart(2, '0')
const binary = ['00', '01', '10', '11'] as const
const bits = (value: string) => binary[Number(value)] ?? '—'

function SudokuPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const board = sudokuDraft(draft)
  const [brush, setBrush] = useState('0')
  const replace = (index: number, value: string) => {
    if (!disabled && board[index] !== value) setDraft(board.slice(0, index) + value + board.slice(index + 1))
  }
  const sensor = (index: number) => index === xorSensors[0] ? 'α' : index === xorSensors[1] ? 'β' : null
  const alpha = board[xorSensors[0]]!
  const beta = board[xorSensors[1]]!
  const output = alpha === '.' || beta === '.' ? '—' : bits(String(Number(alpha) ^ Number(beta)))
  return (
    <div className="circuit-panel circuit-sudoku">
      <div className="circuit-display">
        <div className="circuit-caption"><span>FG–05 / GRID</span><span>4 × 4</span></div>
        <div className="circuit-sudoku-grid" role="group" aria-label={text(lang, ['二进制数独', 'Binary Sudoku'])}>
          {[...board].map((value, index) => {
            const fixed = sudokuInitial[index] !== '.'
            const region = (Math.floor(index / 8) + Math.floor(index % 4 / 2)) % 2
            const label = String.fromCharCode(65 + index % 4) + (1 + Math.floor(index / 4))
            return (
              <button key={index} type="button" data-sudoku-cell={index} data-fixed={fixed}
                data-shade={region} data-sensor={sensor(index) ?? ''} disabled={disabled || fixed}
                aria-label={[label, sensor(index), value === '.' ? text(lang, ['空', 'blank']) : bits(value)].filter(Boolean).join(' · ')}
                onClick={() => replace(index, brush)}
                onKeyDown={event => {
                  const key = event.key
                  if (/^[0-3]$/.test(key) || key === 'Delete' || key === 'Backspace') {
                    event.preventDefault()
                    replace(index, /^[0-3]$/.test(key) ? key : '.')
                  }
                }}>
                <small>{label}</small>
                <strong>{bits(value)}</strong>
                {sensor(index) && <em>{sensor(index)}</em>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="circuit-display">
        <div className="circuit-caption"><span>INPUT / BITS</span></div>
        <p>{text(lang, ['先选读数，再点未锁定的格子。', 'Select a reading, then paint an unlocked tile.'])}</p>
        <div className="circuit-choices" role="group" aria-label={text(lang, ['读数工具', 'Reading tools'])}>
          {['0', '1', '2', '3', '.'].map(value =>
            <button key={value} type="button" data-sudoku-paint={value} aria-pressed={brush === value}
              disabled={disabled} onClick={() => setBrush(value)}>
              {value === '.' ? text(lang, ['清除', 'Erase']) : bits(value)}
            </button>)}
        </div>
        <div className="circuit-calc" aria-live="polite">
          <span><small>α ⊕ β</small><strong>{output}</strong></span>
          <span><small>{text(lang, ['目标', 'TARGET'])}</small><strong>01</strong></span>
        </div>
      </div>
    </div>
  )
}

function MemoryPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [selected, select] = useState('')
  const [issue, setIssue] = useState<{ draft: string; pair: Pair } | null>(null)
  const slots = memorySlots(draft)
  function relocate(to: number) {
    if (!selected) {
      setIssue({ draft, pair: ['先选择一个可移动区块。', 'Select a movable block first.'] })
      return
    }
    const moved = moveBlock(slots, selected, to)
    if (!moved.ok) { setIssue({ draft, pair: moved.message }); return }
    const base = readMemory(draft).ok ? draft : ''
    const next = base + (base ? ';' : '') + selected + ':' + to
    if (!readMemory(next).ok) { setIssue({ draft, pair: ['日志已满，请撤销或重置。', 'The log is full. Undo or reset to continue.'] }); return }
    setIssue(null)
    setDraft(next)
  }
  return (
    <div className="circuit-panel circuit-display">
      <div className="circuit-caption"><span>HEAP / 00—11</span>
        <strong>{text(lang, ['最长连续空闲', 'LONGEST FREE RUN'])} <b>{longestRun(slots)} / 4</b></strong></div>
      <div className="circuit-choices" role="group" aria-label={text(lang, ['选择内存区块', 'Select memory block'])}>
        {memoryBlocks.map(block =>
          <button key={block.id} type="button" data-memory-block={block.id}
            disabled={disabled || block.locked} aria-pressed={selected === block.id}
            onClick={() => { select(block.id); setIssue(null) }}>
            <strong>{block.id}</strong> <small>{block.locked ? text(lang, ['锁定', 'Locked']) : block.length + '×'}</small>
          </button>)}
      </div>
      <div className="circuit-memory-grid" role="group" aria-label={text(lang, ['内存地址', 'Memory addresses'])}>
        {slots.map((slot, index) =>
          <button key={index} type="button" data-memory-slot={index} data-block={slot?.id ?? ''}
            disabled={disabled} onClick={() => relocate(index)}
            aria-label={padAddress(index) + ' · ' + (slot?.id ?? text(lang, ['空闲', 'Free']))}>
            <small>{padAddress(index)}</small><strong>{slot?.id ?? '·'}</strong>
          </button>)}
      </div>
      <p role="status">{issue?.draft === draft ? text(lang, issue.pair) : text(lang,
        ['从地址 00 到 11 依次排列，05 与 06 相邻。选中区块后，点击目标起始地址。', 'Addresses run from 00 to 11. The banks continue from 05 to 06. Choose a block and click the target start address.'])}</p>
    </div>
  )
}

function CachePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [marks, order] = cacheDraft(draft)
  const [slot, choose] = useState(0)
  function change(index: number, value: string) {
    const next = [...marks]
    next[index] = marks[index] === value ? '.' : value
    setDraft(next.join('') + '|' + order)
  }
  function place(page: string) {
    const next = [...order]
    const previous = next[1 - slot]
    next[slot] = page
    if (page === previous) next[1 - slot] = '.'
    if (next.join('') !== order) setDraft(marks + '|' + next.join(''))
    if (next[1 - slot] === '.') choose(1 - slot)
  }
  return (
    <div className="circuit-panel circuit-display circuit-cache">
      <div className="circuit-caption"><span>LRU / ACCESS LOG</span>
        <strong>{text(lang, ['已标记', 'MARKED'])} <b>{[...marks].filter(mark => mark !== '.').length} / 8</b></strong></div>
      <div className="circuit-cache-grid" role="group" aria-label={text(lang, ['访问顺序', 'Access sequence'])}>
        {cacheAccesses.map((page, index) =>
          <div className="circuit-cache-frame" key={index}>
            <small>#{index + 1}</small><strong>{page}</strong>
            <div className="circuit-cache-marks">
              {['0', '1'].map(mark =>
                <button type="button" key={mark} data-cache-event={index} data-cache-mark={mark}
                  aria-pressed={marks[index] === mark} disabled={disabled}
                  aria-label={'#' + (index + 1) + ' ' + text(lang, mark === '1' ? ['命中', 'Hit'] : ['未命中', 'Miss'])}
                  onClick={() => change(index, mark)}>
                  {text(lang, mark === '1' ? ['命中', 'Hit'] : ['未中', 'Miss'])}
                </button>)}
            </div>
          </div>)}
      </div>
      <div className="circuit-cache-resident">
        <div className="circuit-choices" role="group" aria-label={text(lang, ['最终缓存槽位', 'Final cache slots'])}>
          {[0, 1].map(index => <button key={index} type="button" data-cache-select={index}
            aria-pressed={slot === index} disabled={disabled} onClick={() => choose(index)}>
            <small>{text(lang, index === 0 ? ['最旧', 'Oldest'] : ['最新', 'Newest'])}</small> <strong>{order[index] === '.' ? '—' : order[index]}</strong>
          </button>)}
        </div>
        <div className="circuit-choices" role="group" aria-label={text(lang, ['选页写入槽位', 'Pick a page for the selected slot'])}>
          {cachePages.map(page => <button key={page} data-cache-page={page} type="button"
            aria-label={text(lang, ['写入页 ', 'Write page ']) + page}
            disabled={disabled} onClick={() => place(page)}>{page}</button>)}
        </div>
      </div>
    </div>
  )
}

function KnightPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const path = knightPath(draft)
  const [issue, setIssue] = useState<{ draft: string; pair: Pair } | null>(null)
  function go(index: number) {
    const pair = knightIssue(path, index)
    if (pair) { setIssue({ draft, pair }); return }
    setIssue(null)
    setDraft([...path, index].join(','))
  }
  const trace = path.map(cell => (cell % 5 + 0.5) + ',' + (Math.floor(cell / 5) + 0.5)).join(' ')
  return (
    <div className="circuit-panel circuit-knight">
      <div className="circuit-display">
        <div className="circuit-caption"><span>Q–LINK / GRID</span><strong><b>{path.length - 1} / 4</b></strong></div>
        <div className="circuit-knight-grid" role="group" aria-label={text(lang, ['骑士通信网格', 'Knight relay grid'])}>
          {Array.from({ length: 25 }, (_, index) => {
            const step = path.indexOf(index)
            const marked = index === 0 ? 'S' : index === knightTarget ? 'RX' : index === knightRelays[0] ? 'α' : index === knightRelays[1] ? 'β' : ''
            const coord = knightName(index)
            return <button key={index} type="button" data-knight-cell={index} data-mark={marked} disabled={disabled}
              data-visited={step >= 0} data-current={index === path.at(-1)} aria-label={[coord, marked, step >= 0 ? '#' + step : ''].filter(Boolean).join(' · ')}
              onClick={() => go(index)}><small>{coord}</small><strong>{marked || (step >= 0 ? step : '·')}</strong></button>
          })}
          <svg aria-hidden="true" className="circuit-trace" viewBox="0 0 5 5" preserveAspectRatio="none"><polyline points={trace} /></svg>
        </div>
      </div>
      <div className="circuit-display circuit-knight-log">
        <div className="circuit-caption"><span>RELAY / LOG</span><span>TX › α › β › RX</span></div>
        <div className="circuit-signal-chain">
          {knightRelays.map((relay, i) =>
            <span key={relay} data-active={path.includes(relay)}>
              <strong>{i === 0 ? 'α' : 'β'} / {knightName(relay)}</strong>
              <small>{text(lang, path.includes(relay) ? ['已激活', 'Active'] : ['待激活', 'Waiting'])}</small>
            </span>)}
        </div>
        <code>{path.map(knightName).join(' › ')}</code>
        <p role="status">{issue?.draft === draft ? text(lang, issue.pair) : text(lang, ['在网格上点选下一跳。', 'Select the next hop on the grid.'])}</p>
      </div>
    </div>
  )
}

export const devices: Device[] = [
  {
    id: 'P05', title: ['二进制数独', 'Binary Sudoku'], difficulty: 'D2',
    goal: ['恢复四个传感器分区，令 α ⊕ β = 01。', 'Restore the four sensor sectors and make α ⊕ β = 01.'],
    rules: [
      ['每行、每列、每个 2×2 区块都须各含一次 00、01、10、11。', 'Each row, column, and 2×2 box must contain 00, 01, 10, and 11 once.'],
      ['异或按位运算：相同为 0，不同为 1。带标记的 C2（α）和 A3（β）读数异或应为 01。', 'XOR compares each bit: matching bits give 0, differing ones give 1. C2 (α) XOR A3 (β) must be 01.'],
    ],
    hints: [
      ['从已有三格的最后一行开始。', 'Start with the bottom row, which already has three readings.'],
      ['A4 缺的是 11。注意同一宫的 A3、B3。', 'A4 is missing 11. Look at A3 and B3 in the same box.'],
      ['C3 只能是 11；它与 C4、D3、D4 各不同。', 'C3 can only be 11: it differs from C4, D3, and D4.'],
      ['α ⊕ β = 01 表示两格第一位相同，第二位不同。', 'α ⊕ β = 01 means same first bit, opposite second bits.'],
      ['β 只能是 00 或 01；β 为 00 会让 C2 与 D2 都为 01，因此 A3 为 01、C2 为 00。', 'β is 00 or 01. If β were 00, C2 and D2 would both be 01. So A3 is 01 and C2 is 00.'],
      ['各行：00 01 10 11 / 10 11 00 01 / 01 00 11 10 / 11 10 01 00。', 'Rows: 00 01 10 11 / 10 11 00 01 / 01 00 11 10 / 11 10 01 00.'],
    ],
    archive: ['传感器校准日志：首尾两个分区的 XOR 读数始终一致。', 'Sensor log: the first and last sectors report consistent XOR readings.'],
    initial: sudokuInitial, solution: sudokuSolution, check: checkSudoku, Panel: SudokuPanel,
  },
  {
    id: 'P06', title: ['内存碎片', 'Heap Fragments'], difficulty: 'D2',
    goal: ['为离线记录仪腾出至少 4 个连续地址。', 'Free at least four contiguous addresses for the offline recorder.'],
    rules: [
      ['SYS 与 I/O 是锁定区；A、B、C 可整体搬移，大小保持不变。', 'SYS and I/O are locked. Move A, B, or C as complete blocks of fixed size.'],
      ['目标区必须已连续空闲，不能覆盖当前占用区。行尾与下一行行首相邻。', 'The full destination must already be free; do not overlap occupied addresses. The address strip wraps across the two rows.'],
    ],
    hints: [
      ['总空闲格足够，缺的是一段连续地址。', 'There is enough free memory in total, but it is fragmented.'],
      ['锁定区不能移动。先找锁定点之间或右侧的有效范围。', 'Locked blocks never move. Look between the pins or to their right.'],
      ['地址 07 的 B 只占一格，较容易搬走。', 'B at address 07 is a single cell and easier to move.'],
      ['若腾空地址 07，06–08 就会变成一段连续空闲区。', 'Freeing 07 creates a contiguous free span at 06–08.'],
      ['将 B 移到地址 01，再考虑把 C 向左挪。', 'Put B at 01, then consider relocating C to the left.'],
      ['B → 01，C → 06。08–11 将连续空闲。', 'Move B to 01, then C to 06. Addresses 08–11 will be free.'],
    ],
    archive: ['记录仪获得了一个四格连续缓冲区，可以安全记录下一帧。', 'The recorder now has a four-cell buffer for the next frame.'],
    initial: memoryInitial, solution: memorySolution, check: checkMemory, Panel: MemoryPanel,
  },
  {
    id: 'P07', title: ['缓存列车', 'Cache Dispatch'], difficulty: 'D1',
    goal: ['重建八次访问的命中记录，并按从旧到新的顺序恢复两页缓存。', 'Rebuild the hit log for eight requests, then restore the two resident pages oldest first.'],
    rules: [
      ['缓存最初为空，最多存两页。访问时已在缓存中为命中，否则为未命中。', 'The cache starts empty and holds at most two pages. An access is a hit only if the page is already resident.'],
      ['每次访问后，该页成为最新。未命中且两槽已满时，先逐出最久未被访问的页。', 'Every access makes that page newest. On a miss when both slots are full, evict the least recently used page first.'],
    ],
    hints: [
      ['从左到右处理日志，同一页可再次访问。', 'Process the log from left to right. Pages can reappear.'],
      ['首两次访问均未命中；此时最旧的是 A。', 'The first two requests both miss. At that point A is oldest.'],
      ['第 3 次访问 A 命中并将它推至最新，B 成为最旧。', 'Request 3 hits A, making A newest and B oldest.'],
      ['第 4 次的 C 未命中，逐出 B；第 5 次回到 B 又未命中。', 'Request 4 misses on C and evicts B; returning to B on request 5 misses again.'],
      ['第 6 次 C 命中；第 7 次 D 未命中并逐出 B；第 8 次 C 命中。', 'Request 6 hits C; request 7 misses on D and evicts B; request 8 hits C.'],
      ['命中 3、6、8；最终从旧到新是 D、C。', 'Hits are 3, 6, and 8. The final order is D, C.'],
    ],
    archive: ['调度重建：三次命中；最后更新的是页面 C。', 'Dispatch restored: three hits, with page C updated most recently.'],
    initial: cacheInitial, solution: cacheSolution, check: checkCache, Panel: CachePanel,
  },
  {
    id: 'P09', title: ['骑士通信', 'Knight Relay'], difficulty: 'D2',
    goal: ['从 A1 出发，按顺序激活 α、β，四步抵达 E5。', 'Leave A1, activate α and β in order, and reach E5 in four moves.'],
    rules: [
      ['每步按马步走：横移两格竖移一格，或横移一格竖移两格。', 'Each jump is a knight move: two across and one up or down, or one across and two up or down.'],
      ['先落在 C2（α），再落在 D3（β）；同一格不能重访。必须恰好四步。', 'Land on C2 (α) before D3 (β). Do not revisit a tile. Use exactly four jumps.'],
    ],
    hints: [
      ['距离靠近不代表可达。分别数横向和纵向位移。', 'A nearby square is not necessarily reachable. Count horizontal and vertical offsets separately.'],
      ['A1 到 C2 恰好横二竖一，可以直接激活 α。', 'A1 to C2 is two across and one down. Activate α first.'],
      ['从终点逆推：D3 到 E5 是合法的一跳。', 'Work back from the target: D3 to E5 is one valid move.'],
      ['C2 与 D3 之间要经过一个同时能连两端的节点。', 'Find a single intermediate square that is a knight move from both C2 and D3.'],
      ['从 C2 向右二、向上一，可到 E1；E1 又能到 D3。', 'From C2, two right and one up takes you to E1. E1 can then reach D3.'],
      ['一条合法路径：A1 → C2 → E1 → D3 → E5。', 'One valid route: A1 → C2 → E1 → D3 → E5.'],
    ],
    archive: ['备用无线电路径已恢复，双中继能在四跳内连接 E5。', 'Backup radio restored: both relays can reach E5 in four jumps.'],
    initial: knightInitial, solution: knightSolution, check: checkKnight, Panel: KnightPanel,
  },
]
