import type { Device, Language, PanelProps } from '../../campaign/device'
import { branchClues, branchFeedback, brief, evidenceFeedback, tabTitles } from './copy'
import {
  bit, branches, checkBranch, checkEvidence, clockRecords, edges, encodeEvidence, evidenceInitial,
  evidenceSolution, hex, parityRecords, parseEvidence, powerRecords, pristine, routeRecords,
} from './rules'
import type { Branch, Tab } from './rules'
import './style.css'

const tr = (lang: Language, zh: string, en: string) => lang === 'zh' ? zh : en
const tabs = [...branches, 'F'] as const
const cards = {
  A: parityRecords.map(({ id, u, v, nibble }) => ({ id, data: [`u=${u}`, `v=${v}`], nibble })),
  B: powerRecords.map(({ id, order, left, right, nibble }) => ({ id, data: [[...order].join('→'), `L=${left}`, `R=${right}`], nibble })),
  C: clockRecords.map(({ id, source, logged, version, nibble }) => ({ id, data: [source, logged, version], nibble })),
  D: routeRecords.map(({ id, path, nibble }) => ({ id, data: [[...path].join('→')], nibble })),
}
const weights = [1, 3, 5, 7] as const

function EvidencePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const locale = lang === 'zh' ? 0 : 1
  const state = parseEvidence(draft) ?? pristine
  const { tab, picks, checked, order } = state
  const current = tab === 'F' ? null : tab
  const branchResult = current ? checkBranch(current, picks[current]) : null
  const stamp = (branch: Branch) => {
    const result = checkBranch(branch, picks[branch])
    return result.ok && (checked & bit(branch)) ? result.nibble : ''
  }
  const switchTab = (target: Tab) => { if (target !== tab) setDraft(encodeEvidence({ ...state, tab: target })) }
  return (
    <div className="zero-ev">
      <div className="zero-ev-header">
        <p>R04 / ZERO / EVIDENCE MESH</p>
        <span>{branches.filter(stamp).length} / 4 {tr(lang, '已核验', 'SEALED')}</span>
      </div>
      <div className="zero-ev-tabs" role="group" aria-label={tr(lang, '独立核验分支', 'Independent audit branches')}>
        {tabs.map(target => (
          <button type="button" key={target} data-evidence-tab={target} aria-pressed={tab === target}
            disabled={disabled} onClick={() => switchTab(target)}>
            <b>{target === 'F' ? 'Σ' : target}</b><span>{tabTitles[target][locale]}</span>
            {target !== 'F' && stamp(target) && <code>{stamp(target)}</code>}
          </button>
        ))}
      </div>
      {current && branchResult ? (
        <div className="zero-ev-branch">
          <p>{branchClues[current][locale]}</p>
          {current === 'D' && (
            <div className="zero-ev-edges" aria-label={tr(lang, '路线边：成本，脉冲', 'Edges: cost, pulse')}>
              {edges.map(({ id, cost, pulse }) => <code key={id}>{[...id].join('→')} <b>{cost}/{pulse}</b></code>)}
            </div>
          )}
          <div className="zero-ev-cards" role="group" aria-label={tr(lang, '候选档案', 'Candidate records')}>
            {cards[current].map(({ id, data, nibble }) => (
              <button type="button" key={id} data-evidence-pick={id} aria-pressed={picks[current] === id}
                disabled={disabled} onClick={() => setDraft(encodeEvidence({
                  ...state, picks: { ...picks, [current]: id }, checked: checked & ~bit(current),
                }))}>
                <b>{id}</b><span>{data.join(' · ')}</span><code>{tr(lang, '候选印', 'Stamp')} {nibble}</code>
              </button>
            ))}
          </div>
          <div className="zero-ev-seal">
            <button type="button" data-evidence-seal={current} disabled={disabled || !picks[current]}
              onClick={() => setDraft(encodeEvidence({ ...state, checked: checked | bit(current) }))}>
              {tr(lang, '核验分支', 'Verify branch')}
            </button>
            {!!(checked & bit(current)) && <p role="status" data-evidence-branch={branchResult.ok ? 'pass' : 'fail'}>
              {branchFeedback(branchResult)[locale]}
            </p>}
          </div>
        </div>
      ) : (
        <div className="zero-ev-frame">
          <div className="zero-ev-deps" aria-label={tr(lang, '依赖图', 'Dependency graph')}>
            <code>C → A → D</code><code>B → D</code>
            <span>{tr(lang, '箭头尾端在前。', 'Arrow tails go first.')}</span>
          </div>
          <div className="zero-ev-stamps" role="group" aria-label={tr(lang, '可入帧印记', 'Stamps available for the frame')}>
            {branches.map(branch => <button type="button" key={branch} data-evidence-node={branch}
              disabled={disabled || !stamp(branch) || order.includes(branch)}
              onClick={() => setDraft(encodeEvidence({ ...state, order: [...order, branch], signature: '' }))}>
              <span>{branch}</span><b>{stamp(branch) || '·'}</b>
            </button>)}
          </div>
          <div className="zero-ev-rack" aria-label={tr(lang, '位置加权队列', 'Position-weighted queue')}>
            {weights.map((weight, i) => {
              const branch = order[i]
              return <div key={weight}>
                <small>×{weight}</small>
                {branch ? <button type="button" data-evidence-remove={branch} disabled={disabled}
                  aria-label={tr(lang, '移除 ', 'Remove ') + branch}
                  onClick={() => setDraft(encodeEvidence({ ...state, order: order.filter(entry => entry !== branch), signature: '' }))}>{stamp(branch) || '·'} <small>{branch}</small></button>
                  : <span>·</span>}
              </div>
            })}
            <div><small>{tr(lang, '签名', 'SIGN')}</small><span className="zero-ev-sign">{state.signature || '·'}</span></div>
          </div>
          <div className="zero-ev-pad" role="group" aria-label={tr(lang, '十六进制签名键', 'Hex signature keys')}>
            {hex.map(digit => <button type="button" key={digit} data-evidence-sig={digit} disabled={disabled}
              aria-pressed={state.signature === digit}
              onClick={() => setDraft(encodeEvidence({ ...state, signature: digit }))}>{digit}</button>)}
          </div>
        </div>
      )}
    </div>
  )
}

export const evidenceDevices: readonly Device[] = [{
  id: 'P40', ...brief, initial: evidenceInitial, solution: evidenceSolution,
  Panel: EvidencePanel, check: draft => evidenceFeedback(checkEvidence(draft)),
}]
