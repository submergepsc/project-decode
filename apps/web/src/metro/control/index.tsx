import type { Device, Language, PanelProps } from '../../campaign/device'
import { controlBrief, controlFeedback, deadlockBrief, deadlockFeedback, processNames, stationNames } from './copy'
import {
  available, busUse, capacities, checkControl, checkDeadlock, controlSolution, deadlockSolution, packControl,
  parseControl, parseDeadlock, processIds, processes, relayFrame, stationIds, stations,
} from './rules'
import './style.css'

const t = (lang: Language, zh: string, en: string): string => lang === 'zh' ? zh : en
const name = (lang: Language, pair: readonly [string, string]): string => pair[lang === 'zh' ? 0 : 1]
const resourceDisplay = (amount: readonly [number, number]): string => amount.join(' / ')
const cabinet = [...stationIds].sort()

function DeadlockPanel({ draft, setDraft, disabled, lang }: PanelProps) {
  const queue = parseDeadlock(draft) ?? []
  const simulation = disabled ? checkDeadlock(draft) : null
  return (
    <div className="metro-control-panel">
      <div className="metro-control-banner">
        <div>
          <p>R02 / ALLOCATION DESK</p>
          <strong>{t(lang, '资源调配模拟', 'Resource allocation simulator')}</strong>
        </div>
        <div className="metro-control-available">
          <small>{t(lang, '可用池 · 电芯 / 冷却券', 'Available pool · Cells / Coolant passes')}</small>
          <b>{resourceDisplay(simulation?.ok ? simulation.balance : available)}</b>
        </div>
      </div>
      <div className="metro-control-processes" role="group" aria-label={t(lang, '可调度工序', 'Processes')}>
        {processIds.map(process => {
          const { held, maximum } = processes[process]
          const index = queue.indexOf(process)
          return (
            <button type="button" key={process} className="metro-control-process" data-deadlock-job={process}
              disabled={disabled || index !== -1}
              onClick={() => setDraft(queue.join('') + process)}>
              <span><b>{process}</b><span>{name(lang, processNames[process])}</span></span>
              <span><small>{t(lang, '已持有', 'Held')}</small><code>{resourceDisplay(held)}</code></span>
              <span><small>{t(lang, '最大需求', 'Maximum')}</small><code>{resourceDisplay(maximum)}</code></span>
            </button>
          )
        })}
      </div>
      <section className="metro-control-queue" aria-label={t(lang, '模拟队列', 'Simulation queue')}>
        <span>{t(lang, '模拟队列', 'SIMULATION QUEUE')}</span>
        <div>
          {queue.map((process, i) => (
            <button type="button" key={process} data-deadlock-remove={process} disabled={disabled}
              aria-label={t(lang, '移除 ' + process, 'Remove ' + process)}
              onClick={() => setDraft(queue.filter(value => process !== value).join(''))}>
              <small>{String(i + 1).padStart(2, '0')}</small><b>{process}</b>
            </button>
          ))}
          {!queue.length && <p>{t(lang, '点击工序，按计划顺序入队。', 'Click the processes in your planned order.')}</p>}
        </div>
      </section>
      <p className="metro-control-note">{t(lang, '两列数据均为 电芯 / 冷却券。队列只是方案，不会预先占用资源。点击已入队工序可撤下。', 'Pairs read Cells / Coolant passes. A queue is a plan, not an allocation. Click a queued process to remove it.')}</p>
    </div>
  )
}

function ControlPanel({ draft, setDraft, disabled, lang }: PanelProps) {
  const queue = parseControl(draft) ?? []
  const totals = busUse(queue)
  function assign(station: typeof stationIds[number], lane: 'L' | 'R') {
    const current = queue.find(value => value.station === station)
    if (current?.lane === lane) return
    setDraft(packControl(
      current ? queue.map(step => step.station === station ? { station, lane } : step) : [...queue, { station, lane }],
    ))
  }
  return (
    <div className="metro-control-panel">
      <div className="metro-control-banner">
        <div>
          <p>R02 / MAIN SWITCHBOARD</p>
          <strong>{t(lang, '启动队列 · 左右总线', 'Startup sequence · Dual bus')}</strong>
        </div>
        <div className="metro-control-buses" aria-label={t(lang, '总线负载', 'Bus loads')}>
          {(['L', 'R'] as const).map(lane => (
            <div key={lane} data-overload={totals[lane] > capacities[lane]}>
              <span>{lane}</span><code>{totals[lane]} / {capacities[lane]}</code>
              {totals[lane] > capacities[lane] && <strong aria-label={t(lang, '过载', 'Overload')}>!</strong>}
            </div>
          ))}
        </div>
      </div>
      <dl className="metro-control-records" aria-label={t(lang, '维修档案副本', 'Service record copies')}>
        <div><dt>P16 · {t(lang, '调度协议', 'Protocol')}</dt><dd>{t(lang, '先稳压再起吊', 'Stabilize before hoisting')}</dd></div>
        <div><dt>P20 · {t(lang, '总线标定', 'Bus calibration')}</dt><dd><code>L=3, R=5</code></dd></div>
        <div><dt>R01/P15 · {t(lang, '参考帧', 'Service frame')}</dt><dd><code>{relayFrame}</code>　<small>K → L · H → R</small></dd></div>
      </dl>
      <div className="metro-control-stations" role="group" aria-label={t(lang, '机件接线', 'Machine wiring')}>
        {cabinet.map(station => {
          const active = queue.find(step => step.station === station)?.lane
          return (
            <article key={station}>
              <div className="metro-control-station-name">
                <b>{station}</b><span>{name(lang, stationNames[station])}</span>
              </div>
              <div className="metro-control-station-cost">{t(lang, '成本', 'Cost')} <strong>{stations[station].cost}</strong></div>
              <div className="metro-control-lanes" role="group" aria-label={name(lang, stationNames[station])}>
                {(['L', 'R'] as const).map(lane => (
                  <button type="button" key={lane} data-control-job={station} data-control-lane={lane}
                    aria-pressed={active === lane} disabled={disabled}
                    aria-label={name(lang, stationNames[station]) + ' / ' + lane}
                    onClick={() => assign(station, lane)}>{lane}</button>
                ))}
              </div>
            </article>
          )
        })}
      </div>
      <section className="metro-control-queue" aria-label={t(lang, '启动沙盘', 'Startup rehearsal')}>
        <span>{t(lang, '启动沙盘', 'STARTUP REHEARSAL')}</span>
        <div>
          {queue.map(({ station, lane }, i) => (
            <button type="button" key={station} data-control-remove={station} disabled={disabled}
              aria-label={t(lang, '移除 ' + station, 'Remove ' + station)}
              onClick={() => setDraft(packControl(queue.filter(step => step.station !== station)))}>
              <small>{String(i + 1).padStart(2, '0')}</small><b>{station} / {lane}</b>
            </button>
          ))}
          {!queue.length && <p>{t(lang, '点击机件的 L 或 R 可接线并入队。', 'Choose L or R on a machine to wire and queue it.')}</p>}
        </div>
      </section>
      <p className="metro-control-note">{t(lang, '换侧不改变队列位置；点击沙盘里的机件可撤下，然后重新排到末位。', 'Switching buses keeps queue position. Remove a machine from the rehearsal to put it at the end again.')}</p>
    </div>
  )
}

export const controlDevices: readonly Device[] = [
  {
    id: 'P19', ...deadlockBrief, initial: '', solution: deadlockSolution,
    check: draft => deadlockFeedback(checkDeadlock(draft)), Panel: DeadlockPanel,
  },
  {
    id: 'P25', ...controlBrief, initial: '', solution: controlSolution,
    check: draft => controlFeedback(checkControl(draft)), Panel: ControlPanel,
  },
]
