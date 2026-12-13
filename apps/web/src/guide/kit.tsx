import { useEffect, useRef, useState } from 'react'
import type { Language } from '../campaign/device'
import type { Route } from '../campaign/engine/run'
import { active, chain, logs, notes, target, times, trace } from './data'
import { subject, background } from './course-background'
import './kit.css'

type Locale = {lang:Language}
const local=(lang:Language)=>(zh:string,en:string)=>lang==='zh'?zh:en
const introKey='decode.guided.welcome.v1'
let dismissed=false
function firstTime(){
  if(dismissed)return false
  try{return localStorage.getItem(introKey)!=='seen'}catch{return true}
}

function Intro({lang,sector,firstTitle,onSwitch,onStart,memoryOnly=false}:Locale&{
  sector:Route['sector']; firstTitle:string; onSwitch:()=>void; onStart:(()=>void)|undefined; memoryOnly?:boolean
}){
  const t=local(lang)
  const ref=useRef<HTMLDialogElement>(null)
  const opener=useRef<HTMLButtonElement>(null)
  const [fresh,setFresh]=useState(()=>!memoryOnly && firstTime())
  useEffect(()=>{if(fresh&&!ref.current?.open)ref.current?.showModal()},[fresh])
  const dismiss=()=>{
    if (memoryOnly) return
    dismissed=true
    try{localStorage.setItem(introKey,'seen')}catch{/* Once per page without storage. */}
    setFresh(false)
  }
  function close(){
    dismiss()
    ref.current?.close()
    opener.current?.focus()
  }
  return <>
    <button className="dc-tool gd-trigger" ref={opener} data-intro-open onClick={()=>ref.current?.showModal()}>
      {t('新手引导','Guide')}
    </button>
    <dialog ref={ref} data-intro className="gd-modal gd-intro" aria-labelledby="gd-opening" onCancel={dismiss}>
      <header><span>PROJECT : DECODE　/　{t('任务简报','BRIEFING')}</span>
        <button className="dc-plain" data-intro-lang onClick={onSwitch}>{t('English','中文')}</button>
      </header>
      <div className="gd-dial" aria-hidden="true"><svg viewBox="0 0 130 130">
        <g stroke="currentColor" fill="none"><circle cx="65" cy="65" r="54" strokeDasharray="1 5"/><circle cx="65" cy="65" r="43"/>
        <circle cx="65" cy="65" r="32" strokeDasharray="7 3"/>
        <path d="M3 65h38l9-11 8 24 10-44 9 57 10-26h40" strokeWidth="3"/></g>
      </svg></div>
      <h2 id="gd-opening">{t('听得见吗，解码者？','Decoder, can you hear me?')}</h2>
      <p className="gd-opening">{t('我是通信员 Relay。一次异常让 NEXUS 的设备和档案对不上号，通信也断了。你受托调查这次故障。先帮我恢复信号，再沿着每台设备留下的记录找出原因。','I’m Relay, your radio contact. An incident scrambled the records for the machines in NEXUS and cut our link. You were sent to investigate. Restore the signal, then follow the records each machine leaves behind.')}</p>
      <div className="gd-path">
        <p><b>{t('从哪里开始','Where to start')}</b>{t('第一章「数字废墟」先开入口终端。点空格补数字，让每行、每列都有偶数个 1。','Start at the entry terminal in Digital Ruins. Click the blanks so every row and column has an even number of ones.')}</p>
        <p><b>{t('怎么推进','How to proceed')}</b>{t('点地图上的设备，或跟着右侧「主线信号」走。四章只需完成 12 个主线任务，支线可跳过，不必按 P 编号逐个做。','Choose a device on the map or follow Main signal on the right. There are 12 story tasks across four chapters. Side tasks are optional. P numbers are not a checklist.')}</p>
        <p><b>{t('看不懂时','If you get stuck')}</b>{t('每关先看目标，再点「相关知识与小例子」。看例子不花算力，不会打开分级提示。','Read the goal, then open “Basics & example”. It costs no CU and never reveals a hint.')}</p>
      </div>
      <small>{memoryOnly?t('本试玩只保留本页临时进度，刷新后清空，不会改动正式存档。','This playtest keeps temporary progress in this page only. Refreshing clears it and never changes your saves.'):
        t('新手版独立存档。接续旧进度：从原版导出，切到对应章，在「本地存档」里导入。','Saves are separate. Export your previous save, then import it under Local save in the matching chapter.')}</small>
      <footer>
        <button className="dc-plain" data-intro-skip onClick={close}>{fresh?t('跳过，先看地图','Skip to map'):t('关闭','Close')}</button>
        {onStart&&<button className="dc-action" data-intro-start onClick={()=>{close();onStart()}}>
          {sector==='r01'?t('开始第一关','Start here'):t('开始本章','Start chapter')} · {firstTitle} →
        </button>}
      </footer>
    </dialog>
  </>
}

function Pulse({lang}:Locale){
  const t=local(lang)
  const [step,setStep]=useState(0)
  const lamps=trace(step)
  const name=(bit:number)=>bit?t('黑','black'):t('白','white')
  return <div className="gd-toy" data-pulse-step={step}>
    <div className="gd-lamp-key">{t('左灯：现在的颜色　/　右灯：必须达到的颜色','Left: current color　/　Right: fixed target')}</div>
    <div className="gd-lamps">{chain.map((node,i)=><div key={node} data-teach-node={node}
      aria-label={node+' '+name(lamps[i]!)+' / '+name(target[i]!)}>
      <b>{node}</b><div><i data-current={lamps[i]}/><i data-target={target[i]}/></div>
      <span>{name(lamps[i]!)} / {name(target[i]!)}</span>
    </div>)}</div>
    <div className="gd-taps">
      {[t('初始','Start'),t('① 从 X 发黑','① Black from X'),t('② 再从 Y 发白','② White from Y')].map((label,i)=>
        <button key={i} data-pulse-show={i} aria-pressed={step===i} onClick={()=>setStep(i)}>{label}</button>)}
    </div>
    <div role="status">{step===0?t('三盏左灯都白。对照右灯，只有 X 想变黑。','All three left lamps start white. Only X needs to turn black.'):
      step===1?t('黑色从 X 经过 Y 传到 Z，不会在第一站停下。右灯始终不变。','Black travels from X through Y to Z. It does not stop after one hop. The targets never change.'):
      t('白色覆盖 Y 和 Z，但不能逆着箭头传回 X。现在每对灯都一样了。','White replaces black at Y and Z. It cannot travel back to X. Now every pair matches.')}</div>
  </div>
}

function Clock({lang}:Locale){
  const t=local(lang)
  const [time,select]=useState<string>('09:00')
  const row=active(time)
  return <div className="gd-toy" data-clock={time}>
    <div className="gd-links">
      <span>{t('接收机','Receiver')}<b>Q</b></span><span>{t('端口','Port')}<b>U</b></span>
      <span>{t('当时生效的记录','Active record')}<b>{row?.index??'—'}</b></span>
      <span>{t('档案槽位','Archive slot')}<b>{row?.slot??'—'}</b></span>
    </div>
    <div className="gd-axis">{logs.map(r=><span key={r.index} data-log={r.index} data-used={row===r}>
      <b>{r.index}</b><span>● {r.from} ━━ {r.to} ○</span>
    </span>)}</div>
    <div className="gd-markers">{t('● 含开始时刻　○ 不含结束时刻','● Start included　○ End excluded')}</div>
    <div className="gd-taps">{times.map(v=><button key={v} data-clock-show={v}
      aria-pressed={time===v} onClick={()=>select(v)}>{v}</button>)}</div>
    <div role="status">{time==='09:00'?t('正好换班。JUNO 已结束，MOSS 刚生效，沿 MOSS 查到 ☆。','At the changeover JUNO has ended and MOSS has just started. Follow MOSS to ☆.'):
      row?t('还没到交界，查 JUNO，找到 △。','Before the changeover, JUNO leads to △.'):
      t('MOSS 已结束。没有新记录，不能沿用上一条。','MOSS has ended. No new record is listed, so do not reuse the previous one.')}</div>
  </div>
}

function Lesson({lang,id,title}:Locale&{id:string;title:string}){
  const t=local(lang), idx=lang==='zh'?0:1
  const note=notes[id]!
  const course=subject[id]
  const description=background[id]??note.concept
  const [open,toggle]=useState(true)
  const lesson=useRef<HTMLDialogElement>(null)
  const [visit,restart]=useState(0)
  return <section data-guide={id} className="gd-lesson" aria-label={t('本关上手','Quick start')}>
    <div className="gd-lesson-head">
      <button className="gd-disclosure" data-fold aria-expanded={open} aria-controls="gd-steps" onClick={()=>toggle(!open)}>
        {open?'−':'+'} {t('本关怎么玩','How to play')}
      </button>
      <button className="gd-read" data-learn onClick={()=>{restart(n=>n+1);lesson.current?.showModal()}}>
        {t('相关知识与小例子','Basics & example')} <small>{t('免费','Free')}</small> ↗
      </button>
    </div>
    <div className="gd-course" data-course-background>
      <h3>{t('学科背景','Course background')}{course&&<strong data-course-subject>{course[idx]}</strong>}</h3>
      <p>{description[idx]}</p>
    </div>
    <div id="gd-steps" hidden={!open}>
      <div><b>{t('本关要做什么','Your goal')}</b><span data-goal>{note.goal[idx]}</span></div>
      <div><b>{t('怎么操作','What to click')}</b><span data-controls>{note.controls[idx]}</span></div>
      <div><b>{t('怎样才算过关','When it counts')}</b><span data-pass>{note.pass[idx]}</span></div>
    </div>
    <dialog ref={lesson} className="gd-modal gd-example" aria-labelledby="gd-title">
      <header><span>{t('相关知识　/　不消耗提示或算力','BASICS　/　NO HINTS OR CU USED')}</span>
        <button className="dc-plain" data-lesson-close onClick={()=>lesson.current?.close()}>{t('关闭','Close')} ×</button>
      </header>
      <h2 id="gd-title">{title}</h2>
      <p data-concept>{note.concept[idx]}</p>
      <h3>{t('换一组数据试试','Example with different data')}</h3>
      <p data-example>{note.example[idx]}</p>
      {id==='P18'&&<Pulse key={visit} lang={lang}/>}
      {id==='P12'&&<Clock key={visit} lang={lang}/>}
      <footer><small>{t('只演示规则，不会更改你的作答。','This illustration does not change your puzzle.')}</small>
        <button className="dc-action" data-back-to-task onClick={()=>lesson.current?.close()}>{t('回去试试','Try it now')} →</button></footer>
    </dialog>
  </section>
}

export const handbook={Intro,Lesson}
