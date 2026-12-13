import { useId } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device.ts'
import type { SealPlace, StationId } from './rules.ts'
import {
  archiveOptions, checkRecovery, enqueueStation, recoveryArchive, recoveryDraft, recoveryInitial, recoverySolution,
  removeStation, selectArchive, sources, stations, turnSeal,
} from './rules.ts'
import './style.css'

const t = (lang: PanelProps['lang'], pair: Pair) => pair[lang === 'zh' ? 0 : 1]
const places = ['tens', 'ones'] as const

function RecoveryPanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const plan = recoveryDraft(draft)
  const verdict = checkRecovery(draft)
  const marker = 'zero-recovery-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const action = (value: string) => { if (!disabled && value !== draft) setDraft(value) }
  const labelDial = (part: SealPlace) => part === 'tens' ? t(lang, ['十位', 'Tens']) : t(lang, ['个位', 'Ones'])

  return <div className="zero-recovery">
    <div className="zr-head"><span>R04 / ZERO · RECOVERY CONSOLE</span>
      <strong>{t(lang, ['队列', 'QUEUED'])} {plan.order.length} / 7</strong>
    </div>
    <section className="zr-archive" aria-label={t(lang, ['旧章档案与候选记录', 'Archived clues and candidate records'])}>
      {sources.map((source, index) => <div key={source.id} className="zr-bank">
        <b>{source.label}</b>
        <p>{t(lang, source.fact)}</p>
        <div role="group" aria-label={source.label + ' · ' + t(lang, ['挑选档案', 'Select a record'])}>
          {archiveOptions[index]?.map(option => <button type="button" key={option.id}
            data-zero-evidence={option.id} aria-pressed={plan.evidence[index] === option.id} disabled={disabled}
            aria-label={option.id + ' · ' + option.mark}
            onClick={() => action(selectArchive(draft, source.id, option.id))}>
            <strong>{option.id}</strong><code>{option.mark}</code>
          </button>)}
        </div>
      </div>)}
    </section>

    <section className="zr-route" aria-label={t(lang, ['重启依赖图', 'Recovery dependency graph'])}>
      <div className="zr-band"><span>{t(lang, ['依赖图 · 从先到后点选', 'DEPENDENCY GRAPH · QUEUE FIRST TO LAST'])}</span>
        <button type="button" data-zero-clear-order disabled={disabled || plan.order.length === 0}
          onClick={() => action(removeStation(draft, true))}>{t(lang, ['清空队列', 'Clear queue'])}</button>
      </div>
      <div className="zr-graph">
        <svg aria-hidden="true" viewBox="0 0 1000 140" preserveAspectRatio="none">
          <defs><marker id={marker} markerUnits="strokeWidth" markerWidth="5" markerHeight="5"
            refX="4" refY="2.5" orient="auto">
            <path d="M0 0 L5 2.5 L0 5 Z" fill="currentColor" />
          </marker></defs>
          {stations.flatMap(node => {
            const dependencies: readonly StationId[] = node.before
            return dependencies.map(dep => {
              const prior = stations.find(item => item.id === dep)!
              return <line key={dep + node.id}
                data-queued={plan.order.includes(dep) && plan.order.includes(node.id)}
                x1={prior.x * 10 + 55} y1={prior.y * 1.4} x2={node.x * 10 - 58} y2={node.y * 1.4}
                markerEnd={'url(#' + marker + ')'} />
            })
          })}
        </svg>
        {stations.map(node => {
          const index = plan.order.indexOf(node.id)
          const deps = node.before.join(' / ') || '—'
          return <button key={node.id} type="button" data-zero-node={node.id} data-queued={index >= 0}
            disabled={disabled || index >= 0} style={{ left: node.x + '%', top: node.y + '%' }}
            aria-label={node.id + ' · ' + t(lang, node.name) + ' · ' + t(lang, ['前置：', 'Requires: ']) + deps}
            onClick={() => action(enqueueStation(draft, node.id))}>
            <b>{node.id}{index >= 0 && <sup>#{index + 1}</sup>}</b><small>{t(lang, node.name)}</small>
          </button>
        })}
      </div>
      <div className="zr-band">
        <span>{t(lang, ['启动队列', 'START QUEUE'])}</span>
        <button type="button" data-zero-undo-order disabled={disabled || plan.order.length === 0}
          onClick={() => action(removeStation(draft))}>{t(lang, ['撤销末项', 'Undo last'])}</button>
      </div>
      <ol className="zr-slots" aria-label={t(lang, ['启动队列顺序', 'Boot order'])}>
        {stations.map((node, index) => <li key={node.id} data-zero-plan-slot={index + 1}
          data-value={plan.order[index] ?? '.'}>
          <small>0{index + 1}</small><b>{plan.order[index] ?? '·'}</b>
        </li>)}
      </ol>
    </section>

    <section className="zr-seal" aria-label={t(lang, ['校验盘', 'Checksum dials'])}>
      <div><span>{t(lang, ['封印校验', 'SEAL CHECKSUM'])}</span>
        <p>{t(lang, ['通道号 + 左右总线容量 + 钟差秒数。', 'Channel + both bus capacities + offset in seconds.'])}</p></div>
      <div className="zr-dials">
        {places.map((place, index) => <div key={place} data-zero-seal={place} data-value={plan.seal[index]}>
          <button type="button" data-zero-turn="minus" aria-label={labelDial(place) + ' −1'} disabled={disabled}
            onClick={() => action(turnSeal(draft, place, -1))}>−</button>
          <output aria-label={labelDial(place)}>{plan.seal[index]}</output>
          <button type="button" data-zero-turn="plus" aria-label={labelDial(place) + ' +1'} disabled={disabled}
            onClick={() => action(turnSeal(draft, place, 1))}>+</button>
        </div>)}
      </div>
    </section>
    <p className="zr-feedback" role="status" data-zero-feedback data-ready={verdict === true}>
      {verdict === true ? t(lang, ['档案、顺序和校验盘均吻合，可提交。', 'Archives, boot order, and checksum agree. Ready to submit.'])
        : t(lang, verdict)}
    </p>
  </div>
}

export const recoveryDevices: readonly Device[] = [{
  id: 'P36', title: ['零号恢复', 'Zero Recovery'], difficulty: 'D5',
  goal: ['把三个区域的旧档案、七步恢复队列和封印校验合在一起，提交复线方案。', 'Assemble the three sector records, a seven-step recovery queue, and the checksum seal.'],
  rules: [
    ['三个区域的固定备份已印在面板内，不需要重打前章。每个区域选一份所有字段都一致的记录。', 'Fixed copies of the earlier clues are printed above each group. No earlier chapter is needed. Match every field in one record per sector.'],
    ['箭头从前置设备指向后续设备：先隔离旧表，稳压再升桥，校时再验版；桥梁和版本就绪后才能回绑索引，重连最后。', 'Arrows point from prerequisite to successor. Isolate the table, stabilize before raising the bridge, and correct the clock before verifying the edition. Rebind after the bridge and edition are ready. Reconnect last.'],
    ['每个节点只排一次。校验和值为通道号、左右总线容量及钟差秒数相加；两个数字分别拨动。', 'Queue each node once. Add the channel, both bus capacities, and the offset in seconds for the two-digit seal. Adjust each digit separately.'],
  ],
  hints: [
    ['先读每组上方的档案摘要。左列找通道与帧，中列找双总线和来源，右列找可信日志和钟差。', 'Read the archive summary above each group. Match the channel and frame, both buses and source, then the trusted log and offset.'],
    ['只看数字总和会被误导：L4 加 R4 也等于 8，但不是档案里的 L3 与 R5。', 'Totals can mislead: L4 and R4 also add to 8, but the archive records L3 and R5.'],
    ['图中 I 没有前置条件，隔离后可走上方桥梁支线或下方时钟支线。', 'I has no prerequisite. After isolation, either the bridge or clock branch can proceed.'],
    ['H 要等 S，V 要等 T，R 则必须同时等 H 与 V；最后才排 C。', 'H follows S and V follows T. Both H and V must precede R; queue C last.'],
    ['封印只加数值：11 + 3 + 5 + 14。不要把帧编号或日志版本算入。', 'For the seal, add 11 + 3 + 5 + 14. Do not include the frame ID or log edition.'],
    ['档案 A、B、C；恢复可按 I → S → H → T → V → R → C；校验盘调到 33。', 'Select A, B, and C; one valid queue is I → S → H → T → V → R → C; set the seal to 33.'],
  ],
  archive: recoveryArchive, initial: recoveryInitial, solution: recoverySolution, check: checkRecovery, Panel: RecoveryPanel,
}]
