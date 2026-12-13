import type { Device, Pair } from '../../campaign/device'
import type { ControlResult, DeadlockResult, Process, Station } from './rules'

type Brief = Pick<Device, 'title' | 'difficulty' | 'goal' | 'rules' | 'hints' | 'archive'>

export const processNames = {
  A: ['送料', 'Feeder'],
  B: ['焊接', 'Welder'],
  C: ['冲压', 'Press'],
  D: ['输送', 'Conveyor'],
  E: ['装箱', 'Packer'],
} as const satisfies Record<Process, Pair>

export const stationNames = {
  S: ['稳压', 'Regulator'],
  B: ['轴承预润滑', 'Bearing prime'],
  H: ['起吊', 'Hoist'],
  C: ['冷却', 'Coolant'],
  T: ['发射器', 'Transmitter'],
} as const satisfies Record<Station, Pair>

export const deadlockBrief = {
  title: ['死锁之城', 'City in Deadlock'],
  difficulty: 'D3',
  goal: ['模拟一条安全的完工序列，释放所有工序占有的资源。', 'Find a safe completion order that releases every process’s held resources.'],
  rules: [
    ['有两类资源：电芯、冷却券。每个工序的剩余需求 = 最大需求 − 已持有。两项要分别计算。', 'There are two resources: cells and coolant passes. Extra needed = maximum minus held, calculated separately.'],
    ['池内的两类资源都至少满足下一工序的剩余需求时，才可让它运行至完成。不能只比较资源总和。', 'The next process can finish only if the pool covers both of its extra needs. Do not compare resource totals.'],
    ['完工归还已持有与刚借用的资源。临时借用前后抵消，完工后池中净增该工序原先已持有的数量。', 'Finishing returns both held and borrowed resources. The borrowed amount cancels out, so the pool gains exactly what the process originally held.'],
    ['五项都要且只能完成一次。任何安全顺序都有效。', 'Run all five processes exactly once. Any safe order is valid.'],
  ],
  hints: [
    ['从空闲池读出当前可支配的数量，不要把还被占用的资源提前算入。', 'Start from the available pool. Do not count resources that are still held.'],
    ['对每个工序分别计算两类资源的「最大 − 已持」。', 'Subtract held from maximum for both resources on each process.'],
    ['开局池是 1/1。A 或 D 都能先完工，但 B 缺冷却券。', 'The starting pool is 1/1. A or D can finish first, while B is short on coolant.'],
    ['A 归还 1/0，D 归还 1/1。两项先完成后，可用池是 3/2。', 'A returns 1/0 and D returns 1/1. After both finish, the pool has 3/2.'],
    ['余额为 3/2 时，B、C、E 的剩余需求都已可满足。', 'With 3/2 available, the pool covers the needs of B, C, and E.'],
    ['例如按 A → D → B → C → E 排队并验证。', 'For example, queue and verify A → D → B → C → E.'],
  ],
  archive: ['五车间进入安全状态；归还后资源池共 5 电芯、5 冷却券。', 'All five shops can finish safely, leaving 5 cells and 5 coolant passes in the pool.'],
} as const satisfies Brief

export const controlBrief = {
  title: ['机械主控', 'Mechanical Master Control'],
  difficulty: 'D5',
  goal: ['同时恢复五台设备的启动次序与双总线配电，重新点亮机械都市。', 'Recover both the startup sequence and the two-bus wiring for five machines to relight the city.'],
  rules: [
    ['P16 协议：先稳压 S 再起吊 H。轴承 B 必须在起吊前预润滑；冷却 C 在稳压后才能启动。', 'P16 protocol: stabilize with S before hoisting with H. Prime bearing B before H, and start coolant C after S.'],
    ['先启动起吊 H 与冷却 C，再发送 T。五台设备各启动一次，起吊 H 和轴承 B 接不同侧总线。', 'Start both H and C before transmitting with T. Start each machine once. H and B must use different buses.'],
    ['P20 标定：L 总容量 3，R 总容量 5；各机件按铭牌成本消耗所接一侧，启动后不退回。', 'P20 calibration: L has capacity 3 and R has 5. Each machine permanently draws its rated cost from its assigned bus.'],
    ['R01/P15 维修参考帧 27KH：最后一位用于发送总线选择。尾位 K 为 L，尾位 H 为 R。只对发射器 T 应用。', 'R01/P15 service frame 27KH: use its last character to select the transmitter bus. A tail of K means L; a tail of H means R. This applies only to T.'],
  ],
  hints: [
    ['先挑不会违反启动先后的序列，再看同一队列中的配电。', 'Find a valid startup order first, then wire the machines in that queue.'],
    ['S 与 B 都在 H 前，C 可以在 H 前或后，但也在 S 后。T 必须最后。', 'S and B both precede H. C can run on either side of H, but only after S. T has to be last.'],
    ['成本合计 8，等于两总线总容量，所以 L、R 都必须刚好占满。', 'Costs sum to 8, the combined capacity. Both buses must end up full.'],
    ['四字符帧只看末尾 H，所以 T 占用 R 的 1 个单位。', 'Use only the trailing H in the four-character frame: T takes one unit of R.'],
    ['一种接法是把整条 L 留给 H。其他四台设备恰好占满 R。', 'One wiring solution gives H the whole L bus. The other four machines exactly fill R.'],
    ['可按 S/R → B/R → H/L → C/R → T/R 启动并验证。', 'One complete plan is S/R → B/R → H/L → C/R → T/R.'],
  ],
  archive: [
    '机械都市重启成功。急停日志早于本地断电，发送来源标记为 R03-LAB。',
    'The Mechanical City is online. Its emergency stop predates the power loss; the source is tagged R03-LAB.',
  ],
} as const satisfies Brief

export function deadlockFeedback(result: DeadlockResult): true | Pair {
  if (result.ok) return true
  if (result.issue === 'blocked') {
    const { process, need, balance } = result
    return [
      `${process} 尚需 ${need.join('/')}，池中只有 ${balance.join('/')}。请调整顺序。`,
      `${process} needs ${need.join('/')}, but only ${balance.join('/')} is available. Reorder the queue.`,
    ]
  }
  return result.issue === 'incomplete' ? ['还没为五项工序全部排队。', 'Queue all five processes.']
    : ['队列读不出，检查重复或未知工序。', 'Invalid queue. Check for unrecognized or repeated processes.']
}

export function controlFeedback(result: ControlResult): true | Pair {
  if (result.ok) return true
  switch (result.issue) {
    case 'dependency': return [
      `${result.station} 抢先启动了。必须先启动 ${result.first}。`,
      `${result.station} is too early. Start ${result.first} first.`,
    ]
    case 'budget': return [
      `${result.lane} 总线负荷 ${result.needed}，超过容量 ${result.capacity}。`,
      `Bus ${result.lane} draws ${result.needed}, above its capacity of ${result.capacity}.`,
    ]
    case 'relay': return ['发射器总线不对。按参考帧尾位选择。', 'Wrong bus for the transmitter. Read the service frame’s tail.']
    case 'separate': return ['轴承和起吊不能共用同一侧总线。', 'The bearing and hoist cannot share a bus.']
    case 'incomplete': return ['把五台设备全部接入并排列。', 'Wire and queue all five machines.']
    case 'format': return ['排程读不出，检查重复或未知设备。', 'Invalid plan. Check for unrecognized or repeated machines.']
  }
}
