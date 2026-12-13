import { useState } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device.ts'
import {
  chainArchive, chainCards, chainDraft, chainInitial, chainSolution, checkChain, checkRoute,
  fitCard, packets, placePort, routeArchive, routeCards, routeDraft, routeInitial, routeSolution, stages,
} from './rules.ts'
import type { CardId, PacketId, PortId, StageId } from './rules.ts'
import './style.css'

const t = (lang: PanelProps['lang'], pair: Pair) => pair[lang === 'zh' ? 0 : 1]
const address = (last: number) => '192.0.2.' + last

function RoutePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const table = routeDraft(draft)
  const [selected, select] = useState<PacketId | null>(null)
  const open = packets.find((_, i) => table[i] === '.')
  const active = selected ?? open?.id ?? 'A'
  const activeIndex = packets.findIndex(packet => packet.id === active)
  const count = table.replaceAll('.', '').length
  const verdict = checkRoute(table)
  const assign = (port: PortId | '.') => {
    if (disabled) return
    const next = placePort(table, active, port)
    if (next !== table) setDraft(next)
    select(null)
  }
  return <div className="lab-kernel lab-kernel-route">
    <div className="lk-header">
      <span>R03 / TEST-NET · ROUTE DESK</span>
      <strong>{t(lang, ['已分配', 'ROUTED'])} {count} / 3</strong>
    </div>
    <p className="lk-offline">
      {t(lang, ['纸面演练：地址仅是网段标签，不会发送数据。', 'Tabletop simulation: addresses are labels. No traffic is sent.'])}
    </p>
    <div className="lk-route-board">
      <section className="lk-tray">
        <div className="lk-label"><span>{t(lang, ['数据包 · 点击选择', 'PACKETS · SELECT ONE'])}</span></div>
        <div className="lk-packets" role="group" aria-label={t(lang, ['待选数据包', 'Queued packets'])}>
          {packets.map((packet, index) => <button type="button" key={packet.id}
            data-kernel-packet={packet.id} data-port={table[index]} aria-pressed={packet.id === active}
            disabled={disabled} onClick={() => select(packet.id)}>
            <small>{packet.id} · {t(lang, packet.label)}</small>
            <b>{address(packet.last)}</b>
            <code>{table[index] === '.' ? '→ —' : '→ ' + table[index]}</code>
          </button>)}
        </div>
        <button type="button" className="lk-clear" data-kernel-unroute disabled={disabled || table[activeIndex] === '.'}
          onClick={() => assign('.')}>{t(lang, ['清除所选出口', 'Clear the selected port'])}</button>
      </section>
      <section className="lk-tray">
        <div className="lk-label"><span>{t(lang, ['路由表 · 点击分配', 'ROUTES · PATCH A PORT'])}</span></div>
        <div className="lk-route-list" role="group" aria-label={t(lang, ['路由端口', 'Route ports'])}>
          {routeCards.map(card => <button type="button" key={card.port}
            data-kernel-port={card.port} data-patched={table[activeIndex] === card.port}
            onClick={() => assign(card.port)} disabled={disabled}>
            <strong>{card.port}</strong><code>{address(card.start)}<b>/{card.prefix}</b></code>
          </button>)}
        </div>
      </section>
    </div>
    <div className="lk-foot">
      <p>{t(lang, ['前缀块大小：/27 = 32 · /29 = 8 · /30 = 4', 'Prefix block sizes: /27 = 32 · /29 = 8 · /30 = 4'])}</p>
      <p role="status" data-kernel-route-feedback data-ready={verdict === true}>
        {verdict === true ? t(lang, ['三个出口都符合最长前缀，可以提交。', 'All three use the longest matching prefix. Ready to submit.'])
          : t(lang, verdict)}
      </p>
    </div>
  </div>
}

function CompilePanel({ lang, draft, setDraft, disabled }: PanelProps) {
  const chain = chainDraft(draft)
  const [selected, select] = useState<StageId | null>(null)
  const first = stages.find((_, index) => chain[index] === '.')
  const active = selected ?? first?.id ?? 'out'
  const activeIndex = stages.findIndex(stage => stage.id === active)
  const verdict = checkChain(chain)
  const linked = chain.replaceAll('.', '').length
  const phase = (id: StageId) => t(lang, stages.find(stage => stage.id === id)!.label)
  const add = (card: CardId | '.') => {
    if (disabled) return
    const next = fitCard(chain, active, card)
    if (next !== chain) setDraft(next)
    select(null)
  }
  return <div className="lab-kernel lab-kernel-compile">
    <div className="lk-header">
      <span>R03 / STATIC COMPILER EXHIBIT</span>
      <strong>{t(lang, ['已拼合', 'LINKED'])} {linked} / 5</strong>
    </div>
    <div className="lk-source">
      <span>{t(lang, ['展台源片段', 'EXHIBIT SOURCE'])}</span><code>2 + 3 * 4</code>
      <small>{t(lang, ['只移动预制卡片，不运行代码。', 'Only arrange printed cards. No code runs.'])}</small>
    </div>
    <div className="lk-label"><span>{t(lang, ['流水线 · 先点槽位', 'PIPELINE · SELECT A SLOT'])}</span>
      <button className="lk-clear" type="button" data-kernel-clear
        disabled={disabled || chain[activeIndex] === '.'} onClick={() => add('.')}>{t(lang, ['清空所选槽', 'Clear the selected slot'])}</button>
    </div>
    <div className="lk-stages" role="group" aria-label={t(lang, ['编译链阶段', 'Compiler chain stages'])}>
      {stages.map((stage, index) => {
        const card = chainCards.find(option => option.id === chain[index])
        return <button type="button" key={stage.id} data-kernel-stage={stage.id} data-card={chain[index]}
          disabled={disabled} aria-pressed={stage.id === active} onClick={() => select(stage.id)}>
          <small>0{index + 1} · {phase(stage.id)}</small>
          <b>{card ? card.id : '—'}</b>
          {card && <span>{t(lang, card.label)}</span>}
        </button>
      })}
    </div>
    <div className="lk-label lk-card-title"><span>{t(lang, ['候选卡 · 点击放入所选槽', 'CARDS · PATCH THE SELECTED SLOT'])}</span></div>
    <div className="lk-cards" role="group" aria-label={t(lang, ['编译链候选卡', 'Compiler-chain cards'])}>
      {chainCards.map(card => <button type="button" key={card.id} data-kernel-card={card.id}
        data-used={chain.includes(card.id)} disabled={disabled} onClick={() => add(card.id)}>
        <small><b>{card.id}</b> {phase(card.phase)}</small>
        <span>{t(lang, card.label)}</span>
        <code>{card.lines.join('\n')}</code>
      </button>)}
    </div>
    <div className="lk-foot">
      <p role="status" data-kernel-compile-feedback data-ready={verdict === true}>
        {verdict === true ? t(lang, ['五阶段前后吻合，可以提交。', 'All five stages agree. Ready to submit.'])
          : t(lang, verdict)}
      </p>
    </div>
  </div>
}

export const kernelDevices: readonly Device[] = [
  {
    id: 'P26', title: ['虚拟网络', 'Virtual Network'], difficulty: 'D3',
    goal: ['为三张实验包选择最具体的出口，核验 Relay 的转发记录。', 'Choose the most specific egress for all three lab packets and verify Relay’s handoff.'],
    rules: [
      ['地址只用于离线纸面演练。右侧是网段起点与前缀；每个网段从起点起算，包含前缀块大小对应的连续地址。', 'Addresses are for this offline desk only. Each block starts at its displayed address and spans the number of addresses shown for its prefix.'],
      ['目的地址必须落在所选网段内。若多个网段匹配，选数字最大的前缀。', 'The destination must be inside the chosen block. When more than one matches, pick the largest prefix number.'],
      ['先点数据包，再点出口，将三条记录一并提交。', 'Select a packet, assign a port, then submit all three rows.'],
    ],
    hints: [
      ['三个地址的前三段相同，只比较最后一段。', 'The first three fields are identical, so compare the final field.'],
      ['区间两端都算：起点 8、块大小 8，范围就是 8 到 15。', 'Both ends are included: start 8 with a block of 8 covers 8 through 15.'],
      ['A 的 13 同时落在 K 和 N 的区间，前缀 /29 比 /27 更具体。', 'A ends in 13, inside both K and N. The /29 prefix is more specific than /27.'],
      ['Relay 的 27 属于 24 到 31。找这个小区间对应的端口。', 'Relay ends in 27, inside 24 through 31. Find the port for that narrower block.'],
      ['C 的 37 落在 32 到 63 内，也落在 36 到 39 内。比较 /27 和 /30。', 'C ends in 37, in both 32–63 and 36–39. Compare /27 with /30.'],
      ['A 选 N、B 选 V、C 选 S。', 'Assign A to N, B to V, and C to S.'],
    ],
    archive: routeArchive, initial: routeInitial, solution: routeSolution, check: checkRoute, Panel: RoutePanel,
  },
  {
    id: 'P30', title: ['编译链', 'Compiler Chain'], difficulty: 'D4',
    goal: ['拼好展台表达式的五段编译记录，核验最终的整数输出。', 'Reassemble the five compilation records and verify the integer output.'],
    rules: [
      ['词法卡保留源码符号与顺序；语法树卡按乘法先于加法分组。', 'The token card preserves symbols and order. The tree groups multiplication before addition.'],
      ['本题的数字与两个运算都使用整数。中间指令要先得到乘积，再计算总和；可以交换同一个运算的两个操作数。', 'Both operations use integers. IR stores the product before the sum. Swapping operands within the same operation is allowed.'],
      ['每个阶段放一张卡，再核对输出。卡片为预制资料，不执行任何代码。', 'Place one printed card in each stage and verify the output. No code is executed.'],
    ],
    hints: [
      ['词法只辨识符号，不做加法或乘法，也不会打乱排列。', 'Tokenization identifies symbols. It neither calculates nor reorders them.'],
      ['写成树时，最后做的运算是根节点。哪个运算应该先得到结果？', 'The operation performed last becomes the root. Which one must produce a result first?'],
      ['乘积的两个输入是 3 和 4，剩下的 2 交给根节点。', 'The product takes 3 and 4; the remaining 2 belongs to the root operation.'],
      ['这里不是拼接字符串，两个阶段都保留整数。', 'This is not string concatenation. Both arithmetic stages keep integers.'],
      ['I 和 J 的临时变量名和操作数顺序不同，但先乘后加的值完全相同。', 'I and J use different temporaries and operand orders, but both compute the same product and sum.'],
      ['依次放 L、A、T、I（或 J）、O。乘积 12，加 2 得整数 14。', 'Place L, A, T, I (or J), and O. The product is 12; add 2 to get integer 14.'],
    ],
    archive: chainArchive, initial: chainInitial, solution: chainSolution, check: checkChain, Panel: CompilePanel,
  },
]
