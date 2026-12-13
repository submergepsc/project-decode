import { useEffect, useRef, useState } from 'react'
import type { Device, PanelProps } from '../../campaign/device'
import {
  captureDeck, captureHz, captureWindowMs, distance, fires, firstAllowed, lines, neighborCount,
  phaseEnd, phasePageSize, readAudio, readKnn, readPhase, sampleClasses, sampleDeck, spectraRules,
  targetSample, toneKey, writeAudio,
} from './rules'
import type { AudioSlot, Capture, SampleId } from './rules'
import './style.css'

type Lang = PanelProps['lang']
type AudioProps = PanelProps & { readonly audioEnabled?: boolean }
const tr = (lang: Lang, zh: string, en: string) => lang === 'zh' ? zh : en
const number = (n: number) => String(n).padStart(2,'0')
const emptyAudio = readAudio(spectraRules.P27.initial)!

function stopOscillator(oscillator: OscillatorNode | null) {
  if (oscillator) {
    try { oscillator.stop() } catch { /* Already finished. */ }
    oscillator.disconnect()
  }
}

function useAudition(allowed: boolean) {
  const context = useRef<AudioContext | null>(null)
  const voice = useRef<OscillatorNode | null>(null)
  const available = useRef(false)
  const token = useRef(0)
  const [fail, setFail] = useState(false)
  useEffect(() => {
    available.current = allowed
    if (!allowed) {
      token.current++
      stopOscillator(voice.current)
      voice.current = null
    }
  },[allowed])
  useEffect(() => () => {
    available.current = false
    token.current++
    const player = context.current
    context.current = null
    stopOscillator(voice.current)
    voice.current = null
    if (player) void player.close().catch(() => {})
  },[])

  async function play(capture: Capture) {
    // User click is the only way here. No MediaDevices, downloads or background sound.
    if (!allowed || !available.current) return
    const pass = ++token.current
    try {
      setFail(false)
      stopOscillator(voice.current)
      voice.current = null
      const player = context.current ??= new AudioContext()
      if (player.state === 'suspended') await player.resume()
      if (player !== context.current || !available.current || pass !== token.current) return
      const oscillator = player.createOscillator()
      const gain = player.createGain()
      const now = player.currentTime
      oscillator.type = 'sine'
      oscillator.frequency.value = captureHz(capture)
      gain.gain.setValueAtTime(0,now)
      gain.gain.linearRampToValueAtTime(0.035,now + 0.035)
      gain.gain.setValueAtTime(0.035,now + 0.26)
      gain.gain.linearRampToValueAtTime(0,now + 0.34)
      oscillator.connect(gain).connect(player.destination)
      oscillator.onended = () => {
        if (voice.current === oscillator) voice.current = null
        oscillator.disconnect()
        gain.disconnect()
      }
      voice.current = oscillator
      oscillator.start(now)
      oscillator.stop(now + 0.35)
    } catch {
      if (pass === token.current && available.current) setFail(true)
    }
  }
  return { fail, play }
}

function Oscilloscope({ capture, lang }: { capture: Capture | undefined; lang: Lang }) {
  const points = capture && Array.from({ length: 241 }, (_,index) => {
    const t = index / 240
    return (20 + 480 * t).toFixed(2) + ',' + (58 - Math.sin(2 * Math.PI * capture.cycles * t) * 31).toFixed(2)
  }).join(' ')
  return <svg className="labs-wave" viewBox="0 0 520 112" role="img"
    aria-label={capture
      ? tr(lang,'缓存波形，窗口 20 毫秒','20 millisecond capture waveform') + ' · ' + capture.cycles + tr(lang,' 个正峰',' positive peaks')
      : tr(lang,'尚未接入缓存','No capture connected')}>
    {[0,5,10,15,20].map((ms,i) => <g key={ms}><line x1={20+i*120} x2={20+i*120} y1={14} y2={95} />
      <text x={20+i*120} y={107} textAnchor="middle">{ms}</text></g>)}
    <line x1={20} x2={500} y1={58} y2={58} />
    {points && <polyline points={points}/>}
    <text x={506} y={16} textAnchor="end">ms</text>
  </svg>
}

function AudioPanel({ lang, draft, setDraft, disabled, audioEnabled }: AudioProps) {
  const slots = readAudio(draft) ?? emptyAudio
  const [active,pick] = useState(0)
  const focus = slots[active]!
  const capture = captureDeck.find(entry => entry.id === focus[0])
  const audition = useAudition(audioEnabled === true)
  function assign(entry: Capture) {
    const next: AudioSlot[] = slots.map(([id,glyph],i) => i === active
      ? [entry.id,id === entry.id ? glyph : '_']
      : id === entry.id ? ['--','_'] : [id,glyph])
    setDraft(writeAudio(next))
  }
  return <section className="labs-panel" aria-label={tr(lang,'音频频谱台','ACOUSTIC CAPTURE BENCH')}>
    <header className="labs-header"><span>{tr(lang,'示波器 / 缓存队列','OSCILLOSCOPE / BUFFER QUEUE')}</span>
      <strong>{captureWindowMs} ms · {tr(lang,'离线仿真','OFFLINE SYNTH')}</strong></header>
    <div className="labs-audio-layout">
      <div className="labs-scope">
        <div className="labs-row"><span className="labs-eyebrow">{capture?.id ?? '—'} / {tr(lang,'波形','WAVEFORM')}</span>
          <button type="button" className="labs-btn" data-spectra-play disabled={!capture || audioEnabled !== true}
            onClick={() => { if (capture) void audition.play(capture) }}>{tr(lang,'试听','Listen')}</button></div>
        <Oscilloscope lang={lang} capture={capture} />
        <div className="labs-quiet">
          {audioEnabled !== true ? tr(lang,'音频已关闭；可直接数波峰。','Sound is off. Count the peaks instead.')
            : audition.fail ? tr(lang,'此处不能试听，仍可直接数波峰。','Playback unavailable. You can still count the peaks.')
            : tr(lang,'点击试听才会播放合成正弦波。','Listen plays a generated sine tone only when clicked.')}
        </div>
      </div>
      <div className="labs-buffers" aria-label={tr(lang,'缓存卡片','Buffered captures')}>
        {captureDeck.map(entry => <button type="button" className="labs-btn labs-capture" data-spectra-capture={entry.id}
          aria-pressed={entry.id === focus[0]} key={entry.id} disabled={disabled} onClick={() => assign(entry)}>
          <b>{entry.id}</b><span>T+{number(entry.time)} ms</span>
          <small>{entry.mode === 'signal' ? tr(lang,'信号','SIGNAL') : tr(lang,'自检','SELF-TEST')}</small>
        </button>)}
      </div>
    </div>
    <div className="labs-controls">
      <div className="labs-pad" aria-label={tr(lang,'按时间建帧','Build frame by capture time')}>
        {slots.map(([id,glyph],i) => <button type="button" className="labs-btn labs-socket" key={i}
          data-spectra-socket={i} aria-pressed={active === i} onClick={() => pick(i)}>
          <small>0{i+1}</small><b>{id} · {glyph}</b>
        </button>)}
      </div>
      <div className="labs-pad" aria-label={tr(lang,'频率字典','Frequency key')}>
        {toneKey.map(entry => <button type="button" key={entry.glyph} data-spectra-glyph={entry.glyph}
          className="labs-btn labs-glyph" aria-pressed={focus[1] === entry.glyph} disabled={disabled || !capture}
          onClick={() => setDraft(writeAudio(slots.map((slot,i) => i === active ? [slot[0],entry.glyph] : slot)))}>
          <b>{entry.glyph}</b><small>{entry.hz} Hz</small>
        </button>)}
      </div>
    </div>
  </section>
}

const xAxis = Array.from({length:9},(_,i)=>i)
const yAxis = Array.from({length:8},(_,i)=>i)
const chartY = (y: number) => (7-y) * 100 / 7
const chartX = (x: number) => x * 100 / 8

function KnnPanel({ lang,draft,setDraft,disabled }: PanelProps) {
  const { ids,klass } = readKnn(draft) ?? { ids: [],klass: '-' as const }
  function toggle(id: SampleId) {
    const next = ids.includes(id) ? ids.filter(candidate => candidate !== id) : [...ids,id]
    if (next.length <= neighborCount) setDraft(next.join(',') + '|' + klass)
  }
  return <section className="labs-panel" aria-label={tr(lang,'合成传感器样本架','SYNTHETIC SENSOR SAMPLES')}>
    <header className="labs-header"><span>{tr(lang,'两轴工况分类','TWO-AXIS MACHINE STATE')} / KNN</span>
      <strong>K = {neighborCount} · |ΔX| + |ΔY|</strong></header>
    <div className="labs-knn">
      <div className="labs-chart-wrap" aria-label={tr(lang,'横轴 X 与纵轴 Y 的样本网格','Sample grid with horizontal X and vertical Y')}>
        <div className="labs-chart">
          <svg className="labs-chart-grid" aria-hidden="true" viewBox="0 0 80 70" preserveAspectRatio="none">
            {xAxis.map(x => <line key={x} x1={10*x} x2={10*x} y1={0} y2={70} />)}
            {yAxis.map(y => <line key={y} x1={0} x2={80} y1={10*y} y2={10*y} />)}
            {ids.map(id => {
              const sample = sampleDeck.find(entry=>entry.id===id)
              return sample && <path key={id} d={`M40 30 H${10*sample.x} V${70-10*sample.y}`} />
            })}
          </svg>
          {xAxis.map(x => <span key={x} className="labs-axis-x" style={{left:chartX(x)+'%'}}>{x}</span>)}
          {yAxis.map(y => <span key={y} className="labs-axis-y" style={{top:chartY(y)+'%'}}>{y}</span>)}
          <span className="labs-target" style={{left:chartX(targetSample[0])+'%',top:chartY(targetSample[1])+'%'}}
            aria-label="X4 Y4">?</span>
          {sampleDeck.map(sample => <button type="button" key={sample.id} className="labs-point" data-spectra-sample={sample.id}
            style={{left:chartX(sample.x)+'%',top:chartY(sample.y)+'%'}}
            disabled={disabled || (ids.length >= neighborCount && !ids.includes(sample.id))}
            aria-label={sample.id + ', X ' + sample.x + ', Y ' + sample.y + ' · ' + sample.klass}
            aria-pressed={ids.includes(sample.id)} data-class={sample.klass} onClick={() => toggle(sample.id)}>
            {sample.klass}<small>{sample.id}</small>
          </button>)}
        </div>
      </div>
      <div className="labs-queue">
        <div className="labs-row"><span className="labs-eyebrow">{tr(lang,'目标','TARGET')}</span><code>X4 / Y4</code></div>
        <div className="labs-row"><span className="labs-eyebrow">{tr(lang,'已选样本','SELECTED')}</span><code>{ids.length}/{neighborCount}</code></div>
        <div className="labs-picked">
          {Array.from({ length: neighborCount }, (_,i) => {
            const sample = sampleDeck.find(entry=>entry.id===ids[i])
            return <div className="labs-picked-row" key={i}><small>0{i+1}</small><b>{sample?.id ?? '—'}</b>
              <span>{sample ? sample.klass + ' · d=' + distance(sample) : '—'}</span></div>
          })}
        </div>
        <div className="labs-pad" aria-label={tr(lang,'分类输出','Classify as')}>
          {sampleClasses.map(option => <button type="button" className="labs-btn" key={option} data-spectra-class={option}
            aria-pressed={klass === option} disabled={disabled} onClick={() => setDraft(ids.join(',')+'|'+option)}>
            {tr(lang,'归类为','Classify')} {option}
          </button>)}
        </div>
      </div>
    </div>
    <p className="labs-quiet">{tr(lang,'用横纵步数之和衡量远近。不足或多选不能分类；点同一标记可撤选。','Use grid steps along both axes. Select exactly three; click a chosen marker again to remove it.')}</p>
  </section>
}

function PhasePanel({ lang,draft,setDraft,disabled }: PanelProps) {
  const selected = readPhase(draft)
  const [view,show] = useState<number>()
  const page = view ?? Math.floor((selected ?? 0) / phasePageSize)
  const start = page * phasePageSize
  const ticks = Array.from({length:phasePageSize},(_,i)=>start+i)
  return <section className="labs-panel" aria-label={tr(lang,'脉冲窗口校准','PHASE WINDOW CALIBRATION')}>
    <header className="labs-header"><span>{tr(lang,'三路周期信号','THREE PERIODIC SIGNALS')}</span>
      <strong>{tr(lang,'开放刻度','WINDOW OPENS AT')} t = {firstAllowed}</strong></header>
    <div className="labs-row">
      <div className="labs-pad" aria-label={tr(lang,'选择时间窗','Timeline windows')}>
        {Array.from({ length: (phaseEnd+1)/phasePageSize }, (_,i) => <button key={i} type="button"
          className="labs-btn" data-spectra-page={i} aria-pressed={page===i} onClick={()=>show(i)}>
          {number(i*phasePageSize)}–{number((i+1)*phasePageSize-1)}
        </button>)}
      </div>
      <output className="labs-phase-sel">t = {selected === null ? '—' : number(selected)}</output>
    </div>
    <div className="labs-phase-box">
      <div className="labs-phase-grid">
        <span className="labs-phase-row-name">t</span>
        {ticks.map(tick => <button key={tick} type="button" className="labs-tick" data-spectra-tick={tick}
          aria-label={tr(lang,'刻度 ','Tick ') + tick} aria-pressed={selected===tick} data-outage={tick<firstAllowed}
          disabled={disabled} onClick={()=>setDraft(String(tick))}>{number(tick)}</button>)}
        {lines.map(line => <div className="labs-phase-line" key={line.id}>
          <abbr className="labs-phase-row-name" title={tr(lang,'周期 ','Period ')+line.period+' · '+tr(lang,'余数 ','Offset ')+line.offset}>{line.id}</abbr>
          {ticks.map(tick => <span key={tick} className="labs-interval" data-pulse={fires(line,tick)}
            data-selected={selected===tick} data-outage={tick<firstAllowed}
            aria-label={line.id+' '+tick+' · '+(fires(line,tick)?tr(lang,'脉冲','pulse'):tr(lang,'静默','silent'))}>
            {fires(line,tick) ? '●' : '·'}
          </span>)}
        </div>)}
      </div>
    </div>
    <div className="labs-controls">
      <div className="labs-pad">
        {lines.map(line => <span key={line.id} className="labs-phase-formula">{line.id} · t mod {line.period} = {line.offset}</span>)}
      </div>
      <span className="labs-quiet">{tr(lang,'选中最早同时脉冲的一列。','Select the earliest column with three pulses.')}</span>
    </div>
  </section>
}

export const spectraDevices: readonly Device[] = [
  {
    id: 'P27', title: ['异常音频','Phantom Tone'], difficulty: 'D2', ...spectraRules.P27, Panel: AudioPanel,
    goal: ['从乱序的声纹缓存恢复三字符识别帧。耳朵不用参与。','Recover the three-glyph frame from scrambled captures. Listening is optional.'],
    rules: [
      ['选槽再接入缓存。按 T+ 时间从早到晚，过滤自检音。三个有效缓存各使用一次。','Pick a socket first. Load legitimate captures in T+ timestamp order and omit the self-test tone. Use each signal once.'],
      ['图中 20 ms 内的完整正峰个数 × 50 就是频率（Hz）。根据频率字典写入字符。音频关闭不影响答题。','Count the positive peaks in the 20 ms trace and multiply by 50 to get Hz. Use the frequency key to write a glyph. The visual data is sufficient.'],
    ],
    hints: [
      ['缓存卡出现的次序不是记录次序，先看它们打上的时间。','Card order is not recording order. Start with the timestamps.'],
      ['自检音不能进入识别帧。最早的有效缓存是 K4。','Exclude the self-test tone. K4 is the first legitimate capture.'],
      ['从零线上方数波峰，每个峰代表一个完整周期。','Count the crests above the center line. One crest means one full cycle.'],
      ['20 ms = 0.02 s。一秒涵盖 50 个这样的窗口，故峰数乘 50。','20 ms is 0.02 s. Fifty windows fit in one second, so multiply by 50.'],
      ['K4 有 7 个正峰，350 Hz 对应 R。用同样方法找到另外两个。','K4 has seven peaks, giving 350 Hz and R. Decode the other captures the same way.'],
      ['依次写入 K4/R、Q2/Y、S7/L，得到 RYL。','Load K4/R, Q2/Y, S7/L. The signature is RYL.'],
    ],
    archive: ['已滤去自检音。声纹帧 RYL 确认来自测试回路。','Self-test tone removed. Voiceprint RYL came from the test loop.'],
  },
  {
    id: 'P32', title: ['工况诊断台','Nearest-Sample Classifier'], difficulty: 'D3', ...spectraRules.P32, Panel: KnnPanel,
    goal: ['从两轴合成读数找出三条最近采样，用多数标签判断装置当前工况。','Choose the three nearest synthetic sensor samples and classify the machine by majority vote.'],
    rules: [
      ['目标为 (4,4)。距离是横纵方向移动的步数之和，即 |x−4| + |y−4|。不要按直线长度比较。','Target is (4,4). Distance is the total horizontal and vertical steps, |x−4| + |y−4|. Do not use straight-line distance.'],
      ['恰好选择三条最近样本。最后一名等距时可以任选一个。按所选样本的 C 或 V 标签投票，不做距离加权。','Select exactly three nearest samples. A tie at the cutoff can be broken either way. Vote by the selected C/V labels, without distance weights.'],
    ],
    hints: [
      ['颜色和字母是已知标签，距离只由坐标决定。','Colors and letters show class labels. Distance uses coordinates only.'],
      ['先看目标上下左右紧贴的一格。斜对角需要两步。','Check the four adjacent cells first. A diagonal costs two grid steps.'],
      ['R4 和 N8 都距目标 1，是必须选择的两个近邻。','R4 and N8 are both one step away. Both must be selected.'],
      ['第三个点距目标 2 即可。K9、P6、L7 等距。','The third point must be two steps away. K9, P6, and L7 are tied.'],
      ['把三条已选标签拆成三票。注意前两个近邻的标签相同。','Treat your three selections as three votes. The two closest have the same label.'],
      ['选 R4、N8、K9；两票 V、一票 C，归为 V。','Select R4, N8, and K9. Two V votes beat one C vote. Classify as V.'],
    ],
    archive: ['合成样本判为 V 工况。邻域样本和投票过程已归档。','Synthetic samples identify state V. Neighbor data and votes archived.'],
  },
  {
    id: 'P33', title: ['周期信号','Phase Window'], difficulty: 'D3', ...spectraRules.P33, Panel: PhasePanel,
    goal: ['找到隔离结束后三条周期信号第一次同时发出脉冲的刻度。','Find the first tick when all three signals pulse after quarantine.'],
    rules: [
      ['每行从刻度 0 计算周期。只有刻度除以周期的余数等于偏移时，这一行才会发光。','Count periods from tick 0. Each line pulses only when tick modulo its period equals its offset.'],
      ['刻度 26 起解除隔离。时间窗只改变查看范围，不会改变信号。必须选解除隔离后的首次对齐。','Quarantine lifts at tick 26. Tabs change only the visible window. Select the first alignment after quarantine.'],
    ],
    hints: [
      ['单独对齐两条还不够，三条都要在同一列发光。','Two aligned lines are not enough; all three must pulse in the same column.'],
      ['从不同时间窗看，不要把时间窗起点当成周期起点。','Change timeline windows without restarting the periods.'],
      ['A 和 C 每隔 12 刻度同时发光。第一列在 9。','A and C align every 12 ticks, starting at 9.'],
      ['隔离解除后，A/C 的第一批候选为 33、45、57。按序检查它们。','After quarantine, A/C offer 33, 45, and 57 first. Check them in order.'],
      ['B 需要除以 5 余 2。57 满足；33 与 45 不满足。','B needs a remainder of 2 modulo 5. 57 works; 33 and 45 do not.'],
      ['打开 48–71 时间窗，选刻度 57。','Open the 48–71 window and select tick 57.'],
    ],
    archive: ['三路脉冲在刻度 57 首次会合，隔离后的同步窗已锁定。','First post-quarantine alignment is at tick 57. The synchronization window is locked.'],
  },
]
