import type { Device, Pair } from '../../campaign/device'
import type { AuditResult, LedgerOp, LedgerResult } from './rules'
type Brief = Pick<Device, 'title' | 'difficulty' | 'goal' | 'rules' | 'hints' | 'archive'>

export const opLabel = {
  ax: ['加锁 X', 'Lock X'], aw: ['暂写 X=9', 'Stage X=9'],
  ac: ['提交', 'Commit'], ar: ['回滚', 'Roll back'],
  by: ['加锁 Y', 'Lock Y'], bx: ['加锁 X', 'Lock X'],
  br: ['读取并暂写 X+Y', 'Read and stage X+Y'], bc: ['提交', 'Commit'], bk: ['回滚', 'Roll back'],
} as const satisfies Record<LedgerOp, Pair>

export const ledgerBrief = {
  title: ['事务棋盘', 'Transaction Board'],
  difficulty: 'D3',
  goal: ['按审计要求回滚故障探针，然后合并数据并提交一份有效快照。', 'Roll back the faulty probe, then merge the counters and commit a valid snapshot.'],
  rules: [
    ['记录 X 从 2 开始，Y 从 5 开始。锁是独占的：每格同一时刻只允许一个事务持有。', 'X starts at 2, Y at 5. Locks are exclusive: each cell can have only one holder at a time.'],
    ['探针 A 须先锁 X，暂写 9 后回滚。暂写只进入事务私有区；回滚会丢弃暂写并释放锁。', 'Probe A must lock X, stage 9, and roll back. Staged values stay private; rollback discards them and releases the lock.'],
    ['恢复 B 只有在回滚凭据出现后才能锁 X，但可提前锁 Y。持有两锁时从已提交的格子读取 X 和 Y，暂写 X+Y 到 X。', 'Recovery B may lock Y early, but cannot lock X until rollback is logged. With both locks held, read committed X and Y and stage X+Y for X.'],
    ['最后提交 B：新 X 写入公共格、释放两锁、Y 不改。任何满足这些条件的交错顺序都可通过。', 'Commit B to update public X and release both locks without changing Y. Any valid interleaving is accepted.'],
  ],
  hints: [
    ['区分公共已提交值和事务私有暂写值。', 'Distinguish the public committed value from a private staged value.'],
    ['探针的 9 不应该进入已提交寄存器。', 'The probe’s 9 must never reach the committed register.'],
    ['A 锁 X → 暂写 9 → 回滚，回滚后的 X 仍然是 2。', 'A locks X, stages 9, and rolls back. X remains 2 after rollback.'],
    ['B 可以提前锁 Y，但必须在 A 回滚后取得 X 的锁。', 'B may lock Y early, but it needs A’s rollback receipt before locking X.'],
    ['当两把锁都属 B 时，暂写 2+5，再提交。', 'With both locks held by B, stage 2+5 and commit.'],
    ['一种计划：A 锁 X、暂写、回滚；B 锁 Y、锁 X、读取暂写、提交。', 'One plan: A locks X, stages and rolls back; B locks Y, locks X, reads and stages, then commits.'],
  ],
  archive: ['回滚凭据已见证；已提交快照 X=7、Y=5，两个锁均已释放。', 'Rollback witnessed. The committed snapshot is X=7, Y=5; both locks have been released.'],
} as const satisfies Brief

export const auditBrief = {
  title: ['实验交叉验证', 'Cross-Check the Experiment'],
  difficulty: 'D5',
  goal: ['交叉核验合成遥测、校正时刻与协议档案，只认证一份可信日志。', 'Cross-check synthetic telemetry, corrected time, and protocol records to certify one trusted log.'],
  rules: [
    ['R02 记录的急停来源标记是 R03-LAB，P26 已确认合法入口端口为 V。两项都要一致。', 'R02 names R03-LAB as the emergency stop source; P26 verified input port V. Both must match.'],
    ['P30 的编译值 14 表示记录仪比实验台快 14 秒。在拨钟台将登记时间还原为台时；事件台时为 19:42:08。', 'The compiled value 14 from P30 means the logger is 14 seconds ahead of the bench. Correct to bench time, then match 19:42:08.'],
    ['版本表按校正后的台时查询。窗口含起点，不含终点；登记时间不用于查版本。', 'Look up the version using corrected bench time. Windows include the start and exclude the end. Do not use raw logger time.'],
    ['点击采样柱选中全组的最小值和最大值，形成极差指纹（最大减最小）。日志的平均值和极差均须与全组相符。', 'Mark the minimum and maximum sample bars to capture the span (max minus min). A log must match both the mean and span of the full sample.'],
  ],
  hints: [
    ['从三个旧档案取出来源、端口和钟差，不要立刻选日志。', 'Read the source, port and clock offset from the three records before choosing a log.'],
    ['“记录仪快 14 秒”意味着登记值要减 14 秒。', 'A logger running 14 seconds ahead must be corrected by subtracting 14.'],
    ['修正后的事件时间落在 G4 窗口内，不是 G5。', 'The corrected incident falls within G4, not G5.'],
    ['四个读数的均值为 9；用 6 和 13 标定范围，极差为 7。', 'The mean of the four readings is 9. Mark the endpoints 6 and 13 for a span of 7.'],
    ['把来源、端口、时间、版本和统计值逐列相交。不要把“最像”的几项当成全部。', 'Intersect the source, port, time, version and statistics column by column. A close match is not enough.'],
    ['拨钟 −14 秒，选第一和第四根柱，再认证 RL-61。', 'Dial −14 seconds, mark the first and fourth bars, and certify RL-61.'],
  ],
  archive: [
    '可信日志 RL-61 已认证。14 秒错位并非设备误报，时钟偏移最早出现在标记 ZERO 的源记录。此处停止追踪。',
    'Log RL-61 is certified. The 14-second mismatch was not a local false alarm; the offset first appears in a source record tagged ZERO. This trace stops here.',
  ],
} as const satisfies Brief

const ledgerIssue = {
  format: ['事务草稿损坏，先清空队列。', 'The transaction draft is invalid. Clear the queue.'],
  incomplete: ['计划尚未完成：先回滚 A，再提交已暂写的 B。', 'The plan is incomplete: roll back A and commit the staged update in B.'],
  locked: ['缺少所需锁，或该格已被另一事务持有。', 'The required lock is missing or belongs to another transaction.'],
  write: ['需要先暂写才能执行该操作。', 'Stage a write before this operation.'],
  journal: ['恢复 B 取得 X 锁前，必须先看到探针 A 的回滚凭据。', 'Recovery B needs the rollback receipt from Probe A before locking X.'],
  read: ['读取合并值前，B 必须同时持有 X 与 Y。', 'B needs both X and Y locks to read and merge the counters.'],
  closed: ['该事务已经关闭，本步不能再改它。', 'This transaction is closed and cannot take another operation.'],
  wrongOutcome: ['需要 A 回滚且 B 提交，而非相反。', 'The audit requires A to roll back and B to commit, not the reverse.'],
} as const

export function ledgerFeedback(result: LedgerResult): true | Pair {
  if (result.ok) return true
  const [zh, en] = ledgerIssue[result.issue]
  return result.at === undefined ? [zh, en] : [`第 ${result.at} 步：${zh}`, `Step ${result.at}: ${en}`]
}

const auditIssue = {
  format: ['核验草稿损坏，先重置。', 'The audit draft is invalid. Reset it first.'],
  incomplete: ['请校正拨钟、标出两个采样端点并选取候选。', 'Set the clock correction, mark two sample endpoints, and select a candidate.'],
  clock: ['时钟拨向不对。登记时刻比台时快，需扣除偏移。', 'Wrong clock correction. The logger is ahead, so subtract the offset.'],
  range: ['选中的并非全组的最小和最大读数。', 'The marked bars are not the minimum and maximum of the full sample.'],
  route: ['来源或端口不符，对照 R02 和 P26 档案。', 'Source or port mismatch. Check the R02 and P26 records.'],
  time: ['修正时刻与事件台时不一致。', 'The corrected time does not match the bench incident time.'],
  version: ['版本未覆盖校正后的事件台时。', 'This version was not active at the corrected incident time.'],
  statistics: ['均值或极差与仪表指纹不一致。', 'The mean or span disagrees with the telemetry signature.'],
} as const

export function auditFeedback(result: AuditResult): true | Pair {
  return result.ok ? true : auditIssue[result.issue]
}
