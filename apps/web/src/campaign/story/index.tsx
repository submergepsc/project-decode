import type { Device, PanelProps } from '../device'
import { briefs, issueCopy } from './copy'
import {
  archiveRows, archiveTarget, banks, channels, checkStoryDraft, decodeArchive, decodeGate, decodePackets,
  decodeRestore, devices as inventory, directions, encodeRestore, entryRecord, gateRecord, indexRecord,
  initialDrafts, maintenance, packetLength, packets, relayRecord, solutionDrafts, storyIds,
} from './rules'
import type { Gate, StoryId } from './rules'
import './style.css'

type Language = PanelProps['lang']
const label = (lang: Language, zh: string, en: string): string => lang === 'zh' ? zh : en

function GatePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [a, b, c] = decodeGate(draft) ?? [0, 0, 0]
  const xor = a ^ b
  const power = xor & c
  const toggle = (index: number) => {
    const value: Gate = [a, b, c]
    setDraft(value.map((bit, i) => i === index ? 1 - bit : bit).join(''))
  }
  return (
    <div className="story-panel story-logic">
      <p className="story-kicker">R01 <span>/</span> INTERLOCK <span>/</span> 03 IN · 01 OUT</p>
      <div className="story-circuit" role="group" aria-label={label(lang, '门禁线路', 'Access interlock')}>
        {(['A', 'B', 'C'] as const).map((id, index) => {
          const bit = [a, b, c][index]
          return (
            <button type="button" key={id} className={'story-switch story-switch-' + id} disabled={disabled}
              data-story-bit={id} aria-label={label(lang, id + ' 输入', 'Input ' + id)} aria-pressed={bit === 1}
              onClick={() => toggle(index)}>
              <span>{id}</span><strong>{bit}</strong>
            </button>
          )
        })}
        <span className="story-trace story-trace-a" data-high={a === 1} aria-hidden="true" />
        <span className="story-trace story-trace-b" data-high={b === 1} aria-hidden="true" />
        <span className="story-trace story-trace-c" data-high={c === 1} aria-hidden="true" />
        <span className="story-trace story-trace-x" data-high={xor === 1} aria-hidden="true" />
        <span className="story-trace story-trace-out" data-high={power === 1} aria-hidden="true" />
        <div className="story-gate story-xor" data-high={xor === 1}>
          <b>XOR</b><span>{xor}</span>
        </div>
        <div className="story-gate story-and" data-high={power === 1}>
          <b>AND</b><span>{power}</span>
        </div>
        <div className="story-output" data-high={power === 1}>
          <span>{label(lang, '放行信号', 'ACCESS')}</span><strong>{power}</strong>
        </div>
      </div>
      <p className="story-caption">{label(lang, '点击 A、B、C 在 0 与 1 间切换。', 'Click A, B, or C to toggle between 0 and 1.')}</p>
    </div>
  )
}

function PacketsPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const ids = decodePackets(draft) ?? []
  const placed = ids.flatMap(id => packets.filter(packet => packet.id === id))
  const bytes = placed.map(packet => packet.payload).join('')
  return (
    <div className="story-panel">
      <p className="story-kicker">R01 <span>/</span> RELAY <span>/</span> {label(lang, '收到的片段', 'RECEIVED FRAGMENTS')}</p>
      <div className="story-packets" role="group" aria-label={label(lang, '收到的片段', 'Received fragments')}>
        {packets.map(({ id, sequence, payload }) => (
          <button type="button" className="story-packet" key={id} data-story-packet={id}
            disabled={disabled || ids.includes(id)} onClick={() => setDraft([...ids, id].join('|'))}>
            <small>{id}</small><strong>{payload}</strong>
            <span>SEQ {sequence.toString().padStart(2, '0')} <span>·</span> {payload.length} B</span>
          </button>
        ))}
      </div>
      <div className="story-dock">
        <div className="story-section-head">
          <strong>{label(lang, '装配缓冲区', 'Assembly buffer')}</strong>
          <code>{bytes.length} / {packetLength} B</code>
        </div>
        <div className="story-byte-ruler" aria-label={label(lang, '当前拼接字节', 'Assembled bytes')}>
          {Array.from({ length: packetLength }, (_, i) => (
            <span key={i}>
              <small>{String(i).padStart(2, '0')}</small>
              <b data-filled={i < bytes.length}>{bytes[i] ?? '·'}</b>
            </span>
          ))}
        </div>
        {placed.length > 0 && (
          <div className="story-docked" role="group" aria-label={label(lang, '移回片段', 'Return fragments')}>
            {placed.map(packet => (
              <button type="button" key={packet.id} className="story-chip" disabled={disabled}
                data-story-remove-packet={packet.id}
                aria-label={label(lang, '移回 ' + packet.id, 'Return ' + packet.id)}
                onClick={() => setDraft(ids.filter(id => id !== packet.id).join('|'))}>{packet.id} ×</button>
            ))}
          </div>
        )}
      </div>
      <p className="story-caption">{label(lang, '点收到的片段加入缓冲区；点下方编号可移回。', 'Click a fragment to append it. Click an ID in the buffer to return it.')}</p>
    </div>
  )
}

function ArchivePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const [device, log, index] = decodeArchive(draft) ?? ['', '', '']
  return (
    <div className="story-panel">
      <div className="story-section-head">
        <p className="story-kicker">R01 <span>/</span> {label(lang, '故障记录', 'INCIDENT')}</p>
        <code>{archiveTarget.device} · {archiveTarget.time}</code>
      </div>
      <div className="story-tables">
        <div className="story-table" role="group" aria-label={label(lang, '接收机', 'Receivers')}>
          <div className="story-table-head"><span>{label(lang, '接收机', 'Receiver')}</span><span>{label(lang, '端口', 'Port')}</span></div>
          {inventory.map(row => (
            <button type="button" key={row.id} data-story-device={row.id} aria-pressed={device === row.id}
              disabled={disabled} onClick={() => setDraft([row.id, log, index].join('|'))}>
              <code>{row.id}</code><code>{row.port}</code>
            </button>
          ))}
        </div>
        <div className="story-table" role="group" aria-label={label(lang, '维护日志', 'Maintenance log')}>
          <div className="story-table-head"><span>{label(lang, '维护记录与时间', 'Log and time')}</span><span>{label(lang, '端口 / 索引', 'Port / index')}</span></div>
          {maintenance.map(row => (
            <button type="button" key={row.id} data-story-log={row.id} aria-pressed={log === row.id}
              disabled={disabled} onClick={() => setDraft([device, row.id, index].join('|'))}>
              <code>{row.id}<small>{row.start}–{row.end}</small></code><code>{row.port}<small>↳ {row.index}</small></code>
            </button>
          ))}
        </div>
        <div className="story-table" role="group" aria-label={label(lang, '档案索引', 'Archive index')}>
          <div className="story-table-head"><span>{label(lang, '索引', 'Index')}</span><span>{label(lang, '档案槽位', 'Slots')}</span></div>
          {archiveRows.map(row => (
            <button type="button" key={row.id} data-story-index={row.id} aria-pressed={index === row.id}
              disabled={disabled} onClick={() => setDraft([device, log, row.id].join('|'))}>
              <code>{row.id}</code><code>{row.slots.join('·')}</code>
            </button>
          ))}
        </div>
      </div>
      <p className="story-caption">{label(lang, '每张表各选一行，重建事件的证据链。', 'Select a row in each table to link the incident evidence.')}</p>
    </div>
  )
}

function RestorePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const selection = decodeRestore(draft) ?? { channel: '', bank: '', direction: '', picks: [] }
  const { channel, bank, direction, picks } = selection
  const frame = picks.map(i => relayRecord.payload[i - 1]).join('')
  const phrase = (way: typeof directions[number]) => way === 'forward'
    ? label(lang, '首 → 尾', 'Head → tail') : label(lang, '尾 → 首', 'Tail → head')
  return (
    <div className="story-panel story-restore">
      <div className="story-section-head">
        <p className="story-kicker">R01 <span>/</span> MAIN CONTROL</p>
        <code>{label(lang, '重启待命', 'REBOOT STANDBY')}</code>
      </div>
      <dl className="story-files" aria-label={label(lang, '已恢复档案', 'Recovered records')}>
        <div><dt>P01 · {label(lang, '入口', 'Intake')}</dt><dd>{entryRecord.channel}</dd><dd>{entryRecord.keys}</dd></div>
        <div><dt>P04 · {label(lang, '门禁', 'Interlock')}</dt><dd>[XOR, C]</dd><dd>{gateRecord.bank}</dd></div>
        <div><dt>P08 · {label(lang, '中继', 'Relay')}</dt><dd>RLY:…/04</dd><dd>{relayRecord.payload}</dd></div>
        <div><dt>P12 · {label(lang, '档案', 'Index')}</dt><dd>{indexRecord.id}</dd><dd>{indexRecord.slots.join('  ')}</dd></div>
      </dl>
      <div className="story-config">
        <div className="story-pickrow" role="group" aria-label={label(lang, '入口通道', 'Entry channel')}>
          <span>{label(lang, '通道', 'Channel')}</span>
          {channels.map(id => <button type="button" key={id} data-story-channel={id}
            aria-pressed={channel === id} disabled={disabled}
            onClick={() => setDraft(encodeRestore({ ...selection, channel: id }))}>{id}</button>)}
        </div>
        <div className="story-pickrow" role="group" aria-label={label(lang, '门禁电路组', 'Circuit bank')}>
          <span>{label(lang, '电路组', 'Bank')}</span>
          {banks.map(id => <button type="button" key={id} data-story-bank={id}
            aria-pressed={bank === id} disabled={disabled}
            onClick={() => setDraft(encodeRestore({ ...selection, bank: id }))}>{id}</button>)}
        </div>
        <div className="story-pickrow" role="group" aria-label={label(lang, '读取方向', 'Read direction')}>
          <span>{label(lang, '读取方向', 'Read direction')}</span>
          {directions.map(way => <button type="button" key={way} data-story-direction={way}
            aria-pressed={way === direction} disabled={disabled}
            onClick={() => setDraft(encodeRestore({ ...selection, direction: way }))}>{phrase(way)}</button>)}
        </div>
      </div>
      <div className="story-transmit">
        <div className="story-pickrow" role="group" aria-label={label(lang, '净荷槽位', 'Payload slots')}>
          <span>{label(lang, '取槽', 'Take slot')}</span>
          {Array.from(relayRecord.payload, (char, index) => {
            const slot = index + 1
            const used = picks.indexOf(slot)
            return (
              <button type="button" key={slot} data-story-slot={slot} aria-pressed={used !== -1} disabled={disabled}
                aria-label={label(lang, '槽位 ' + slot + '，字符 ' + char, 'Slot ' + slot + ', character ' + char)}
                onClick={() => setDraft(encodeRestore({ ...selection,
                  picks: used === -1 ? [...picks, slot] : picks.filter(pick => pick !== slot),
                }))}><small>{slot}</small><b>{char}</b></button>
            )
          })}
        </div>
        <div className="story-frame" aria-label={label(lang, '发送帧预览', 'Outgoing frame preview')}>
          <span>{label(lang, '发送帧', 'TX FRAME')}</span>
          <strong>{frame.padEnd(4, '·')}</strong>
        </div>
      </div>
    </div>
  )
}

const panels = { P04: GatePanel, P08: PacketsPanel, P12: ArchivePanel, P15: RestorePanel }
export const devices: Device[] = storyIds.map((id: StoryId) => ({
  id,
  ...briefs[id],
  initial: initialDrafts[id],
  solution: solutionDrafts[id],
  check(draft) {
    const checked = checkStoryDraft(id, draft)
    return checked.ok ? true : issueCopy[checked.issue]
  },
  Panel: panels[id],
}))
