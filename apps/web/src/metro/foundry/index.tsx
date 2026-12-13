import { useState } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device'
import type { Job, Lane, Result } from './rules'
import {
  address, cargo, checkHeap, checkLine, checkStack, dockOrders, emptyHeap, emptyLine, emptyStack,
  fixedBlock, heapInitial, heapSolution, jobs, lineInitial, lineSolution, longestHeapRun,
  pageBanks, pageParity, readHeap, readLine, readStack, readyJob, stackInitial, stackSolution,
} from './rules'
import './style.css'

const tr = (lang: PanelProps['lang'], label: Pair) => label[lang === 'zh' ? 0 : 1]
const lanes = ['F', 'M'] as const
const dockLabels = { L: ['甲口', 'Dock L'], R: ['乙口', 'Dock R'] } as const
const laneLabel = { F: ['锻台 F', 'Forge F'], M: ['铣台 M', 'Mill M'] } as const

function useMachine<T>(
  { draft, setDraft, disabled }: PanelProps,
  read: (draft: string) => Result<T>,
  empty: () => T,
) {
  const [warning, setWarning] = useState<{ draft: string; label: Pair }>()
  const parsed = read(draft)
  const state = parsed.ok ? parsed.state : empty()
  function send(op: string) {
    if (disabled) return
    const prior = parsed.ok ? draft : ''
    const next = prior ? prior + ';' + op : op
    const played = read(next)
    if (!played.ok) {
      setWarning({ draft, label: played.issue })
    } else {
      setWarning(undefined)
      setDraft(next)
    }
  }
  function tell(label: Pair) { setWarning({ draft, label }) }
  function dismiss() { setWarning(undefined) }
  return { state, send, tell, dismiss, warning: warning?.draft === draft ? warning.label : null }
}

function Readout({ props, issue, info }: { props: PanelProps; issue: Pair | null; info: Pair }) {
  return <p className="foundry-note" data-alert={Boolean(issue)} role="status">{tr(props.lang, issue ?? info)}</p>
}

function HeapPanel(props: PanelProps) {
  const { lang, disabled } = props
  const machine = useMachine(props, readHeap, emptyHeap)
  const { state } = machine
  const [selection, select] = useState<{ block: string } | { page: number }>()
  const blocks = state.slots.filter(block => block !== null && !fixedBlock(block))
  function chooseSlot(slot: number) {
    if (!selection) {
      machine.tell(['先从工具条选择一个区块或逻辑页。', 'Select a block or logical page on the tool rail first.'])
    } else if ('page' in selection) {
      if (state.pages[selection.page] !== slot) machine.send('P' + selection.page + '@' + slot)
    } else {
      const source = state.slots.findIndex(block => block === selection.block)
      if (source !== slot) machine.send('M' + source + '>' + slot)
    }
  }
  return <div className="foundry-panel">
    <div className="foundry-header"><code>MEM / DUAL CHANNEL</code>
      <strong>{tr(lang, ['单区最大空闲段', 'MAX FREE RUN IN ONE BANK'])} {longestHeapRun(state)} / 4</strong></div>
    <div className="foundry-tools" role="group" aria-label={tr(lang, ['分配模式', 'Allocation mode'])}>
      <button type="button" disabled={disabled} data-foundry-heap-mode="block" aria-pressed={state.mode === 'block'}
        onClick={() => { select(undefined); if (state.mode !== 'block') machine.send('X') }}>{tr(lang, ['连续块', 'Contiguous'])}</button>
      <button type="button" disabled={disabled} data-foundry-heap-mode="paged" aria-pressed={state.mode === 'paged'}
        onClick={() => { select(undefined); if (state.mode !== 'paged') machine.send('G') }}>{tr(lang, ['分页', 'Paged'])}</button>
      <span className="foundry-separator" aria-hidden="true">/</span>
      {blocks.slice().sort().map(block =>
        <button type="button" key={block} data-foundry-heap-block={block} disabled={disabled}
          aria-pressed={Boolean(selection && 'block' in selection && selection.block === block)}
          onClick={() => { select({ block }); machine.dismiss() }}
          aria-label={tr(lang, ['搬移区块 ', 'Relocate block ']) + block}>{block}</button>)}
    </div>
    <div className="foundry-banks">
      {[0, 1].map(bank => <div key={bank} className="foundry-bank">
        <span>{bank === 0 ? 'A' : 'B'} {tr(lang, ['区', 'BANK'])}</span>
        <div className="foundry-slots">
          {state.slots.slice(bank * 6, bank * 6 + 6).map((block, offset) => {
            const slot = bank * 6 + offset
            const page = state.pages.indexOf(slot)
            const locked = fixedBlock(block)
            const label = page >= 0 ? 'P' + page : block ?? '·'
            return <button type="button" key={slot} data-foundry-heap-slot={slot}
              className="foundry-cell" data-occupied={page >= 0 || Boolean(block)} data-pinned={locked}
              onClick={() => chooseSlot(slot)} disabled={disabled}
              aria-label={address(slot) + ' · ' + (block || page >= 0 ? label : tr(lang, ['空闲', 'Free']))}>
              <small>{address(slot)}</small><b>{label}</b>{locked && <small>{tr(lang, ['锁定', 'PIN'])}</small>}
            </button>
          })}
        </div>
      </div>)}
    </div>
    {state.mode === 'paged' && <div className="foundry-tools foundry-page-tools" role="group" aria-label={tr(lang, ['逻辑页', 'Logical pages'])}>
      {state.pages.map((slot, page) => <button type="button" key={page} data-foundry-heap-page={page} disabled={disabled}
        aria-pressed={Boolean(selection && 'page' in selection && selection.page === page)}
        onClick={() => { select({ page }); machine.dismiss() }}>
        <b>P{page}</b> <small>{pageBanks[page] === 0 ? 'A' : 'B'}·{tr(lang, pageParity[page] ? ['奇', 'odd'] : ['偶', 'even'])}</small>
        <strong>{slot === null ? '—' : address(slot)}</strong>
      </button>)}
      <button type="button" disabled={disabled || !selection || !('page' in selection) || state.pages[selection.page] === null}
        onClick={() => { if (selection && 'page' in selection) machine.send('U' + selection.page) }}>{tr(lang, ['解除映射', 'Unmap'])}</button>
    </div>}
    <Readout props={props} issue={machine.warning} info={['选择一个区块或逻辑页，再点击目标地址。', 'Select a block or page, then click its physical destination.']} />
  </div>
}

function StackPanel(props: PanelProps) {
  const { lang, disabled } = props
  const machine = useMachine(props, readStack, emptyStack)
  const { state } = machine
  return <div className="foundry-panel">
    <div className="foundry-header"><code>LOGISTICS / LIFO</code><strong>{state.L + state.R} / 6 {tr(lang, ['已出货', 'SHIPPED'])}</strong></div>
    <div className="foundry-stack-grid">
      <div className="foundry-terminal">
        <h3>{tr(lang, ['进货轨', 'Intake'])}</h3>
        <div className="foundry-token-row" aria-label={tr(lang, ['入库顺序', 'Intake order'])}>
          {cargo.map((item, index) => <span className="foundry-token" data-state={index === state.next ? 'next' : index < state.next ? 'done' : 'waiting'}
            key={item}>{item}</span>)}
        </div>
        <button type="button" data-foundry-stack-action="I" disabled={disabled}
          onClick={() => machine.send('I')}>{tr(lang, ['下件入栈', 'Push next'])} →</button>
      </div>
      <div className="foundry-terminal foundry-rack">
        <h3>{tr(lang, ['三层货架', 'Three-level rack'])}</h3>
        {[2, 1, 0].map(index => <div key={index} className="foundry-rack-slot" data-top={index === state.stack.length - 1}
          data-empty={!state.stack[index]}>
          <small>{index + 1}</small><b>{state.stack[index] ?? '—'}</b>
          {index === state.stack.length - 1 && <small>{tr(lang, ['栈顶', 'TOP'])}</small>}
        </div>)}
      </div>
      <div className="foundry-terminal">
        <h3>{tr(lang, ['出货单', 'Dock orders'])}</h3>
        {(['L', 'R'] as const).map(dock => <div className="foundry-dock" key={dock}>
          <div className="foundry-token-row" aria-label={tr(lang, dockLabels[dock])}>
            {dockOrders[dock].map((item, index) => <span className="foundry-token" key={item}
              data-state={index === state[dock] ? 'next' : index < state[dock] ? 'done' : 'waiting'}>{item}</span>)}
          </div>
          <button type="button" data-foundry-stack-action={dock} disabled={disabled}
            onClick={() => machine.send(dock)}>{tr(lang, ['送往' + dockLabels[dock][0], 'Ship to ' + dockLabels[dock][1]])}</button>
        </div>)}
      </div>
    </div>
    <Readout props={props} issue={machine.warning} info={['下一件带边框。发货只能取出栈顶，两个出口可交错进行。', 'The next crate is outlined. Only the top crate can ship; the two dock orders may interleave.']} />
  </div>
}

function LinePanel(props: PanelProps) {
  const { lang, disabled } = props
  const machine = useMachine(props, readLine, emptyLine)
  const { state } = machine
  const [chosen, select] = useState<Job>()
  const dispatch = (lane: Lane) => {
    if (!chosen) machine.tell(['请先选一张工单。', 'Select a job card first.'])
    else machine.send('E' + chosen + lane)
  }
  return <div className="foundry-panel">
    <div className="foundry-header"><code>PIPE / DUAL FIFO</code>
      <strong>{tr(lang, ['周期', 'CYCLE'])} {state.cycle} / 4 · {state.done.length} / 7 {tr(lang, ['完成', 'DONE'])}</strong></div>
    <div className="foundry-jobs" role="group" aria-label={tr(lang, ['工单与依赖', 'Jobs and dependencies'])}>
      {jobs.map(job => {
        const isDone = state.done.includes(job.id)
        const queued = state.queues.F.includes(job.id) || state.queues.M.includes(job.id)
        return <button type="button" key={job.id} data-foundry-job={job.id}
          data-stage={isDone ? 'done' : queued ? 'queued' : 'new'} aria-pressed={chosen === job.id && !isDone && !queued}
          disabled={disabled || isDone || queued} onClick={() => { select(job.id); machine.dismiss() }}>
          <b>{job.id} · {tr(lang, job.name)}</b>
          <small>{job.machine === '*' ? 'F/M' : job.machine} · {job.needs.length ? '← ' + job.needs.join('+') : '—'}</small>
          <span>{tr(lang, isDone ? ['已加工', 'Done'] : queued ? ['已入列', 'Queued'] : ['可排队', 'Available'])}</span>
        </button>
      })}
    </div>
    <div className="foundry-lanes">
      {lanes.map(lane => {
        const queue = state.queues[lane]
        const ready = readyJob(queue, state.done)
        return <div className="foundry-terminal" key={lane}>
          <h3>{tr(lang, laneLabel[lane])} <small>{queue.length}/2</small></h3>
          <div className="foundry-token-row">
            {[0, 1].map(offset => <span className="foundry-token" key={offset}
              data-state={offset === 0 && ready ? 'next' : offset === 0 && queue[offset] ? 'blocked' : 'waiting'}>{queue[offset] || '—'}</span>)}
            <span>{tr(lang, ready ? ['就绪', 'Ready'] : queue[0] ? ['等依赖', 'Waiting'] : ['空', 'Empty'])}</span>
          </div>
          <button type="button" disabled={disabled} data-foundry-lane={lane}
            onClick={() => dispatch(lane)}>{tr(lang, ['入列 ', 'Queue in ']) + lane} →</button>
        </div>
      })}
      <div className="foundry-terminal foundry-clock">
        <h3>{tr(lang, ['周期记录', 'Cycle log'])}</h3>
        <ol>{Array.from({ length: 4 }, (_, i) =>
          <li key={i}><small>{i + 1}</small><code>{state.history[i]?.F ?? '—'} │ {state.history[i]?.M ?? '—'}</code></li>)}</ol>
        <button type="button" data-foundry-tick disabled={disabled}
          onClick={() => machine.send('T')}>{tr(lang, ['推进一个周期', 'Run one cycle'])} →</button>
      </div>
    </div>
    <Readout props={props} issue={machine.warning} info={['先选工单，再分派工位。推进周期时两个队首独立检查依赖。', 'Select a job and queue it at a station. Advancing a cycle checks both queue heads independently.']} />
  </div>
}

export const foundryDevices: readonly Device[] = [
  {
    id: 'P17', title: ['双区内存', 'Dual-Bank Memory'], difficulty: 'D2',
    goal: ['将记录仪的 P0–P3 映射到指定双区地址，并保持两个常驻锁区。', 'Map recorder pages P0–P3 to both address banks without moving the two pinned regions.'],
    rules: [
      ['内存区 A、B 各六格。连续模式需同区四连格，不跨区。SYS、I/O 锁定在原址。', 'Banks A and B each have six addresses. A contiguous allocation needs four consecutive cells within one bank. SYS and I/O are pinned.'],
      ['分页可跨区。P0→A 偶、P1→B 奇、P2→A 奇、P3→B 偶，按各区 0–5 的地址号判奇偶。', 'Paging may span both banks: P0 to A even, P1 to B odd, P2 to A odd, and P3 to B even, using local addresses 0–5.'],
      ['非锁定区块只可同区搬到空闲格，每个物理地址只能存一件。', 'Movable blocks can move to a free address in their own bank. Each physical address holds only one item.'],
    ],
    hints: [
      ['检查每区可用总格数，再看是否可能连续。', 'Count the free addresses in each bank before checking contiguity.'],
      ['各区有三件常驻区块，因此连四格也腾不出。', 'Each bank has three residents, so neither can make four free addresses.'],
      ['分页模式可以让四个地址分驻两个区。', 'Paged mode can spread four addresses across both banks.'],
      ['目前 A 区缺空闲奇址，B 区缺空闲偶址。', 'Bank A lacks a free odd address, and bank B lacks a free even address.'],
      ['把占住 A1 的区块搬到 A0，把占住 B0 的区块搬到 B1。', 'Move the block from A1 to A0 and the block from B0 to B1.'],
      ['选分页。搬 A1→A0、B0→B1，然后映射 P0→A2、P1→B3、P2→A1、P3→B0。', 'Select Paged. Move A1 to A0 and B0 to B1, then map P0 to A2, P1 to B3, P2 to A1, and P3 to B0.'],
    ],
    archive: ['分页切换后，记录仪跨两个内存区恢复运行，两个锁区未移动。', 'Paged addressing restored the recorder across both banks without shifting either pinned region.'],
    initial: heapInitial, solution: heapSolution, check: checkHeap, Panel: HeapPanel,
  },
  {
    id: 'P22', title: ['栈式仓库', 'Stack Warehouse'], difficulty: 'D3',
    goal: ['用三层货架完成两张出货单，保持每张单的顺序。', 'Fulfill both dock orders in order using a three-level rack.'],
    rules: [
      ['入库依次为 A、B、C、D、E、F。每次入栈放在顶层，最多同时三件。', 'Intake order is A, B, C, D, E, F. Push each new crate onto the top, with room for at most three.'],
      ['发货只可取栈顶，而且必须是目标出口下一件所需货物。', 'Only the top crate can ship, and it must match the receiving dock’s next item.'],
      ['甲口要求 B、C、F；乙口要求 D、E、A。两口操作可交错。', 'Dock L requires B, C, F; dock R requires D, E, A. Their deliveries can interleave.'],
    ],
    hints: [
      ['先找到两个出口各自的第一件。', 'Find the first expected crate at each dock.'],
      ['A 第一个进来，但乙口最后才需要它。先让它留在底层。', 'A arrives first, but dock R needs it last. Keep it at the bottom.'],
      ['B 到达栈顶后，甲口可立即收货，腾出一层。', 'Once B reaches the top, ship it to dock L to free a level.'],
      ['C、D 都能在 E 进来前出货。它们分别发往不同出口。', 'Both C and D can ship before E enters. They go to different docks.'],
      ['E、F 可以先一同入栈。此时 F 在上面，先发甲口。', 'You can push E and F before unloading either. F is on top and can ship to dock L first.'],
      ['入 A、B；甲 B。入 C、D；乙 D、甲 C。入 E、F；甲 F，乙 E、A。', 'Push A, B; ship B left. Push C, D; ship D right, C left. Push E, F; ship F left, then E and A right.'],
    ],
    archive: ['仓库的机械货架重新同步，两个出口恢复各自的交付顺序。', 'The mechanical rack is synchronized, and the two docks have recovered their delivery orders.'],
    initial: stackInitial, solution: stackSolution, check: checkStack, Panel: StackPanel,
  },
  {
    id: 'P23', title: ['并行生产线', 'Parallel Line'], difficulty: 'D4',
    goal: ['两工位各用两格缓冲，在四个周期内处理七张工单。', 'Use two stations with two-slot buffers to finish seven jobs in four cycles.'],
    rules: [
      ['带 F 或 M 的工单只能进入对应工位；F/M 可任选。每个缓冲区最多两件。', 'A job labeled F or M must use that station; F/M accepts either. Each queue holds at most two jobs.'],
      ['先进先出。一个周期最多执行每队的队首；队首等依赖时不会跳过。', 'First in, first out. Each station processes at most its head job per cycle. A blocked head is never skipped.'],
      ['进入缓冲不用耗时，可先排队。加工依赖必须在周期开始前完成，两个站同周期结束的工单不能互相供料。', 'Dispatch takes no time and may happen early. Dependencies must be done when the cycle begins; jobs completed in the same cycle cannot supply each other.'],
    ],
    hints: [
      ['找出不依赖其它工单的两件。', 'Find the only two jobs with no prerequisites.'],
      ['只有 A、B 能在周期一加工；A 固定在锻台。', 'Only A and B can run in cycle one; A needs the forge.'],
      ['若第一轮让 B 进入铣台，两个工位都能开工。', 'Queue B at the mill to use both stations in the first cycle.'],
      ['D 可任选工位，C 固定铣台。把它们排在第二周期的不同工位。', 'D can use either station, but C needs the mill. Run them at separate stations in cycle two.'],
      ['周期三并行做 E 和 F。G 只能等到它们都完成后的周期四。', 'Run E and F in parallel in cycle three. G can only run in cycle four after both finish.'],
      ['锻台 / 铣台：A/B → D/C → E/F → G/空。G 在最后也可改到铣台。', 'Forge / mill: A/B → D/C → E/F → G/idle. G may use the mill in that final cycle instead.'],
    ],
    archive: ['双缓冲调度通过，最后两路输出同步交给封装工位。', 'The dual-buffer schedule is valid; both outputs reach packaging in time.'],
    initial: lineInitial, solution: lineSolution, check: checkLine, Panel: LinePanel,
  },
]
