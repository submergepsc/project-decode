import { useState } from 'react'
import type { Device, Pair, PanelProps } from '../../campaign/device'
import type { Glyph, LexKind, Read, Room } from './rules'
import {
  archiveInitial, archiveSolution, archiveTape, checkArchive, checkLex, checkMaze, doors,
  inspectGrammar, lexInitial, lexKinds, lexRange, lexSolution, lexTape, mazeFloors,
  mazeInitial, mazeSolution, mazeStart, prefixTable, readArchive, readLex, readMaze,
} from './rules'
import './style.css'

const t = (lang: PanelProps['lang'], pair: Pair) => pair[lang === 'zh' ? 0 : 1]
function useLog<T>(props: PanelProps, read: (draft: string) => Read<T>, fallback: T) {
  const { draft, setDraft, disabled } = props
  const parsed = read(draft)
  const [feedback, setFeedback] = useState<{ draft: string; pair: Pair }>()
  const base = parsed.ok ? draft : ''
  const value = parsed.ok ? parsed.value : fallback
  function apply(op: string, separator: string) {
    if (disabled) return false
    const next = base ? base + separator + op : op
    const candidate = read(next)
    if (!candidate.ok) {
      setFeedback({ draft, pair: candidate.issue })
      return false
    }
    setFeedback(undefined)
    setDraft(next)
    return true
  }
  return { value, apply, issue: feedback?.draft === draft ? feedback.pair : null }
}

function Title({ code, children }: { code: string; children: string }) {
  return <header className="syntax-head"><code>{code}</code><strong>{children}</strong></header>
}

const tagGuide: Record<LexKind, Pair> = {
  ASSIGN: ['赋值 :=', 'assignment :='],
  COLON: ['单冒号 :', 'single colon :'],
  ID: ['字母开头；后接任意字母或数字', 'a letter followed by letters or digits'],
  INT: ['连续数字，接受前导零', 'one or more digits, including leading zeroes'],
  LET: ['保留字 let（同长优先）', 'keyword let (wins a tie)'],
  PLUS: ['加号 +', 'plus +'],
  SEMI: ['分隔符 ;', 'separator ;'],
}

function LexPanel(props: PanelProps) {
  const { lang, disabled } = props
  const log = useLog(props, readLex, { tokens: [], next: 0 })
  const { tokens, next } = log.value
  const [pick, choose] = useState<{ from: number; end: number }>()
  const end = pick?.from === next ? pick.end : -1
  const candidate = end < 0 ? '—' : lexTape.slice(next, end + 1)
  function stamp(kind: LexKind) {
    if (!lexRange(next, end)) return
    if (log.apply(end + ':' + kind, ';')) choose(undefined)
  }
  return <div className="syntax-panel">
    <Title code="LEX / FIXED SCANNER">{t(lang, ['标记数 ', 'TOKENS ']) + tokens.length}</Title>
    <div className="syntax-tape syntax-lex-tape" role="group" aria-label={t(lang, ['程序字符带', 'Source strip'])}>
      {[...lexTape].map((letter, i) =>
        <button className="syntax-bit" key={i} type="button" data-syntax-lex-end={i}
          data-beam={i === next} data-confirmed={i < next} data-range={i >= next && i <= end}
          disabled={disabled || !lexRange(next, i)} onClick={() => choose({ from: next, end: i })}
          aria-label={String(i + 1) + ' · ' + (letter === ' ' ? t(lang, ['空格', 'space']) : letter)}>
          <small>{String(i + 1).padStart(2, '0')}</small><b>{letter === ' ' ? '·' : letter}</b>
        </button>)}
    </div>
    <div className="syntax-choice-label">{t(lang, ['当前片段', 'CURRENT SPAN'])} <code>{candidate}</code></div>
    <div className="syntax-tags" role="group" aria-label={t(lang, ['词法标签', 'Token tags'])}>
      {lexKinds.map(kind =>
        <button key={kind} data-syntax-lex-tag={kind} type="button" disabled={disabled || end < 0} onClick={() => stamp(kind)}>
          <b>{kind}</b><small>{t(lang, tagGuide[kind])}</small>
        </button>)}
    </div>
    {tokens.length > 0 && <div className="syntax-records" aria-label={t(lang, ['扫描记录', 'Scanned records'])}>
      {tokens.map(token => <span key={token.from}><code>{token.text}</code><small>{token.kind}</small></span>)}
    </div>}
    <p className="syntax-note" data-alert={Boolean(log.issue)} role="status">{t(lang, log.issue ??
      (next === lexTape.length ? ['扫描结束，可以验证。', 'The strip is complete. Verify when ready.'] :
        ['从亮起的首字符开始，先点本段末尾，再选择标签。', 'Start at the lit character. Select the last tile of the token, then choose its tag.']))}</p>
  </div>
}

function MazePanel(props: PanelProps) {
  const { lang, disabled } = props
  const log = useLog<{ path: Room[]; text: string }>(props, readMaze, { path: [mazeStart], text: '' })
  const { path, text } = log.value
  const current = path.at(-1) ?? mazeStart
  const reachable = doors[current]
  const grammar = inspectGrammar(text)
  return <div className="syntax-panel">
    <Title code="CFG / NESTED PORTALS">{t(lang, ['层数峰值 ', 'DEPTH PEAK ']) + grammar.peak + ' / 2'}</Title>
    <div className="syntax-maze" role="group" aria-label={t(lang, ['有向语法走廊', 'Directed grammar corridor'])}>
      {mazeFloors.map((rooms, stage) => <div className="syntax-maze-floor" key={stage}>
        <small>{stage === 0 ? t(lang, ['起点', 'START']) : stage === 6 ? t(lang, ['出口', 'EXIT']) : '0' + stage}</small>
        {rooms.map(room => {
          const mark = reachable.find(edge => edge[0] === room)?.[1]
          return <button key={room} type="button" data-syntax-room={room} data-reachable={Boolean(mark)}
            data-current={room === current} data-visited={path.includes(room)}
            disabled={!mark || disabled} onClick={() => log.apply(room, '')}
            aria-current={room === current ? 'step' : undefined}
            aria-label={room + (mark ? ' · ' + (mark === '(' ? t(lang, ['左括号', 'Open bracket']) : t(lang, ['右括号', 'Close bracket'])) : '')}>
            <strong>{room}</strong>
            <span>{doors[room].length > 0 ? doors[room].map(([to, sign]) => sign + '→' + to).join('  ') : '◇'}</span>
            {mark && <b>{mark}</b>}
          </button>
        })}
      </div>)}
    </div>
    <div className="syntax-maze-log">
      <div><small>{t(lang, ['足迹', 'ROUTE'])}</small><code>{path.join(' → ')}</code></div>
      <div><small>{t(lang, ['门上的标记', 'DOOR MARKS'])}</small><code>{text || '—'}</code></div>
    </div>
    <p className="syntax-note" data-alert={Boolean(log.issue) || !grammar.validPrefix} role="status">
      {t(lang, log.issue ?? (!grammar.validPrefix ?
        ['这条足迹已出现未配对的右括号，请回退。', 'This route already has an unmatched closer. Backtrack.'] :
        [`尚有 ${grammar.depth} 个开门标记未配对。每间房标出它能通向的下一间。`, `${grammar.depth} opener(s) remain unmatched. Each room shows its outgoing doors.`]))}
    </p>
  </div>
}

interface SegmentPick { from: number; end?: number; glyph?: Glyph; count?: number }
function ArchivePanel(props: PanelProps) {
  const { lang, disabled } = props
  const log = useLog(props, readArchive, { next: 0, size: 0, runs: [] })
  const { next, size, runs } = log.value
  const [stage, choose] = useState<SegmentPick>()
  const pick: SegmentPick = stage?.from === next ? stage : { from: next }
  const edit = (patch: Partial<Omit<SegmentPick, 'from'>>) => choose({ ...pick, ...patch })
  const ready = pick.end !== undefined && pick.glyph !== undefined && pick.count !== undefined
  const output = runs.flatMap(run => Array<string>(run.count).fill(run.glyph))
  function stamp() {
    if (ready && log.apply(pick.end + ':' + pick.glyph + pick.count, ';')) choose(undefined)
  }
  return <div className="syntax-panel">
    <Title code="VAULT / PREFIX + RLE">{t(lang, ['展开字符 ', 'OUTPUT ']) + size + ' / 14'}</Title>
    <div className="syntax-tape syntax-archive-tape" role="group" aria-label={t(lang, ['压缩档案数位带', 'Compressed bit strip'])}>
      {[...archiveTape].map((bit, i) =>
        <button type="button" key={i} className="syntax-bit" data-syntax-archive-end={i}
          data-beam={next === i} data-header={i === next || i === next + 1} data-confirmed={i < next}
          data-range={i >= next && i <= (pick.end ?? -1)} disabled={disabled || !(i === next + 3 || i === next + 4)}
          onClick={() => edit({ end: i })} aria-label={String(i + 1) + ' · ' + bit}>
          <small>{String(i + 1).padStart(2, '0')}</small><b>{bit}</b>
        </button>)}
    </div>
    <div className="syntax-archive-actions">
      <div className="syntax-group" role="group" aria-label={t(lang, ['前缀字典', 'Prefix dictionary'])}>
        <small>{t(lang, ['字典 / 选择图标', 'DICTIONARY / GLYPH'])}</small>
        <div className="syntax-keyrow">
          {prefixTable.map(([glyph, code]) => <button key={glyph} type="button" data-syntax-archive-symbol={glyph}
            aria-pressed={pick.glyph === glyph} disabled={disabled || next >= archiveTape.length}
            onClick={() => edit({ glyph })}><b>{glyph}</b><small>{code}</small></button>)}
        </div>
      </div>
      <div className="syntax-group" role="group" aria-label={t(lang, ['重复次数', 'Repeat counts'])}>
        <small>{t(lang, ['重复次数', 'REPETITIONS'])}</small>
        <div className="syntax-keyrow">{[1, 2, 3, 4].map(count =>
          <button type="button" key={count} data-syntax-archive-count={count} aria-pressed={pick.count === count}
            disabled={disabled || next >= archiveTape.length} onClick={() => edit({ count })}>{count}×</button>)}</div>
      </div>
      <button type="button" className="syntax-store" data-syntax-archive-store disabled={disabled || !ready}
        onClick={stamp}>{t(lang, ['登记本段', 'Record run'])} →</button>
    </div>
    <div className="syntax-expanded" aria-label={t(lang, ['当前展开内容', 'Current expanded output'])}>
      {Array.from({ length: 14 }, (_, i) => <code key={i} data-filled={Boolean(output[i])}>{output[i] ?? '·'}</code>)}
    </div>
    {runs.length > 0 && <div className="syntax-records" aria-label={t(lang, ['归档段', 'Recorded runs'])}>
      {runs.map(run => <span key={run.from}><code>{run.glyph} × {run.count}</code><small>{run.from + 1}–{run.end + 1}</small></span>)}
    </div>}
    <p className="syntax-note" data-alert={Boolean(log.issue)} role="status">{t(lang, log.issue ??
      (next >= archiveTape.length ? ['位带读取完成。验证将核对前缀、长度与段头计数。', 'The strip is complete. Verification checks prefixes, widths, and header counts.'] :
        ['高亮两位是段头。点击图标编码的结束位，再选图标和次数。', 'The two marked bits are the header. Select the last prefix bit, glyph, and repeat count.']))}</p>
  </div>
}

export const syntaxDevices: readonly Device[] = [
  {
    id: 'P28', title: ['词法机器', 'Lexer Console'], difficulty: 'D3',
    goal: ['标注受损指令带上的全部词法单元，不执行内容。', 'Recover every token boundary and label on the damaged instruction strip. It is never executed.'],
    rules: [
      ['从左向右扫描，空格跳过。每次从未处理的第一个字符出发。', 'Scan left to right and skip spaces, starting each token on the first unprocessed character.'],
      ['每次选择可以匹配的最长片段。若保留字与标识符同样长，先识别 LET。', 'Choose the longest matching prefix. If a keyword and identifier tie, tag LET first.'],
      ['ID 以小写字母开头，可接任意小写字母或数字。INT 由连续数字组成。符号包括 :、:=、+、;。', 'ID starts with a lowercase letter and may continue with lowercase letters or digits. INT is a digit run. Operators are :, :=, +, and ;.'],
    ],
    hints: [
      ['先找自然间隔。空格不需要切成标签。', 'Start with the natural break. A space does not get a token.'],
      ['遇到字母别只看一个字符，要试着向右延伸。', 'For a letter, try extending to the right before choosing a boundary.'],
      ['第一组 let 同时是 ID 和保留字，等长时 LET 优先；let2 却是更长的 ID。', 'The first let matches both rules at the same length, so LET wins. But let2 is a longer ID.'],
      ['同样对冒号尝试最长匹配。若后接等号，保留整个 :=。', 'Try the same longest-match rule at a colon. If an equals sign follows, keep := together.'],
      ['x12 是一个 ID；007 是一个 INT，前导零也属于它。', 'x12 is one ID. 007 is one INT; keep the leading zeroes.'],
      ['切为 let·x12·:=·x·+·007·;·let2·:=·0，依次标 LET ID ASSIGN ID PLUS INT SEMI ID ASSIGN INT。', 'Segments: let·x12·:=·x·+·007·;·let2·:=·0. Tags: LET ID ASSIGN ID PLUS INT SEMI ID ASSIGN INT.'],
    ],
    archive: ['指令带恢复。设备只保存了边界与词法标签，没有执行指令。', 'The instruction strip is restored. The recorder saved only token boundaries and labels, not execution.'],
    initial: lexInitial, solution: lexSolution, check: checkLex, Panel: LexPanel,
  },
  {
    id: 'P29', title: ['文法迷宫', 'Grammar Maze'], difficulty: 'D3',
    goal: ['走到 E，沿途拼成合法括号串，且至少有一次两层嵌套。', 'Reach E with a balanced bracket path that nests at least two levels deep.'],
    rules: [
      ['每间房标注它的下一间房与门符号：如 (→C 代表穿过左括号门去 C。只能沿有向门前进。', 'Each room shows its outgoing destinations and marks: (→C means an opening-bracket door to C. Follow only directed doors.'],
      ['文法 G → (G)G 或空串。对走过的门，任意前缀不可先出现多余的右括号；到出口时开门全部配对。', 'Grammar: G → (G)G or empty. Every prefix must have at least as many opens as closes, and all brackets must match at the exit.'],
      ['为触发深层传感器，须曾同时有至少两个左括号尚未闭合。', 'Trigger the deep sensor by having at least two unmatched opening brackets at the same time.'],
    ],
    hints: [
      ['第一扇不能是右括号门。', 'The first door cannot be a closing bracket.'],
      ['可以用未关闭的左括号个数做计数：左加一，右减一。', 'Track unmatched open brackets: add one on an opener, subtract one on a closer.'],
      ['计数不能降到负数，要达到过 2，最终回到 0。', 'Never dip below zero. Reach 2 at some point, and finish at 0.'],
      ['S → A → C 是先打开两层的一种方法。', 'S → A → C is one way to open the first two levels.'],
      ['从 C 去 G，再从 G 到 J，就可以关上前面两层。', 'C → G → J closes both of those layers.'],
      ['一条合法路径：S → A → C → G → J → M → E，收集 (())()。', 'One valid route is S → A → C → G → J → M → E, which gives (())().'],
    ],
    archive: ['深层走廊的嵌套保护已解除。括号层次已记录。', 'The nested tunnel lock is open. The bracket hierarchy was recorded.'],
    initial: mazeInitial, solution: mazeSolution, check: checkMaze, Panel: MazePanel,
  },
  {
    id: 'P34', title: ['压缩档案', 'Compressed Vault'], difficulty: 'D4',
    goal: ['找出每段的结束位、图标与重复次数，将压缩档案恢复到 14 格。', 'Recover each run’s boundary, glyph, and repeat count to fill the 14-slot archive.'],
    rules: [
      ['依次读取每段。前两位按二进制解释为“重复次数减一”：00→1、01→2、10→3、11→4。', 'Read the runs in order. The first two bits store repeat count minus one: 00→1, 01→2, 10→3, 11→4.'],
      ['段头后是一个图标的前缀码。沿字典读到完整码就停止；下一位是下一段的头，不需填补位。', 'The header is followed by one prefix-coded glyph. Stop at the first complete dictionary code; the next bit starts the next header. There is no padding.'],
      ['每段依次标记结束位、图标、重复次数，再登记。读取到最后一位，并准确展开 14 格。', 'Select the run end, glyph, and repeat count, then record it. Use every bit and produce exactly 14 glyphs.'],
    ],
    hints: [
      ['不要一次切成等长的段。先标出每段的两位段头。', 'Do not split the tape into equal chunks. Read the two-bit header first.'],
      ['全表没有一个码是另一完整图标码的开头，所以碰到完整码就可以停止。', 'No complete code begins another code in the table. Stop as soon as you match one.'],
      ['开头是 10｜001。10 表示 3 次，001 是 B。', 'The first run is 10│001: three repetitions of B.'],
      ['接下来是 00｜01 和 11｜11，恢复 D 与 AAAA。', 'Next are 00│01 and 11│11, giving D and AAAA.'],
      ['剩余前三个码的段头依次为 01、00、10。', 'The remaining run headers are 01, 00, and 10, in that order.'],
      ['从位带左端分段：10001｜0001｜1111｜01000｜0010｜1001，恢复 BBBDAAAAEECDDD。', 'Split the strip as 10001│0001│1111│01000│0010│1001 to restore BBBDAAAAEECDDD.'],
    ],
    archive: ['档案的 14 个原始字符已恢复。残卷将同一码字连续出现的次数写在段头。', 'The archive’s 14 original glyphs are restored. Each run header preserved the number of adjacent copies.'],
    initial: archiveInitial, solution: archiveSolution, check: checkArchive, Panel: ArchivePanel,
  },
]
