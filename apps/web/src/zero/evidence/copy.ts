import type { Device, Pair } from '../../campaign/device'
import type { BranchResult, EvidenceResult, Tab } from './rules'

export const tabTitles = {
  A: ['位对', 'Bit pair'], B: ['调度', 'Dispatch'], C: ['钟差', 'Clock'], D: ['路线', 'Route'], F: ['组帧', 'Frame'],
} as const satisfies Record<Tab, Pair>

export const brief = {
  title: ['证据网络', 'The Evidence Network'],
  difficulty: 'D7',
  goal: ['独立鉴定四条证据，按依赖次序发出具有位置校验的 ZERO 审计帧。', 'Verify four independent records and transmit a ZERO audit frame with an order-sensitive signature.'],
  rules: [
    ['A、B、C、D 可任意先后核验。每支选一条档案，再按「核验分支」领取一位十六进制印记。重选会取消此支原有核验。', 'Verify A, B, C and D in any order. Pick a record in each branch and verify it to receive one hex stamp. Reselecting cancels that branch’s verification.'],
    ['组帧时一支用一次，依赖 C→A、A→D、B→D（箭头起点在前）。接受所有符合依赖的次序。', 'Use each branch once. Dependencies are C→A, A→D, B→D (the arrow tail goes first). Every order obeying these dependencies is valid.'],
    ['把四条印记转为 0–15，按队列位置分别乘 1、3、5、7。加总后除以 16 取余，结果作为第五位签名。A–F 表示 10–15。', 'Convert the four stamps to values 0–15. Multiply by 1, 3, 5, 7 in queue order, add them, and use the remainder modulo 16 as the signature. A–F mean 10–15.'],
  ],
  hints: [
    ['先完成任意一个分支。四个核验点互不依赖，没有反馈就看是否按下「核验分支」。', 'Start with any branch. The four checks are independent. Use Verify branch to receive individual feedback.'],
    ['A：先用 XOR=3 排除，再对 u+v 和 u<v。B：次序和左右用量是三个独立条件。', 'For A, check XOR=3, then the sum and u<v. In B, ordering and the two bus capacities are independent checks.'],
    ['C：先把快 14 秒的登记时刻校正。D：先加成本，再对脉冲位做 XOR（偶数个 1 得 0）。', 'In C, subtract the 14-second clock lead. In D, add costs, then XOR the pulse bits (an even count of 1s gives 0).'],
    ['可用档案是 A9、B8、C2、D7。核验后得到 A=5、B=9、C=3、D=C。', 'A9, B8, C2 and D7 verify to A=5, B=9, C=3 and D=C.'],
    ['C 要早于 A。D 要等 A、B，因而最后。把位置重新排列后，签名也要重算。', 'C precedes A. D waits for A and B, so it is last. Recompute the signature if you change the order.'],
    ['例如队列 C→A→B→D，装入 3、5、9、C；3+15+45+84=147，余数为 3。', 'For example, queue C→A→B→D for 3, 5, 9, C. The weighted sum is 3+15+45+84=147, so the remainder is 3.'],
  ],
  archive: [
    'ZERO 审计帧完整回执已封存。独立副本一致：记录错位来自上游时基，四条证据已足以定位源头。',
    'The full ZERO audit receipt is sealed. Independent records agree: the mismatch originated in the upstream clock, and four verified records pinpoint it.',
  ],
} as const satisfies Pick<Device, 'title' | 'difficulty' | 'goal' | 'rules' | 'hints' | 'archive'>

export const branchClues = {
  A: ['档案 R01 副本：两个低位寄存器满足 u XOR v = 3，u+v = 11，且 u<v。', 'R01 archive copy: the two low registers satisfy u XOR v = 3, u+v = 11, and u<v.'],
  B: ['档案 R02 副本：稳压 S 早于起吊 H；L 的容量为 3，R 为 5。C 是冷却，可插在任意位置。', 'R02 archive copy: stabilize S before hoisting H. L holds 3 and R holds 5. C is coolant and may run anywhere.'],
  C: ['档案 R03 副本：ZERO 事件台时 05:46；登记仪快 14 秒。K7 有效台时 [05:42, 05:50)，K8 自 05:50 起。', 'R03 archive copy: bench event ZERO at 05:46. The logger leads by 14 s. K7 is valid [05:42, 05:50) by bench time; K8 starts at 05:50.'],
  D: ['ZERO 本地地图：从 S 沿有向边到 T，总成本不超过 4，沿路脉冲位 XOR 为 1。', 'Local ZERO map: follow directed edges from S to T with cost at most 4 and XOR of all pulse bits equal to 1.'],
} as const

const branchIssues = {
  empty: ['先选一个候选档案。', 'Select a candidate record first.'],
  xor: ['位对的 XOR 不是 3。', 'The pair does not XOR to 3.'],
  sum: ['位对的和不是 11。', 'The pair does not sum to 11.'],
  order: ['顺序规则未满足。核对本分支的先后关系。', 'The ordering rule is not met. Check this branch’s ordering clue.'],
  power: ['至少一侧总线超出容量。', 'At least one bus exceeds its capacity.'],
  source: ['记录不来自 ZERO。', 'The record is not from ZERO.'],
  clock: ['登记时刻减去钟差后，与事件台时不符。', 'After subtracting the lead, the logger time does not match the event.'],
  version: ['校正时刻与档案版本不符。', 'The version does not match the corrected time.'],
  edge: ['路线中至少一条边不存在。', 'At least one directed edge is absent.'],
  cost: ['路径成本超过 4。', 'The route costs more than 4.'],
  pulse: ['脉冲位 XOR 不等于 1。', 'The pulse bits do not XOR to 1.'],
} as const
export function branchFeedback(result: BranchResult): Pair {
  return result.ok ? [`已核验。印记 ${result.nibble}。`, `Verified. Stamp ${result.nibble}.`] : branchIssues[result.issue]
}

const evidenceIssues = {
  format: ['证据草稿损坏，重置后可重排。', 'The evidence draft is invalid. Reset it to build a new frame.'],
  seals: ['还有分支尚无有效核验印记。', 'At least one branch lacks a verified stamp.'],
  incomplete: ['帧需包含四支及一位签名。', 'The frame needs all four branches and a signature digit.'],
  dependencies: ['组帧顺序违反依赖；对照三条箭头。', 'The frame order breaks a dependency. Check the three arrows.'],
  signature: ['签名不匹配。用当前队列位置依次加权，最后模 16。', 'Signature mismatch. Weight the digits in the current order, then take the remainder modulo 16.'],
} as const
export function evidenceFeedback(result: EvidenceResult): true | Pair {
  return result.ok ? true : evidenceIssues[result.issue]
}
