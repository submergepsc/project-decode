import { useState } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device'
import type { Input, Lane, Read } from './rules'
import {
  canOpen, checkFactory, checkTunnel, emptyFactory, emptyTunnel, factoryBudget,
  factoryInitial, factoryInputs, factorySolution, factoryTarget, laneCosts, readFactory,
  readTunnel, tunnelEdges, tunnelInitial, tunnelLayers, tunnelSolution, tunnelTargetRegister,
} from './rules'
import './style.css'

const t = (lang: PanelProps['lang'], pair: Pair) => pair[lang === 'zh' ? 0 : 1]
const asBits = (number: number) => number.toString(2).padStart(3, '0')
const laneRule: Record<Lane, Pair> = {
  U: ['加 3，超过 7 则回绕', 'add 3, wrapping after 7'],
  V: ['与 011 逐位异或', 'XOR each bit with 011'],
}
const sign = (op: '+' | '^') => op === '+' ? '+' : '⊕'
function useDraft<T>(props: PanelProps, read: (draft: string) => Read<T>, initial: () => T) {
  const loaded = read(props.draft)
  const [issue, warn] = useState<{ at: string; message: Pair }>()
  const value = loaded.ok ? loaded.value : initial()
  function write(action: string, separator: string) {
    if (props.disabled) return
    const prev = loaded.ok ? props.draft : ''
    const next = prev ? prev + separator + action : action
    const result = read(next)
    if (result.ok) { warn(undefined); props.setDraft(next) }
    else warn({ at: props.draft, message: result.issue })
  }
  return { value, write, issue: issue?.at === props.draft ? issue.message : null }
}

function FactoryPanel(props: PanelProps) {
  const { lang, disabled } = props
  const draft = useDraft(props, readFactory, emptyFactory)
  const { value } = draft
  const [which, select] = useState<Input>('A')
  return <div className="logic-panel">
    <div className="logic-head"><code>NULL / BRANCH FAB</code>
      <strong>{t(lang, ['能量', 'ENERGY'])} {value.spent} / {factoryBudget}</strong></div>
    <div className="logic-factory">
      <div className="logic-bank">
        <h3>{t(lang, ['输入队列', 'Input queues'])}</h3>
        {(['A','B'] as const).map(source =>
          <button type="button" className="logic-source" key={source} data-logic-input={source}
            disabled={disabled} aria-pressed={source === which} onClick={() => select(source)}>
            <b>{source}</b><span aria-hidden="true">→</span>
            {factoryInputs[source].map((raw, index) =>
              <span key={index} className="logic-cell" data-cell={index < value.cursors[source] ? 'past' : index === value.cursors[source] ? 'head' : 'open'}>{raw}</span>)}
          </button>)}
      </div>
      {(['U','V'] as const).map(lane => <div className="logic-bank" key={lane}>
        <h3>{lane} · {t(lang, laneRule[lane])}</h3>
        <div className="logic-buffer" aria-label={t(lang, ['从队首到队尾', 'Queue head to tail'])}>
          {[0,1].map(slot => {
            const packet = value.lanes[lane][slot]
            return <div key={slot} className="logic-cell" data-cell={packet && slot === 0 ? 'head' : 'open'}>
              <small>{packet?.id ?? '—'}</small><b>{packet?.value ?? '·'}</b>
            </div>
          })}
        </div>
        <div className="logic-actions">
          <button type="button" disabled={disabled} data-logic-feed={lane} onClick={() => draft.write(which + lane, ';')}>
            {t(lang, ['送入 ', 'Feed '])}{which} → {lane}<small>−{laneCosts[lane]}</small>
          </button>
          <button type="button" disabled={disabled} data-logic-flush={lane} onClick={() => draft.write(lane, ';')}>
            {t(lang, ['放行队首', 'Release head'])}
          </button>
        </div>
      </div>)}
    </div>
    <div className="logic-output">
      <span>{t(lang, ['目标', 'TARGET'])}</span>
      {factoryTarget.map((item, index) => <code key={index}>{item}</code>)}
      <span>{t(lang, ['输出', 'OUTPUT'])}</span>
      {factoryTarget.map((target, index) => {
        const result = value.output[index]
        return <code key={index} data-output={result ? (result.value === target ? 'match' : 'wrong') : 'empty'}
          aria-label={!result ? t(lang,['未完成','Pending']) : result.value + ' ' +
            t(lang, result.value === target ? ['符合目标', 'Matches target'] : ['不符', 'Does not match'])}>
          {result?.value ?? '·'}{result && <small>{result.value === target ? '✓' : '×'}</small>}
        </code>
      })}
    </div>
    <p className="logic-note" data-alert={Boolean(draft.issue)} role="status">{t(lang, draft.issue ??
      ['选输入，再送入 U/V。缓冲中的值已变换，但必须按正确顺序放行。', 'Select an input, then feed U or V. Buffered values are transformed but must exit in the right order.'])}</p>
  </div>
}

const parity = (lang: PanelProps['lang'], gate: 0 | 1) => t(lang, gate === 0 ? ['最低位 0', 'low bit 0'] : ['最低位 1', 'low bit 1'])

function TunnelPanel(props: PanelProps) {
  const { lang, disabled } = props
  const draft = useDraft(props, readTunnel, emptyTunnel)
  const { value } = draft
  const current = value.rooms.at(-1) ?? 'S'
  const outgoing = tunnelEdges[current]
  return <div className="logic-panel">
    <div className="logic-head"><code>NULL / TRIPLE GATE</code>
      <strong>{t(lang, ['寄存器', 'REGISTER'])} {asBits(value.register)} · {t(lang, ['目标', 'TARGET'])} {asBits(tunnelTargetRegister)}</strong></div>
    <div className="logic-sites" aria-label={t(lang, ['房间与层级', 'Rooms and layers'])}>
      {tunnelLayers.map((rooms, layer) => <div key={layer}>
        <small>{String(layer).padStart(2,'0')}</small>
        {rooms.map(room => <code key={room} data-site={room === current ? 'now' : value.rooms.includes(room) ? 'seen' : 'idle'}>
          {room}{room === current ? ' ◂' : ''}
        </code>)}
      </div>)}
    </div>
    <div className="logic-doors" role="group" aria-label={t(lang, ['可用的有向门', 'Directed exits'])}>
      {outgoing.length ? outgoing.map(([to, mark, badge, op, arg, gate]) =>
        <button type="button" key={to} disabled={disabled} data-logic-door={to}
          data-gate={canOpen(value.register, gate) ? 'open' : 'closed'}
          onClick={() => draft.write(to, '')}>
          <strong>{current} → {to}</strong><code>{mark} / {badge}</code><code>{sign(op)} {op === '^' ? asBits(arg) : arg}</code>
          <small>{gate === undefined ? t(lang, ['无锁', 'Ungated']) : parity(lang, gate) +
            (canOpen(value.register, gate) ? ' ✓' : ' ×')}</small>
        </button>) : <p>{t(lang, ['抵达出口。请提交三重条件核验。', 'Exit reached. Verify all three conditions.'])}</p>}
    </div>
    <div className="logic-monitors">
      <div data-alert={!value.grammarOK}><small>{t(lang, ['括号流 / 峰值', 'BRACKETS / PEAK'])}</small><code>{value.word || '—'} / {value.peak}</code></div>
      <div data-alert={!value.badgeOK}><small>{t(lang, ['徽标流 / B 计数', 'BADGES / B COUNT'])}</small><code>{value.badges || '—'} / {value.badged}</code></div>
      <div><small>{t(lang, ['寄存器轨迹（十进制）', 'REGISTER TRAIL (DECIMAL)'])}</small><code>{value.registerTrail.join('→')}</code></div>
    </div>
    <details className="logic-map-table">
      <summary>{t(lang, ['展开线路图：房间、门符号、运算和门锁', 'Open route diagram: rooms, marks, operations, and locks'])}</summary>
      <div className="logic-wires">
        {tunnelLayers.flat().filter(room => tunnelEdges[room].length > 0).map(room =>
          <div key={room}>
            <b>{room}</b>
            {tunnelEdges[room].map(([to, mark, badge, op, arg, gate]) =>
              <code key={to}>→{to} {mark}{badge} {sign(op)}{op === '^' ? asBits(arg) : arg}
                {gate === undefined ? '' : ' · ' + parity(lang, gate)}
              </code>)}
          </div>)}
      </div>
    </details>
    <p className="logic-note" data-alert={Boolean(draft.issue)} role="status">{t(lang, draft.issue ??
      ['门锁读取变换前的最低位。通过一扇门后才更新寄存器及两条符号流。', 'Locks read the low bit before the update. Crossing a door then updates the register and both token streams.'])}</p>
  </div>
}

export const logicDevices: readonly Device[] = [
  {
    id: 'P38', title: ['分支协议工厂', 'Branch Protocol Factory'], difficulty: 'D6',
    goal: ['在不超过 10 点能量的条件下处理所有六包，按顺序恢复目标流。', 'Process all six packets into the ordered target stream using at most 10 energy.'],
    rules: [
      ['输入 A、B 各自先进先出；每次取选中输入的队首，送往 U 或 V。', 'Inputs A and B are FIFO. Dispatch the selected source’s head to either U or V.'],
      ['U 将数值加 3 后对 8 取余，消耗 1；V 和二进制 011 异或，消耗 2。异或逐位比较：不同为 1。', 'U adds 3 modulo 8 for 1 energy. V XORs with binary 011 for 2 energy. XOR gives 1 exactly where the bits differ.'],
      ['各加工缓冲最多两包，放行只能取队首，不额外耗能。任选顺序交错放行。输出须恰为 2、4、6、1、2、1；能量达标即可，不求最省。', 'Each processing buffer holds at most two packets. Releasing its head is free; releases from U and V may interleave. Output exactly 2, 4, 6, 1, 2, 1. Any schedule within budget is valid.'],
    ],
    hints: [
      ['取包和放行是两件事。先处理到缓冲，不会马上跳到输出。', 'Dispatching and releasing are separate. A processed packet can wait in its buffer.'],
      ['要在 10 点以内，最多四包走 V，至少两包走 U。', 'Within 10 energy, at most four packets can use V, so at least two must use U.'],
      ['开头需要 2，原值 1 走 V 会变成 2。原值 1 也可经 U 变成第二个目标 4。', 'The first output is 2: raw 1 through V becomes 2. A raw 1 can also become the required second value, 4, through U.'],
      ['可先让 A 的 1、B 的 3 依次进入 U；B 的 1 进入 V。先放 V，再放 U，得到 2、4。', 'Queue A’s 1 then B’s 3 in U. Queue B’s 1 in V. Release V then U to get 2, 4.'],
      ['接下来将 A 的 6 放进 U，A 的 2 放进 V；U 队首是 6，释放它以便 B 的 7 进 U。', 'Send A’s 6 to U and A’s 2 to V. Release 6 from U’s head, then queue B’s 7 in U.'],
      ['一条合法排程：A→U、B→U、B→V，放 V、U；A→U、A→V，放 U；B→U，放 U、U、V。共 8 点。', 'One schedule: A→U, B→U, B→V, release V, U; A→U, A→V, release U; B→U, release U, U, V. Cost: 8.'],
    ],
    archive: ['分支缓冲验证通过。合法排程不必使用同一条流水线，也不必是最低能耗。', 'The branch buffers are validated. Legal schedules can use different paths and need not minimize energy.'],
    initial: factoryInitial, solution: factorySolution, check: checkFactory, Panel: FactoryPanel,
  },
  {
    id: 'P39', title: ['多层状态机', 'Layered State Machine'], difficulty: 'D7',
    goal: ['从 S 走到 E，同时通过括号文法、徽标状态机与 3-bit 寄存器校验。', 'Reach E from S while satisfying the bracket grammar, badge machine, and 3-bit register.'],
    rules: [
      ['每扇有向门写一枚括号和一枚 A/B 徽标，并对 3-bit 寄存器做 +（模 8）或 ⊕（逐位异或）。初值和出口目标均为 011。', 'Every directed door emits a bracket and an A/B badge, then applies addition modulo 8 or bitwise XOR to the 3-bit register. Both start and exit require 011.'],
      ['门锁要求的是通行前的最低位：0 为偶数、1 为奇数。通过后才执行运算。', 'A lock checks the register’s low bit before applying its operation: 0 for even, 1 for odd.'],
      ['到 E 时括号要配对且曾嵌套至少两层；徽标恰有 3 枚 B、无相邻 B，并以 B 结尾。', 'At E, brackets must balance and have reached depth two or higher. Badges must contain exactly three Bs, with no adjacent Bs, ending on B.'],
    ],
    hints: [
      ['将线路、括号、徽标和寄存器四种记录分列看，单看任何一列都不够。', 'Track the route, brackets, badges, and register in separate columns. No single column is enough.'],
      ['逐门更新：左括号深度加一，右括号减一；深度不能为负。B 的前一枚徽标不能是 B。', 'A left bracket adds one to depth and a right bracket subtracts one; never go below zero. A B cannot follow another B.'],
      ['先看门锁，再更新数值。加法到 8 回绕；异或 101 会翻转最高位和最低位。', 'Check the lock before updating. Addition wraps at 8. XOR 101 flips the high and low bits.'],
      ['可从 S→Q→N 开始，得到寄存器 100（4），此时通往 W 的偶数门可开。', 'Try S→Q→N. The register becomes 100 (4), which opens the even lock to W.'],
      ['从 W 走 L、V、H、F，可将寄存器调至 110（6）。下一扇门的 ⊕101 会变成 011。', 'From W, walk L, V, H, F to reach register 110 (6). The last XOR 101 returns it to 011.'],
      ['一条合法线路 S→Q→N→W→L→V→H→F→E，括号 ()(())()，徽标 ABABAAAB，寄存器 3→1→4→1→2→6→1→6→3。', 'One legal route: S→Q→N→W→L→V→H→F→E. Brackets ()(())(), badges ABABAAAB, register 3→1→4→1→2→6→1→6→3.'],
    ],
    archive: ['三重门验证通过，有向通道、语法和寄存器读数一致。', 'The triple gate accepted the directed route, grammar, and register together.'],
    initial: tunnelInitial, solution: tunnelSolution, check: checkTunnel, Panel: TunnelPanel,
  },
]
