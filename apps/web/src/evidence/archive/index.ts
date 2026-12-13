import type { Archive, Lang, Pair, Sector } from '../types.ts'

export const caseTitle: Pair = ['雾灯馆的十二秒', 'Twelve Seconds at the Foglight Gallery']
export const synopsis: Pair = [
  '闭馆前，模型雾灯从琥珀变成蓝色。现场观察、控制台和计时盘的记录却对不上。五份记录已发放，可以把你认为有关的线索连起来，也可以保留疑问。独立演练不评分、不发奖励，不涉及正式剧情。',
  'Before closing, a model beacon changed from amber to blue. The observation, the console receipt and the clocks tell different stories. All five records are available. Link clues you think relate, or leave the connections unresolved. This standalone exercise has no score, rewards, or campaign spoilers.',
]

export const sample: readonly Archive[] = [
  {
    id: 'D01', sector: 'demo',
    title: ['值班观察', 'Attendant’s Observation'],
    description: [
      '馆钟 21:14:10，模型雾灯还是琥珀色。再次抬头时，馆钟显示 21:14:22，雾灯已呈蓝色。值班员只记下两次观察，没有看到变色的瞬间。',
      'At gallery time 21:14:10 the model beacon was still amber. At 21:14:22 it was blue. The attendant recorded two observations but did not see exactly when it changed.',
    ],
    tags: ['灯色', '琥珀', '现场', 'light', 'amber', 'observation'],
  },
  {
    id: 'D02', sector: 'demo',
    title: ['台钟对照签', 'Bench Clock Comparison'],
    description: [
      '闭馆对照：馆钟 21:14:22，控灯台钟 21:14:10，两个读数同时抄下。这是本晚唯一一次并排对照，较早时刻有没有同样的偏差未经测量。',
      'A closing comparison recorded two simultaneous readings: gallery clock 21:14:22 and lighting bench clock 21:14:10. No earlier side-by-side reading was taken that evening.',
    ],
    tags: ['时钟', '对照', '偏差', 'clock', 'comparison', 'offset'],
  },
  {
    id: 'D03', sector: 'demo',
    title: ['灯色指令回执', 'Light Cue Receipt'],
    description: [
      '台钟 21:14:10：展台预设 E7 的「切换蓝色」指令已进入队列。回执只说明收到指令，不记录灯具实际切换的时刻。',
      'Bench time 21:14:10: the “switch to blue” cue from preset E7 entered the queue. The receipt confirms delivery to the queue, not the moment the beacon changed.',
    ],
    tags: ['灯色', '指令', '回执', 'E7', 'light', 'cue', 'queue'],
  },
  {
    id: 'D04', sector: 'demo',
    title: ['校准卡借还登记', 'Calibration Card Ledger'],
    description: [
      'E7 卡 21:12 借出，21:16 归还，均按馆钟登记。卡盒写着「灯光与音响校准共用」；借卡单没有写明先去了哪一个台。',
      'Card E7 was signed out at 21:12 and returned at 21:16 by gallery time. Its sleeve reads “Shared by lighting and sound calibration.” The ledger does not say which bench used it first.',
    ],
    tags: ['登记', '校准', '借还', 'E7', 'calibration', 'ledger', 'checkout'],
  },
  {
    id: 'D05', sector: 'demo',
    title: ['声音台核对', 'Sound Bench Check'],
    description: [
      '馆钟约 21:14:10，音响台用 E7 测到「三次轻响，随后静音」。记录员在测试结束后补写时间；音响台没有接到灯具颜色反馈。',
      'Around 21:14:10 gallery time, the sound bench logged “three clicks, then silence” while using E7. The operator added the time afterward. The sound bench does not receive the beacon’s color status.',
    ],
    tags: ['音响', '校准', '记录', 'E7', 'sound', 'calibration', 'clicks'],
  },
]

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()

// The input is the already-issued archive collection, not the full campaign catalog.
export function search(rows: readonly Archive[], query: string, sector?: Sector): Archive[] {
  const normalized = normalize(query)
  const terms = normalized ? normalized.split(' ') : []
  return rows.filter(item => {
    if (sector !== undefined && item.sector !== sector) return false
    if (!terms.length) return true
    const fields = [item.id, ...item.title, ...item.description, ...item.tags].map(normalize)
    return terms.every(term => fields.some(field => field.includes(term)))
  })
}

const sectors: Record<Sector, Pair> = {
  demo: ['独立演练', 'Standalone practice'],
  r01: ['R01 数字废墟', 'R01 Digital Ruins'],
  r02: ['R02 机械都市', 'R02 Mechanical City'],
  r03: ['R03 科研禁区', 'R03 Research Exclusion Zone'],
  r04: ['R04 零号空间', 'R04 Zero Space'],
}

// Called with the selected, acquired record. Returns plain text, never HTML.
export function downloadText(item: Archive, lang: Lang): string {
  const i = lang === 'zh' ? 0 : 1
  const field = (zh: string, en: string, text: string) => (i === 0 ? zh + '：' : en + ': ') + text
  return [
    item.title[i],
    field('档案编号', 'Archive ID', item.id),
    field('来源', 'Source', sectors[item.sector][i]),
    ...(item.tags.length ? [field('标签', 'Tags', item.tags.join(i === 0 ? '、' : ', '))] : []),
    '',
    item.description[i],
    '',
  ].join('\n')
}
