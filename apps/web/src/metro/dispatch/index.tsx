import { useState } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device.ts'
import {
  calibration, checkDispatch, checkDisplay, connectWire, currentLights, dispatchArchive, dispatchDraft,
  dispatchInitial, dispatchNodes, dispatchSolution, displayArchive, displayDraft, displayInitial,
  displaySolution, identifyDigit, queueDispatch, registers, segments, sevenDigit, wireIds,
} from './rules.ts'
import type { Segment, WireId } from './rules.ts'
import './style.css'

const t = (lang: PanelProps['lang'], pair: Pair) => pair[lang === 'zh' ? 0 : 1]
// The physical rack is indexed by device ID, not by a valid startup order.
const rack = [...dispatchNodes].sort((a,b) => a.id.localeCompare(b.id))

function DispatchPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const sequence = dispatchDraft(draft)
  const feedback = checkDispatch(sequence)
  return <div className="metro-dispatch metro-dispatch-p16">
    <div className="md-caption"><span>R02 / CRANE INTERLOCK</span>
      <span className="md-counter">{t(lang, ['队列', 'QUEUE'])} <b>{sequence.length} / 7</b></span></div>
    <div className="md-bay-grid" role="group" aria-label={t(lang, ['调度设备', 'Dispatch devices'])}>
      {rack.map(node => {
        const place = sequence.indexOf(node.id)
        return <button type="button" key={node.id} data-dispatch-node={node.id}
          data-queued={place !== -1} disabled={disabled || place !== -1}
          aria-label={node.id + ' · ' + t(lang, node.name)}
          onClick={() => setDraft(queueDispatch(sequence, node.id))}>
          <span className="md-node-id">{node.id}</span>
          <strong>{t(lang, node.name)}</strong>
          <small>{t(lang, ['前置', 'Needs'])}: {node.before.join(' + ') || '—'}</small>
          {place !== -1 && <span className="md-node-order">#{place + 1}</span>}
        </button>
      })}
      <div className="md-rack-status" aria-hidden="true">
        <svg viewBox="0 0 96 30" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M1 24h14l5-16 8 16h12l8-21 9 21h9l5-10 5 10h19"/>
        </svg>
        <span>{t(lang,['联锁监测','INTERLOCK'])}</span>
      </div>
    </div>
    <div className="md-slot-header">
      <span>{t(lang, ['启动队列 · 从左到右', 'STARTUP QUEUE · LEFT TO RIGHT'])}</span>
      <button type="button" data-dispatch-undo disabled={disabled || sequence.length === 0}
        onClick={() => setDraft(sequence.slice(0, -1))}>{t(lang, ['撤销末项', 'Undo last'])}</button>
    </div>
    <ol className="md-slots" aria-label={t(lang, ['计划的启动顺序', 'Planned startup order'])}>
      {dispatchNodes.map((_, index) =>
        <li key={index} data-dispatch-slot={index + 1} data-filled={sequence[index] !== undefined}>
          <small>0{index + 1}</small><strong>{sequence[index] ?? '·'}</strong>
        </li>)}
    </ol>
    <p className="md-feedback" role="status" data-status={feedback === true ? 'ready' : 'review'} data-dispatch-feedback>
      {sequence.length === 0 ? t(lang, ['点选设备以排队。先读卡片上的前置条件。', 'Select devices to queue. Read the interlocks on the cards first.'])
        : feedback === true ? t(lang, ['顺序连锁已通过，可以提交。', 'Interlocks pass. The schedule is ready to submit.'])
        : t(lang, feedback)}
    </p>
  </div>
}

const shape: Readonly<Record<Segment, string>> = {
  a: '13,5 45,5 51,10 45,15 13,15 7,10',
  b: '47,17 52,12 57,17 57,39 52,44 47,39',
  c: '47,50 52,45 57,50 57,72 52,77 47,72',
  d: '13,74 45,74 51,79 45,84 13,84 7,79',
  e: '1,50 6,45 11,50 11,72 6,77 1,72',
  f: '1,17 6,12 11,17 11,39 6,44 1,39',
  g: '13,39 45,39 51,44 45,49 13,49 7,44',
}

function DigitGlyph({ lit, label, title }: { lit: string; label: string; title: string }) {
  return <svg className="md-digit" viewBox="0 0 58 89" role="img" aria-label={title}
    data-display-digit={label} data-on={lit}>
    {segments.map(segment =>
      <polygon key={segment} data-segment={segment} data-lit={lit.includes(segment)} points={shape[segment]} />)}
  </svg>
}

function DisplayPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const patch = displayDraft(draft)
  const [chosenWire, selectWire] = useState<WireId | null>(null)
  const [rowIndex, selectRow] = useState(0)
  const row = calibration[rowIndex] ?? calibration[0]
  const picked = chosenWire ?? wireIds.find(wire => patch[wire - 1] === '.') ?? 1
  const connected = patch.replaceAll('.', '').length
  const live = currentLights(patch, row.high)
  const expected = sevenDigit[row.digit]
  const verification = checkDisplay(patch)

  function send(segment: Segment | '.') {
    if (disabled) return
    const next = connectWire(patch, picked, segment)
    if (next !== patch) setDraft(next)
    selectWire(null)
  }
  return <div className="metro-dispatch metro-dispatch-p20">
    <div className="md-caption"><span>R02 / SEVEN-SEGMENT PATCH BAY</span>
      <span className="md-counter">{t(lang, ['接通', 'PATCHED'])} <b>{connected} / 7</b></span></div>
    <div className="md-patch">
      <div className="md-wire-side">
        <div className="md-slot-header"><span>{t(lang, ['选择线端', 'SELECT A WIRE'])}</span>
          <button type="button" data-display-unplug disabled={disabled || patch[picked - 1] === '.'}
            onClick={() => send('.')}>{t(lang, ['拔线', 'Unplug'])}</button>
        </div>
        <div className="md-wire-grid" role="group" aria-label={t(lang, ['编号线端', 'Numbered wires'])}>
          {wireIds.map(wire =>
            <button type="button" key={wire} data-display-wire={wire} aria-pressed={wire === picked} disabled={disabled}
              aria-label={t(lang, ['线 ', 'Wire ']) + wire + (patch[wire - 1] === '.' ? '' : ' → ' + patch[wire - 1])}
              onClick={() => selectWire(wire)}>
              <strong>{wire}</strong><small>{patch[wire - 1] === '.' ? '—' : '→ ' + patch[wire - 1]}</small>
            </button>)}
        </div>
        <div className="md-slot-header"><span>{t(lang, ['接到段位', 'CONNECT TO A SEGMENT'])}</span></div>
        <div className="md-wire-grid md-segment-grid" role="group" aria-label={t(lang, ['段位插口', 'Segment sockets'])}>
          {segments.map(segment => {
            const wire = patch.indexOf(segment) + 1
            return <button type="button" key={segment} data-display-segment={segment} disabled={disabled}
              data-occupied={wire > 0} onClick={() => send(segment)}
              aria-label={t(lang, ['段位 ', 'Segment ']) + segment}>
              <strong>{segment}</strong><small>{wire ? '#' + wire : '·'}</small>
            </button>
          })}
        </div>
      </div>
      <div className="md-seg-reference" aria-label={t(lang, ['七段位置图', 'Seven-segment position key'])}>
        <span>{t(lang, ['段位图', 'SEGMENT KEY'])}</span>
        <div className="md-seg-key">
          <DigitGlyph label="key" lit={segments.join('')} title={t(lang, ['七段全部点亮', 'All seven segments lit'])} />
          {segments.map(segment => <b key={segment} data-key-segment={segment}>{segment}</b>)}
        </div>
      </div>
    </div>
    <div className="md-meter-grid">
      <div className="md-test-bank">
        <div className="md-slot-header"><span>{t(lang, ['维修记录 · 选择校准行', 'SERVICE LOG · SELECT A TEST'])}</span></div>
        <div className="md-test-table" role="group" aria-label={t(lang, ['校准行', 'Calibration rows'])}>
          {calibration.map((entry, index) => <button type="button" key={entry.digit}
            data-display-row={entry.digit} aria-pressed={index === rowIndex}
            disabled={disabled} onClick={() => selectRow(index)}>
            <b>{entry.digit}</b><span>{entry.high.join(' · ')}</span>
          </button>)}
        </div>
      </div>
      <div className="md-displays">
        <div className="md-meter">
          <span>{t(lang, ['实亮 / 应亮', 'LIVE / EXPECTED'])}</span>
          <div>
            <DigitGlyph lit={live} label="live"
              title={t(lang, ['实亮段位：', 'Live segments: ']) + ([...live].join(', ') || '—')} />
            <DigitGlyph lit={expected} label="expected"
              title={t(lang, ['应亮段位：', 'Expected segments: ']) + [...expected].join(', ')} />
          </div>
        </div>
        <div className="md-meter">
          <span>{t(lang, ['寄存器 L / R', 'REGISTERS L / R'])}</span>
          <div>{registers.map(register => {
            const lit = currentLights(patch, register.high)
            const value = identifyDigit(lit)
            return <DigitGlyph key={register.id} lit={lit} label={register.id}
              title={register.id + ' = ' + (value ?? '—')} />
          })}</div>
        </div>
      </div>
    </div>
    <p className="md-feedback" role="status" data-display-feedback data-status={verification === true ? 'ready' : 'review'}>
      {verification === true ? t(lang, ['五行校准已通过，可以提交。', 'All five calibration rows pass. Ready to submit.'])
        : t(lang, verification)}
    </p>
  </div>
}

export const dispatchDevices: readonly Device[] = [
  {
    id: 'P16', title: ['调度中心', 'Dispatch Center'], difficulty: 'D3',
    goal: ['给七台货运设备排出一条符合连锁条件的启动队列，再提交计划。', 'Build a startup queue for seven freight devices without violating their interlocks.'],
    rules: [
      ['每台设备恰好排一次，队列从左往右执行。', 'Use every device exactly once. The queue runs from left to right.'],
      ['一台设备卡片上的所有前置项，都必须出现在它之前。', 'Every listed prerequisite must appear earlier in the queue.'],
      ['无前置的设备可以先启动。不要求相互独立的设备使用固定顺序。', 'Devices with no interlocks can start first. Independent devices have no fixed order.'],
    ],
    hints: [
      ['先找到两张「前置 —」的卡片。', 'Find the two cards with no prerequisites.'],
      ['记录已启动的字母，只加入前置条件全都出现过的设备。', 'Mark the letters already scheduled. Add a device only when all its prerequisites are marked.'],
      ['P 完成后可以安排 B；S 完成后可以安排 G。', 'P unlocks B, and S unlocks G.'],
      ['V 要等 S 和 P。哪条独立支线可以在等待 V 时完成？', 'V waits for both S and P. What independent branch could finish while waiting on V?'],
      ['H 要等 V 和 B，C 则在 H 和 G 都完成之后。', 'H waits for V and B. C waits for both H and G.'],
      ['一种合规队列：S → P → V → B → H → G → C。不止这一种。', 'One valid queue: S → P → V → B → H → G → C. It is not the only one.'],
    ],
    archive: dispatchArchive, initial: dispatchInitial, solution: dispatchSolution, check: checkDispatch, Panel: DispatchPanel,
  },
  {
    id: 'P20', title: ['数码管控制器', 'Seven-Segment Controller'], difficulty: 'D3',
    goal: ['用维修记录找出 1–7 号线接到哪些段位，让五行校准全部通过。', 'Use the service log to route wires 1–7 to the right segments and pass all five calibration rows.'],
    rules: [
      ['每根线只接一个段位，每个段位只允许一根线；改接时释放同段旧线。', 'Patch one wire per segment. Repatching a segment disconnects its previous wire.'],
      ['维修记录左侧是正确数字，右侧是这一行有电的线号。选中一行，可以比较实亮和应亮。', 'Each row gives an expected digit and its powered wires. Select a row to compare live and expected segments.'],
      ['线接全后，五行都必须显示正确。右侧 L / R 为接线后的实际寄存器。', 'After all wires are connected, every row must match. L / R show the live register readings.'],
    ],
    hints: [
      ['先对照段位图和维修记录。选中测试数字，可查看它应点亮的段。', 'Compare the segment key and service log. Selecting a test digit shows which segments it should light.'],
      ['数字 1 只亮 b 与 c；它只给 2、6 号线供电。', 'Digit 1 lights only b and c; it powers wires 2 and 6.'],
      ['数字 2 中出现了 b，但没有 c，所以 2 号线是 b，6 号线是 c。', 'Digit 2 has b but not c, so wire 2 is b and wire 6 is c.'],
      ['比较 1 与 7：7 只额外亮 a，也只额外给 4 号线供电。', 'Compare 1 and 7: only a is added, and only wire 4 gains power.'],
      ['用 2 和 3 的差区分 e 与 c，再用 4 的 f/g 区分中段与左上段。', 'Compare 2 and 3 to separate e from c, then use f/g in 4 to distinguish middle and upper left.'],
      ['线 1 到 7 的段位依次为 d、b、f、a、g、c、e。接好后提交。', 'Wires 1 to 7 patch to d, b, f, a, g, c, e. Connect them and submit.'],
    ],
    archive: displayArchive, initial: displayInitial, solution: displaySolution, check: checkDisplay, Panel: DisplayPanel,
  },
]
