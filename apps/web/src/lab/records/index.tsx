import type { Device, Language, PanelProps } from '../../campaign/device'
import { auditBrief, auditFeedback, ledgerBrief, ledgerFeedback, opLabel } from './copy'
import {
  auditInitial, auditSolution, checkAudit, checkLedger, clockModes, encodeAudit, incident, ledgerSolution,
  logs, parseAudit, parseLedger, probeOps, repairOps, sampleSlots, shifted, signature, telemetry, windows,
} from './rules'
import type { LedgerOp } from './rules'
import './style.css'

const t = (lang: Language, zh: string, en: string) => lang === 'zh' ? zh : en
const opTitle = (lang: Language, id: LedgerOp) => opLabel[id][lang === 'zh' ? 0 : 1]

function LedgerPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const plan = parseLedger(draft) ?? []
  const result = checkLedger(draft)
  const board = result.board
  const feedback = ledgerFeedback(result)
  const lock = (owner: typeof board.lockX) => owner === 'probe' ? 'A' : owner === 'repair' ? 'B' : t(lang, '未锁', 'Free')
  function end(closure: typeof board.probeEnd) {
    return closure === 'commit' ? t(lang, '已提交', 'Committed') :
      closure === 'rollback' ? t(lang, '已回滚', 'Rolled back') : t(lang, '未关闭', 'Open')
  }
  const groups = [
    { id: 'A', label: t(lang, '故障探针', 'Faulty probe'), ops: probeOps, ended: board.probeEnd, staged: board.probeDraft },
    { id: 'B', label: t(lang, '账本恢复', 'Ledger recovery'), ops: repairOps, ended: board.repairEnd, staged: board.repairDraft },
  ]
  return (
    <div className="lab-records-panel">
      <p className="lab-records-kicker">R03 / LEDGER SANDBOX</p>
      <div className="lab-records-ledger">
        <section className="lab-records-memory" aria-label={t(lang, '公共记录', 'Committed registers')}>
          <h3>{t(lang, '公共记录', 'Committed registers')}</h3>
          <div><span>X</span><b>{board.x}</b><small>{t(lang, '锁', 'Lock')} · {lock(board.lockX)}</small></div>
          <div><span>Y</span><b>{board.y}</b><small>{t(lang, '锁', 'Lock')} · {lock(board.lockY)}</small></div>
        </section>
        <div className="lab-records-transactions">
          {groups.map(group => (
            <section key={group.id} className="lab-records-transaction" aria-label={group.label}>
              <div className="lab-records-transaction-head">
                <div><b>{group.id} · {group.label}</b><small>{end(group.ended)}</small></div>
                <code>{t(lang, '暂写 X', 'Staged X')} <strong>{group.staged ?? '—'}</strong></code>
              </div>
              <div className="lab-records-ops">
                {group.ops.map(op => (
                  <button type="button" key={op} data-ledger-op={op} disabled={disabled || plan.includes(op)}
                    onClick={() => setDraft([...plan, op].join('|'))}>{opTitle(lang, op)}</button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <section className="lab-records-queue" aria-label={t(lang, '事务操作顺序', 'Transaction order')}>
        <h3>{t(lang, '执行带', 'OPERATION TAPE')}</h3>
        <div>
          {plan.length ? plan.map((op, i) => (
            <button type="button" key={op} data-ledger-remove={op}
              data-invalid={!result.ok && result.at === i + 1} disabled={disabled}
              aria-label={t(lang, '移除 ', 'Remove ') + op.toUpperCase() + ' ' + opTitle(lang, op)}
              onClick={() => setDraft(plan.filter(id => id !== op).join('|'))}>
              <small>{i + 1}</small><b>{op[0]?.toUpperCase()}</b>{opTitle(lang, op)}
            </button>
          )) : <p>{t(lang, '点击操作，将它排入执行带。', 'Click an operation to append it to the tape.')}</p>}
        </div>
      </section>
      {feedback !== true && !result.ok && result.issue !== 'incomplete' && (
        <p className="lab-records-note" data-error="true">{feedback[lang === 'zh' ? 0 : 1]}</p>
      )}
      <p className="lab-records-note">{t(lang, '公共记录显示已模拟的合法前缀。可点击带中任一步撤下，再重新排程。', 'Registers preview the legal prefix. Remove any step from the tape to rearrange the plan.')}</p>
    </div>
  )
}

function AuditPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const plan = parseAudit(draft) ?? { clock: '', samples: [], record: '' }
  const { mean, range } = signature(plan.samples)
  return (
    <div className="lab-records-panel">
      <p className="lab-records-kicker">R03 / TELEMETRY AUDIT</p>
      <dl className="lab-records-evidence" aria-label={t(lang, '维修档案副本', 'Service record copies')}>
        <div><dt>R02 · {t(lang, '急停源', 'Stop source')}</dt><dd>{incident.source}</dd></div>
        <div><dt>P26 · {t(lang, '端口', 'Port')}</dt><dd>{incident.port}</dd></div>
        <div><dt>P30 · {t(lang, '记录仪快', 'Logger ahead')}</dt><dd>+{incident.clockAhead} s</dd></div>
        <div><dt>{t(lang, '独立台钟 · 急停', 'Bench clock · Stop')}</dt><dd>{incident.local}</dd></div>
      </dl>
      <div className="lab-records-tools">
        <section>
          <h3>{t(lang, '拨钟校正', 'Clock correction')}</h3>
          <div className="lab-records-dials" role="group" aria-label={t(lang, '拨钟校正', 'Clock correction')}>
            {clockModes.map(clock => <button type="button" key={clock} data-audit-clock={clock} disabled={disabled}
              aria-pressed={clock === plan.clock} onClick={() => setDraft(encodeAudit({ ...plan, clock }))}>{clock} s</button>)}
          </div>
          <h3>{t(lang, '有效版本 · 台时', 'Versions · Bench time')}</h3>
          <dl className="lab-records-windows">
            {windows.map(({ version, start, end }) => <div key={version}><dt>{version}</dt><dd>{start} – {end}</dd></div>)}
          </dl>
        </section>
        <section>
          <h3>{t(lang, '标出两端 · 合成仪表', 'Mark the endpoints · Synthetic meter')}</h3>
          <div className="lab-records-bars" role="group" aria-label={t(lang, '四个合成读数', 'Four synthetic readings')}>
            {sampleSlots.map(i => {
              const value = telemetry[i]
              return (
                <button type="button" key={i} data-audit-sample={i} disabled={disabled}
                  aria-label={t(lang, `采样 ${i + 1}，读数 ${value}`, `Sample ${i + 1}, reading ${value}`)}
                  aria-pressed={plan.samples.includes(i)}
                  onClick={() => setDraft(encodeAudit({ ...plan,
                    samples: plan.samples.includes(i) ? plan.samples.filter(slot => slot !== i) : [...plan.samples.slice(-1), i],
                  }))}>
                  <b>{value}</b><i style={{ height: value * 2 + 5 }} aria-hidden="true" />
                </button>
              )
            })}
          </div>
          <p className="lab-records-signature">{t(lang, '均值', 'Mean')} <b>{mean}</b> · {t(lang, '标记跨度', 'Marked span')} <b>{range ?? '—'}</b></p>
        </section>
      </div>
      <div className="lab-records-sheet" role="group" aria-label={t(lang, '备选遥测记录', 'Candidate telemetry logs')}>
        <div className="lab-records-columns" aria-hidden="true">
          <span>{t(lang, '候选', 'RECORD')}</span><span>{t(lang, '来源 / 端口', 'SOURCE / PORT')}</span><span>{t(lang, '版本', 'VER')}</span>
          <span>{t(lang, '登记时间', 'LOGGED')}</span><span>{t(lang, '校正时刻', 'CORRECTED')}</span><span>{t(lang, '均 / 跨', 'MEAN / SPAN')}</span>
        </div>
        {logs.map(row => (
          <button type="button" key={row.id} className="lab-records-columns" data-audit-record={row.id} disabled={disabled}
            aria-pressed={plan.record === row.id} onClick={() => setDraft(encodeAudit({ ...plan, record: row.id }))}>
            <b>{row.id}</b><span>{row.source} / {row.port}</span><span>{row.version}</span>
            <span>{row.registered}</span><span>{plan.clock ? shifted(row.registered, Number(plan.clock)) : '—'}</span>
            <span>{row.mean} / {row.range}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export const recordsDevices: readonly Device[] = [
  { id: 'P31', ...ledgerBrief, initial: '', solution: ledgerSolution,
    Panel: LedgerPanel, check: draft => ledgerFeedback(checkLedger(draft)) },
  { id: 'P35', ...auditBrief, initial: auditInitial, solution: auditSolution,
    Panel: AuditPanel, check: draft => auditFeedback(checkAudit(draft)) },
]
