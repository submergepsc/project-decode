import type { Issue } from './rules.ts'

export type Language = 'zh' | 'en'
export type Bilingual = readonly [zh: string, en: string]
export type LevelId = 'P01' | 'P02' | 'P03'
export type Completion = 'solved' | 'assisted'

export function local(language: Language, pair: Bilingual): string {
  return pair[language === 'zh' ? 0 : 1]
}

export interface LevelCopy {
  id: LevelId
  index: number
  difficulty: string
  name: Bilingual
  device: Bilingual
  description: Bilingual
  rulebook: Bilingual[]
  hints: Bilingual[]
}

export const levels: readonly LevelCopy[] = [
  {
    id: 'P01',
    index: 0,
    difficulty: 'D2',
    name: ['失窃的剪贴板', 'The Missing Clipboard'],
    device: ['入口终端', 'Intake terminal'],
    description: ['恢复受损指令，从终端的虚拟剪贴板取回入口档案。', 'Recover the damaged instruction and retrieve the entry record from the virtual clipboard.'],
    rulebook: [
      ['每一行和每一列的 1 都应为偶数。点击缺失位，在 1、0 和空缺之间切换。', 'Each row and column must contain an even number of 1s. Click an erased bit to cycle through 1, 0, and blank.'],
      ['右侧一列与底部一行是校验位。其余七列从上往下、高位先读，每列是一个 7-bit ASCII 字符。', 'The last row and column contain parity bits. Read each remaining column top to bottom, most significant bit first, as a 7-bit ASCII character.'],
      ['终端只处理设备支持的按键。用虚拟 + 寄存器交付完整档案。', 'The terminal reads only its supported keys. Deliver the complete record through the virtual + register.'],
    ],
    hints: [
      ['先看一行里有几个缺口。你能用已知位置确定缺失位吗？', 'Look for a row with a single erased bit. Can the known bits determine it?'],
      ['已知的 1 有偶数个时填 0，有奇数个时填 1。再用列校验检查。', 'Use 0 when the known 1s are even, and 1 when they are odd. Check the columns afterward.'],
      ['恢复后的每一列是一个字符。读的时候只取左上角的 7×7 数据区。', 'Each recovered column is a character. Read only the upper-left 7×7 data area.'],
      ['恢复矩阵后，把读出的指令载入终端。当前光标和选中行有明显标记。', 'After recovering the matrix, load the decoded instruction into the terminal. The cursor and selected lines are marked.'],
      ['在行选择期间跳到另一端能扩展选区。普通复制写入默认寄存器，带 + 的复制才会写入虚拟剪贴板。', 'Jump to the opposite end while selecting lines to extend the range. A normal yank writes the default register. An explicit + yank writes the virtual clipboard.'],
      ['可以按完整校验规则补齐矩阵，再在终端执行恢复出的指令。应用后会记为辅助通关。', 'You can fill the matrix from its parity constraints and execute the recovered instruction. Applying this records an assisted clear.'],
    ],
  },
  {
    id: 'P02',
    index: 1,
    difficulty: 'D3',
    name: ['九宫格协议', 'Nine-Cell Protocol'],
    device: ['路由记录器', 'Route recorder'],
    description: ['从黑格计数恢复一条五步路径，也可以从路径反推记录。', 'Recover a five-move route from black-cell totals, or reconstruct the record from a route.'],
    rulebook: [
      ['黑格是 1，白格是 0。先按行从左到右读 6×6 矩阵，最后四位固定为零。', 'Black cells are 1 and white cells are 0. Read the 6×6 grid in row order. The last four bits are fixed at zero.'],
      ['前 32 位组成 8 个十六进制位。首位 F 是帧标记，中间五位记录移动，最后两位是五个移动码的和。', 'The first 32 bits form eight hex digits. F marks the start, five digits encode moves, and the final two digits hold their sum.'],
      ['方向按北、东北、东、东南、南、西南、西、西北编号 0–7。移动码 = 方向 × 2 + 距离 − 1，距离可为一格或两格。', 'Number the directions N, NE, E, SE, S, SW, W, NW from 0–7. A move code is direction × 2 + distance − 1. Travel one or two cells.'],
      ['路径从 B2 出发，五步后到 B3。落点必须在网格内，可以再次经过同一格。', 'Start at B2 and reach B3 in five moves. Every landing must stay inside the grid. Revisiting a cell is allowed.'],
    ],
    hints: [
      ['黑格目标为 0 的行可以整行确定。随后看列约束。', 'A row with a black-cell target of 0 is fully determined. Then look at the columns.'],
      ['帧首 F 等于二进制 1111。尾部四个 0 已经固定在棋盘上。', 'The opening F is 1111 in binary. The final four zeroes are already fixed on the board.'],
      ['当一行的黑格数已达目标，余下的格子只能填 0。列也一样。', 'Once a line has enough black cells, every remaining cell on that line must be 0.'],
      ['将前 32 位拆成四位一组，再把五个移动码的和与最后两个 hex 位比较。', 'Group the first 32 bits in fours. Compare the sum of the five move codes with the last two hex digits.'],
      ['从中心逐步执行候选移动。只要一次落到九宫格外，就可以排除整个候选。', 'Trace each candidate from the center. A single landing outside the grid rules it out.'],
      ['可以求出满足计数、校验和路径的棋盘。应用后可在两种视图查看，并记为辅助通关。', 'Solve the grid against the totals, checksum, and route. Applying it fills both views and records an assisted clear.'],
    ],
  },
  {
    id: 'P03',
    index: 2,
    difficulty: 'D2',
    name: ['熄灯面板', 'Lights-Out Panel'],
    device: ['诊断灯组', 'Diagnostic lights'],
    description: ['把九盏诊断灯全部熄灭，每次操作都会影响相邻灯。', 'Turn off all nine diagnostic lights. Each press also changes its neighbors.'],
    rulebook: [
      ['按下一盏灯会切换它自己和正上、正下、正左、正右的灯。', 'Pressing a lamp toggles itself and its orthogonal neighbors.'],
      ['网格边界会截断影响。对角线与对边保持原样。', 'Edges clip the effect. Diagonal cells and opposite edges are unaffected.'],
      ['九盏灯全部熄灭即通过。通关前可以撤销最近一步，再探索其他按法。', 'The panel clears when all lamps are off. Before clearing, undo your last press to try another approach.'],
    ],
    hints: [
      ['先试按角落。比较角、边和中心各会影响多少盏灯，再用撤销还原。', 'Try a corner. Compare the reach of corner, edge, and center presses, then undo the experiment.'],
      ['同一格按两次会回到原状。不同格的按动可以交换顺序。', 'Two presses of the same cell cancel out. Presses on different cells can be reordered.'],
      ['尝试从上往下处理。下一行的某些操作能熄灭上一行，又不会碰到更早的行。', 'Work from top to bottom. A press in the next row can turn off a light above it without affecting earlier rows.'],
      ['决定第一行怎么按后，按下每盏剩余亮灯正下方的格子。逐行推进，最后检查第三行。', 'Choose the top-row presses. Then press directly below each light still on and proceed row by row. Check the last row.'],
      ['回到初始面板后，第一行只需要按 B1。随后按上一条提示逐行处理。', 'From the starting layout, press only B1 on the top row. Then follow the previous hint row by row.'],
      ['可以应用一组能熄灭当前面板的操作。应用后会记为辅助通关。', 'Apply a set of presses that clears the current panel. Applying it records an assisted clear.'],
    ],
  },
]

const issues: Record<Issue, Bilingual> = {
  incomplete: ['还有空缺，填齐后再校验。', 'Some cells are blank. Fill them before checking.'],
  clue: ['已知位置与原始记录不一致。', 'A fixed bit differs from the original record.'],
  parity: ['有行或列的 1 仍是奇数，检查亮起的校验标记。', 'At least one line contains an odd number of 1s. Check the marked tallies.'],
  counts: ['有行或列的黑格数与记录不符。', 'The black-cell totals do not match the record.'],
  padding: ['最后四位必须是零。', 'The last four bits must be zero.'],
  frame: ['帧首必须是十六进制 F。', 'The frame must begin with hex F.'],
  checksum: ['最后两位与五个移动码的和不一致。', 'The last two digits differ from the sum of the five move codes.'],
  path: ['有一步落到了九宫格外。', 'A move lands outside the nine-cell grid.'],
  endpoint: ['这条路径的终点与设备记录不同。', 'This route ends at the wrong cell.'],
  steps: ['路径需要正好五步。', 'The route requires exactly five moves.'],
  move: ['请选择正向或斜向一格或两格，且与当前格不同。', 'Choose one or two cells in a straight or diagonal direction.'],
  editorEmpty: ['输入按键，或载入已恢复的指令。', 'Enter keys or load the recovered instruction.'],
  editorKeys: ['终端只识别按键表中的指令。', 'Use the keys listed in the terminal reference.'],
  editorSelect: ['先选择要复制的行。', 'Select lines before copying them.'],
  register: ['虚拟 + 寄存器还是空的。', 'The virtual + register is still empty.'],
  partial: ['虚拟 + 寄存器只含部分档案。', 'The virtual + register contains only part of the record.'],
  lights: ['面板上还有亮灯。', 'Some lights are still on.'],
}

export function issueText(language: Language, issue: Issue): string {
  return local(language, issues[issue])
}
