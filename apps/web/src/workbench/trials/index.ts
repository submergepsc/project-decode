import type { Block, Edge, Graph, Result, Trial, TrialCase, Value } from '../types.ts'
import { runGraph } from '../graph/index.ts'

const block = (id: string, type: string, x: number, y: number, param = ''): Block => ({ id, type, x, y, param })
const edge = (fromNode: string, toNode: string, toPort = 'in'): Edge => ({ fromNode, fromPort: 'out', toNode, toPort })
function graph(nodes: readonly Block[], edges: readonly Edge[], outputs: readonly string[]): Graph {
  return { nodes: nodes.map(node => ({ ...node })), edges: edges.map(link => ({ ...link })), outputs: [...outputs] }
}
const reverseNodes = [
  block('n1', 'bytes', 14, 115, '65,66,67'), block('n2', 'reverse', 187, 115),
  block('n3', 'ascii', 360, 115), block('n4', 'output', 536, 115),
]
const reverseStart = [edge('n1', 'n2')]
const mergeNodes = [
  block('n1', 'bytes', 14, 28, '5,1,3'), block('n2', 'bytes', 14, 212, '8,9'),
  block('n3', 'sort', 186, 28), block('n4', 'reverse', 186, 212),
  block('n5', 'concat', 358, 106), block('n6', 'output', 536, 106),
]
const mergeStart = [edge('n1', 'n3'), edge('n4', 'n5', 'b'), edge('n5', 'n6')]
const forkNodes = [
  block('n1', 'bytes', 14, 72, '65,66,67'), block('n2', 'int', 14, 226, '1'),
  block('n3', 'xor', 214, 26), block('n4', 'checksum', 214, 214),
  block('n5', 'output', 465, 26), block('n6', 'output', 465, 214),
]
const forkStart = [edge('n2', 'n3', 'key'), edge('n4', 'n6')]

export const trials: readonly Trial[] = [
  {
    id: 't1',
    title: ['逆向信标', 'Reverse Beacon'],
    goal: ['信标从尾端读出了 ASCII 字节。先把字节倒序，再译成文本；空输入也须产生空文本。', 'The beacon reads ASCII bytes from the wrong end. Reverse the bytes before decoding them. An empty input must produce empty text.'],
    hints: [
      ['观察第一个信标：65、66、67 对应 A、B、C。', 'Inspect the first beacon: 65, 66 and 67 correspond to A, B and C.'],
      ['反转操作处理字节顺序；ASCII 转换负责类型变化。', 'Reverse handles byte order. ASCII decoding changes the data type.'],
      ['把反转节点的 ByteArray 输出接入 ASCII 节点。', 'Connect the Reverse node’s ByteArray output to the ASCII node.'],
      ['输出终端要接收 ASCII 的 Text，而非反转节点的 ByteArray。', 'The terminal needs ASCII’s Text output, not Reverse’s ByteArray.'],
      ['只要接通 ASCII 的两端，起始图里已有的字节输入线就能继续使用。', 'Both missing wires are on ASCII; the existing byte input can stay in place.'],
      ['可用方案：n1 字节 → n2 反转 → n3 ASCII → n4 输出。', 'One valid graph: n1 Bytes → n2 Reverse → n3 ASCII → n4 Output.'],
    ],
    start: graph(reverseNodes, reverseStart, ['n4']),
    solution: graph(reverseNodes, [...reverseStart, edge('n2', 'n3'), edge('n3', 'n4')], ['n4']),
    cases: [
      { label: ['公开 · 入口信标', 'Public · Intake beacon'], feeds: { n1: '65,66,67' }, expected: ['CBA'] },
      { label: ['边界 · 空信标', 'Edge · Empty beacon'], feeds: { n1: '' }, expected: [''] },
      { label: ['边界 · 单字节', 'Edge · Single byte'], feeds: { n1: '90' }, expected: ['Z'] },
      { label: ['变体 · 标点与重复字符', 'Variant · Punctuation and repeats'], feeds: { n1: '65,32,66,65,33' }, expected: ['!AB A'] },
    ],
  },
  {
    id: 't2',
    title: ['双轨汇流', 'Two-Lane Merge'],
    goal: ['将左路字节按数值升序排列，把右路按原顺序反转，再让左路领先合并；重复值必须保留。', 'Sort the left stream numerically, reverse the right stream, then concatenate left before right without losing duplicates.'],
    hints: [
      ['左右两路各自整理，不能把全部数据合起来再排序。', 'Process the streams independently. Do not combine them and then sort everything.'],
      ['左路是升序排序；右路只反转位置，不比较数值大小。', 'Sort left ascending. Reverse the positions on the right without comparing values.'],
      ['拼接节点的 A 端口内容在前，B 端口内容在后。', 'Concat puts input A first and input B after it.'],
      ['公开记录中右路 8、9 的结果为 9、8；左路 5、1、3 变为 1、3、5。', 'The public right stream 8,9 becomes 9,8. Left stream 5,1,3 becomes 1,3,5.'],
      ['右路还缺从 n2 到 n4 的线；左路还缺从 n3 到 n5 的 A 线。', 'The right side needs n2 to n4, and the left side needs n3 to input A of n5.'],
      ['可用方案：n1→n3→n5:A、n2→n4→n5:B、n5→n6。', 'One valid graph: n1→n3→n5:A, n2→n4→n5:B, n5→n6.'],
    ],
    start: graph(mergeNodes, mergeStart, ['n6']),
    solution: graph(mergeNodes, [...mergeStart, edge('n2', 'n4'), edge('n3', 'n5', 'a')], ['n6']),
    cases: [
      { label: ['公开 · 调度样本', 'Public · Dispatch sample'], feeds: { n1: '5,1,3', n2: '8,9' }, expected: [[1, 3, 5, 9, 8]] },
      { label: ['边界 · 左路为空', 'Edge · Empty left lane'], feeds: { n1: '', n2: '2,7,4' }, expected: [[4, 7, 2]] },
      { label: ['边界 · 右路为空', 'Edge · Empty right lane'], feeds: { n1: '20,3,3,0', n2: '' }, expected: [[0, 3, 3, 20]] },
      { label: ['变体 · 乱序与高位字节', 'Variant · Mixed order and high bytes'], feeds: { n1: '255,11,2,2', n2: '5,1,9,4' }, expected: [[2, 2, 11, 255, 4, 9, 1, 5]] },
    ],
  },
  {
    id: 't3',
    title: ['掩码回传', 'Masked Return'],
    goal: ['分别输出用整数掩码逐字节 XOR 的新包，以及原始包的字节和模 256。两支必须读同一份原始数据。', 'Output the bytes XOR-masked by the integer key, then the sum of the original bytes modulo 256. Both branches must read the same original input.'],
    hints: [
      ['输出顺序是掩码后的字节，再是原包校验值。', 'The first output is the masked bytes. The second is the original checksum.'],
      ['同一个输出端口可以同时接向两支。', 'A single output port can feed both branches.'],
      ['XOR 的数据端口要字节包，密钥端口要整数。', 'XOR needs the byte array on its data input and the integer on its key input.'],
      ['校验节点应接原始字节，不应接 XOR 的结果。', 'Feed Checksum the original bytes, not the output of XOR.'],
      ['n1 的输出同时接向 n3 的数据端与 n4；保留 n2 到密钥端的线。', 'Wire n1 to both the data input of n3 and n4. Keep the key wire from n2.'],
      ['可用方案：n1→n3:in 与 n4:in；n2→n3:key；n3→n5、n4→n6。', 'One valid graph: n1→n3:in and n4:in; n2→n3:key; n3→n5, n4→n6.'],
    ],
    start: graph(forkNodes, forkStart, ['n5', 'n6']),
    solution: graph(forkNodes, [...forkStart, edge('n1', 'n3'), edge('n1', 'n4'), edge('n3', 'n5')], ['n5', 'n6']),
    cases: [
      { label: ['公开 · 回传样本', 'Public · Return sample'], feeds: { n1: '65,66,67', n2: '1' }, expected: [[64, 67, 66], 198] },
      { label: ['边界 · 空包', 'Edge · Empty packet'], feeds: { n1: '', n2: '255' }, expected: [[], 0] },
      { label: ['边界 · 校验值溢出一字节', 'Edge · Checksum wraps beyond one byte'], feeds: { n1: '255,0,255,1', n2: '255' }, expected: [[0, 255, 0, 254], 255] },
      { label: ['变体 · 更换数据和密钥', 'Variant · New payload and key'], feeds: { n1: '10,20,30,120', n2: '170' }, expected: [[160, 190, 180, 210], 180] },
    ],
  },
]

function equal(a: unknown, b: unknown): boolean {
  return Array.isArray(a) || Array.isArray(b)
    ? Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => equal(value, b[i]))
    : a === b
}

const mismatch = (test: TrialCase, output: number): Result<never> => ({
  ok: false,
  code: 'TRIAL_OUTPUT',
  message: [`${test.label[0]}：输出 ${output} 的值不匹配。`, `${test.label[1]}: output ${output} has a different value.`],
})

export function checkTrial(g: Graph, trial: Trial): Result<number> {
  for (const test of trial.cases) {
    const result = runGraph(g, test.feeds)
    if (!result.ok) return { ...result, message: [`${test.label[0]}：${result.message[0]}`, `${test.label[1]}: ${result.message[1]}`] }
    const actual: readonly Value[] = result.value.outputs
    if (actual.length !== test.expected.length) return {
      ok: false, code: 'TRIAL_OUTPUT_COUNT',
      message: [`${test.label[0]}：输出数量不匹配。`, `${test.label[1]}: the number of outputs does not match.`],
    }
    for (let index = 0; index < actual.length; index++) {
      if (!equal(actual[index], test.expected[index])) return mismatch(test, index + 1)
    }
  }
  return { ok: true, value: trial.cases.length }
}
