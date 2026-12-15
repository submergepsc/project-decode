import { useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import type { Device, Pair, Completion } from './device'
import type { Route } from './engine/run'
import { register } from './engine/registry'
import { edit, fees, historyDepth, reset, restore, settle, start, unlocked, unlockHint, update } from './engine/run'
import type { Run, Track } from './engine/run'
import { decodeSave, encodeSave, loadSave, saveGame } from './storage'
import { audioIsEnabled, disableAudio, enableAudio, playCue, setMusicScene } from './audio'
import './shell.css'

interface ChapterSettings {
  readonly route: Route
  readonly devices: readonly Device[]
  readonly WorldMap: typeof import('./world').WorldMap
  readonly Finale: typeof import('./world/Finale').Finale
  readonly name: Pair
  readonly objective: Pair
  readonly restored: Pair
  readonly line: (next: string | undefined) => Pair
  readonly enterLabel: Pair
  readonly endingLabel: Pair
}
export function chapter(options: ChapterSettings) {
  const devices = [...options.devices].sort((a,b)=>a.id.localeCompare(b.id))
  return { ...options, devices, ...register(devices,options.route) }
}
type Chapter = ReturnType<typeof chapter>
// Only the guided entry imports the handbook at runtime. Older editions retain their map and save namespace.
type Handbook = typeof import('../guide/kit').handbook
const count = (run: Run, result?: Completion) => Object.values(run.tracks).filter(t=>result ? t.best===result : !!t.best).length
type Saving = 'busy' | 'saved' | 'failed' | 'conflict'
type Page = 'map' | 'device' | 'ending'
type Overlay = 'archives' | 'save' | 'restart' | 'import'
// Session preference: new tabs default to sound, and an explicit mute survives chapter changes.
let playtestSound = true
let turningOn: Promise<boolean> | undefined
function startPlaytestSound() {
  if (turningOn) return turningOn
  turningOn = enableAudio().finally(()=>{ turningOn=undefined })
  return turningOn
}
export type TrialPickerProps = {
  chapters: readonly Chapter[]
  lang: Run['lang']
  onJump: (id: string) => void
  onClose: () => void
}
type Trial = {
  Picker: ComponentType<TrialPickerProps>
  chapters: readonly Chapter[]
  direct: boolean
  entry: Page
  remember: (run: Run) => void
  resume: (lang: Run['lang']) => void
  advance: (id: string, lang: Run['lang']) => void
  jump: (id: string, lang: Run['lang']) => void
  map: (lang: Run['lang']) => void
}

function exportRun(run: Run, sector: Route['sector']) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([encodeSave(run,sector)],{type:'application/json'}))
  a.href = url
  a.download = 'Decode-' + sector.toUpperCase() + '-' + count(run) + '.json'
  a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),2000)
}

function App({ initial, revision, note, blocked, chapter: config, others, change, guide, trial }: {
  guide: Handbook | undefined
  trial?: Trial
  chapter: Chapter; others: readonly Chapter[]; change: (target: Chapter, lang: Run['lang'])=>void
  initial: Run; revision: number; note: Pair | null; blocked: boolean
}) {
  const { devices, WorldMap, Finale, verify, meta, route } = config
  const { story, sector } = route
  const code = sector.toUpperCase()
  const get = (id: string) => devices.find(d=>d.id===id)!
  const [run,setRun] = useState(initial)
  const [page,setPage] = useState<Page>(trial?.entry ?? 'map')
  const [picking,pick] = useState(false)
  const [overlay,show] = useState<Overlay | null>(null)
  const [error,report] = useState<Pair | null>(null)
  const [message,notify] = useState<Pair | null>(note)
  const [audio,sound] = useState(()=>Boolean(trial) && audioIsEnabled())
  const [prefersSound,setPrefersSound] = useState(playtestSound)
  const [save,status] = useState<Saving>(blocked ? 'failed' : 'saved')
  const [pending,preview] = useState<Run | null>(null)
  const [epoch,bump] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const storage = useRef({revision, blocked, serial:0, tail:Promise.resolve()})
  const lang=run.lang, zh=lang==='zh'
  const l=(pair: Pair)=>pair[zh?0:1]
  const t=(cn:string,en:string)=>zh?cn:en
  const d=get(run.current), track=run.tracks[d.id]!
  const draft=track.history[track.cursor]!
  const next=story.find(id=>!run.tracks[id]?.best)
  const ordered=trial?.chapters.flatMap(chapter=>chapter.devices.map(device=>device.id)) ?? []
  const sequential=ordered[ordered.indexOf(d.id)+1]
  const fullEdition = others.length===3
  const following = fullEdition ? others.find(c=>c.route.sector>sector) : undefined
  // The standalone playtest frees travel without changing tracks, rewards or the official unlock rules.
  const canEnter = (id:string) => trial ? Object.hasOwn(run.tracks,id) : unlocked(run,id,route)
  const rawNodes = devices.map(item=>({
    id:item.id, title:l(item.title), required:story.includes(item.id),
    status:run.tracks[item.id]!.best ?? (canEnter(item.id)? 'open' as const : 'locked' as const),
  }))

  useEffect(()=>{ document.documentElement.lang = zh?'zh-CN':'en' },[zh])
  useEffect(()=>{
    if (overlay && !dialog.current?.open) dialog.current?.showModal()
    if (!overlay) dialog.current?.close()
  },[overlay])
  useEffect(()=>{window.scrollTo(0,0)},[page,run.current])
  useEffect(()=>{
    if (trial) setMusicScene(page==='device' && d.id==='P27' ? null : sector)
  },[trial,page,d.id,sector])
  useEffect(()=>{
    if (!trial || !prefersSound || audio) return
    let live=true
    // Don't create a suspended context on page load. The first real interaction unlocks Web Audio.
    const unlock = (event:Event) => {
      if (!event.isTrusted || !playtestSound || (event.target instanceof Element && event.target.closest('[data-audio]'))) return
      if (event instanceof KeyboardEvent && (event.repeat || ['Alt','Control','Shift','Meta','Tab','Escape'].includes(event.key))) return
      void startPlaytestSound().then(enabled=>{if(live && playtestSound && enabled)sound(true)})
    }
    document.addEventListener('click',unlock,true)
    document.addEventListener('keydown',unlock,true)
    return ()=>{
      live=false
      document.removeEventListener('click',unlock,true)
      document.removeEventListener('keydown',unlock,true)
    }
  },[trial,prefersSound,audio])

  function saveRun(nextRun: Run) {
    if (nextRun === run) return
    setRun(nextRun)
    if (trial) { trial.remember(nextRun); return }
    const slot=storage.current
    if (slot.blocked) return
    status('busy')
    const serial=++slot.serial
    slot.tail=slot.tail.then(async()=>{
      if (slot.blocked) return
      slot.revision=await saveGame(nextRun,slot.revision,sector,guide?'guided':'classic')
      if (serial===slot.serial) status('saved')
    }).catch((e:unknown)=>{
      slot.blocked=true
      const conflict=e instanceof Error && e.message==='CONFLICT'
      status(conflict?'conflict':'failed')
      notify(conflict
        ? ['另一个窗口已有新进度。本窗口已停止写入；可导出后刷新。','Another window has newer progress. Saving paused. Export before reloading.']
        : ['无法自动保存。仍可继续游戏，请用存档菜单导出进度。','Autosave unavailable. Keep playing and export from Saves.'])
    })
  }
  function saveTrack(updated:Track) {
    report(null)
    if (updated!==track) saveRun(update(run,updated))
  }
  function enter(id:string) {
    if (!canEnter(id)) return
    playCue('open'); report(null); setPage('device')
    if (run.current!==id) saveRun({...run,current:id})
  }
  function home(){
    if (trial?.direct) { trial.map(lang); return }
    show(null);report(null);setPage('map')
  }
  function ending(){if(!next){playCue('finale');setPage('ending')}}
  function submit(value:string,result:Completion='solved') {
    if (track.result || !canEnter(d.id) || (result==='assisted' && (track.hints!==6 || trial?.direct))) return
    const checked=verify(d.id,value)
    if (checked!==true){report(checked);playCue('error');return}
    const final=d.solvedDraft?.(value)??value
    saveTrack(settle(track,final,result))
    playCue('clear')
  }
  function replace(value:Run){saveRun(value); preview(null);home();bump(n=>n+1)}
  function download(){
    try { exportRun(run,sector) }
    catch {notify(['档案太大，暂时无法导出。','This save is too large to export.']);show(null)}
  }
  async function readImport(file: File){
    try {
      if(file.size>1024*1024)throw new Error('TOO_LARGE')
      preview(restore(decodeSave(await file.text(),sector),devices,route))
      show('import')
    } catch {
      notify(['存档损坏、过大或与本章不兼容，当前进度未改变。','Damaged, oversized or incompatible save. Progress was not changed.'])
      show(null)
    }
  }
  const saveLabel = {
    busy:t('保存中','Saving'),saved:t('本地存档','Local save'),failed:t('未保存','Save offline'),conflict:t('存档冲突','Save conflict'),
  }
  const goNext = () => next ? enter(next) : ending()
  function goSequential() {
    if (!trial || !sequential) return
    if (trial.direct) trial.jump(sequential,lang)
    else if (devices.some(device=>device.id===sequential)) enter(sequential)
    else trial.advance(sequential,lang)
  }
  const loadTitle = (id:string) => id+'  ·  '+l(get(id).title)
  const cleared=count(run)
  function travel(other: Chapter){
    if (save==='busy') return
    if (storage.current.blocked && !window.confirm(t('进度未保存，切换前请先导出。仍要切换吗？','Progress is not saved. Export first. Switch anyway?'))) return
    if (!trial) disableAudio()
    change(other, lang)
  }
  return <div className="dc-shell" data-sector={sector} data-full={fullEdition || undefined} data-guided={guide?true:undefined} data-playtest={trial?(trial.direct?'jump':'campaign'):undefined}>
    <header className="dc-bar">
      <div className="dc-brand"><svg viewBox="0 0 36 36" width="34" aria-hidden="true">
        <path d="M18 1 34 10v16L18 35 2 26V10Z M18 7 28 13v10L18 29 8 23V13Z" fill="currentColor" fillRule="evenodd"/>
        <path d="m18 12 6 3v6l-6 3-6-3v-6Z" fill="currentColor"/>
      </svg><div>PROJECT <b>:</b> DECODE<small>{t('解码协议','NEXUS RESTORATION')}</small></div></div>
      {page==='device' && <button className="dc-plain" data-home data-playtest-return={trial?.direct||undefined} onClick={home}>← {t('返回地图','Map')}</button>}
      {page!=='device' && others.map(other =>
        <button key={other.route.sector} data-chapter={other.route.sector} disabled={save==='busy'}
          className="dc-chapter dc-plain" onClick={()=>travel(other)}>
          <span>{other.route.sector.toUpperCase()}</span> {l(other.name)} ↗
        </button>)}
      {trial && page==='map' && <button className="dc-plain" data-playtest-open type="button" aria-haspopup="dialog"
        aria-expanded={picking} onClick={()=>pick(true)}>{t('试玩跳关','Jump to puzzle')} ↗</button>}
      {trial?.direct && <span className="dc-trial-label" data-playtest-isolated>{t('单关试玩 · 不计入主线','Single puzzle · no story progress')}</span>}
      <div className="dc-tally">{guide?t('已修复','Restored'):t('设备','Devices')} <strong>{cleared}</strong>{!guide && ' / '+devices.length} <i/> <strong>{run.cu}</strong> CU</div>
      {guide && <guide.Intro lang={lang} sector={sector} onSwitch={()=>saveRun({...run,lang:zh?'en':'zh'})}
        firstTitle={l(get(story[0]!).title)} onStart={page==='map'&&next===story[0]?goNext:undefined}/>}
      {!trial?.direct && <button className="dc-tool" data-archives onClick={()=>show('archives')}>{t('档案','Archives')}</button>}
      {trial ? !trial.direct && <button className="dc-tool" data-playtest-progress onClick={()=>show('save')}>
        {t('临时进度','Session progress')}
      </button> : <button className="dc-tool" data-save={save} onClick={()=>show('save')}>{saveLabel[save]}</button>}
      <button className="dc-tool" data-audio aria-pressed={audio}
        title={trial?t('切换背景音乐与提示音','Toggle background music and sound effects'):undefined} onClick={async()=>{
        if(audio || (trial && turningOn)){
          if(trial){playtestSound=false;setPrefersSound(false)}
          disableAudio();sound(false);return
        }
        if(trial){playtestSound=true;setPrefersSound(true)}
        const enabled=await (trial?startPlaytestSound():enableAudio())
        if(trial && !playtestSound)return
        sound(enabled)
        if(enabled)playCue('open')
        else notify(['浏览器未能启动音频，请再试一次。','The browser could not start sound. Please try again.'])
      }}>{audio?t('声音开','Sound on'):trial&&prefersSound?t('开启声音','Enable sound'):t('声音关','Sound off')}</button>
      <button className="dc-plain" data-lang aria-label={t('切换为英文','Switch to Chinese')} onClick={()=>saveRun({...run,lang:zh?'en':'zh'})}>{t('EN','简中')}</button>
    </header>
    {trial && picking && page==='map' && <trial.Picker chapters={trial.chapters} lang={lang}
      onClose={()=>pick(false)} onJump={id=>{pick(false);trial.jump(id,lang)}}/>}
    {message && <div role="alert" className="dc-banner">{l(message)} <button onClick={()=>notify(null)} aria-label={t('关闭','Close')}>×</button></div>}
    {page==='map' && <main className="dc-map-layout" data-guide-map={guide?sector:undefined}>
      {trial && <p className="dc-playtest-pan">{t('左右滑动地图，点亮起的节点即可进入。','Swipe to explore the map, then tap any node.')}</p>}
      <WorldMap lang={lang} nodes={rawNodes} current={run.current} onOpen={enter} />
      <aside className="dc-rail">
        <div className="dc-label"><i/> RELAY　/　{code.slice(1)}</div>
        <h1>{l(next ? config.objective : config.restored)}</h1>
        <p className="dc-narrative">{l(config.line(next))}</p>
        <div className="dc-row"><b>{t('主线信号','Main signal')}</b><small>{story.filter(id=>run.tracks[id]!.best).length} / {story.length}</small></div>
        <div className="dc-chain">{story.map(id=>
          <button key={id} disabled={!canEnter(id)} data-stage={run.tracks[id]!.best??(id===next?'next':'later')} onClick={()=>enter(id)}>
            <span>{id}</span> {l(get(id).title)} <b>{run.tracks[id]!.best==='solved'?'✓':run.tracks[id]!.best?'≈':id===next||trial?'→':'·'}</b>
          </button>)}</div>
        <button className="dc-action dc-wide" data-next={next} data-ending={next?undefined:true} onClick={goNext}>
          {next ? (next===story[0] ? l(config.enterLabel):t('继续主线','Continue')+' · '+next) : l(config.endingLabel)}　→
        </button>
        <p className="dc-sub">{sector==='r04' ? t('四间极限室可独立挑战，不影响主线通关。','All four challenge rooms are optional and independent.')
          : t('虚线连接的是可选支线。完成后可随时重玩。','Dotted routes are optional. Replay any restored device.')}</p>
        {trial && <nav className="dc-project-links" aria-label={t('项目链接','Project links')}>
          <a href="https://github.com/submergepsc/project-decode" target="_blank" rel="noopener noreferrer">{t('游戏源码','Source code')}</a>
          <a href="https://linux.do/" target="_blank" rel="noopener noreferrer">LINUX DO</a>
        </nav>}
      </aside>
    </main>}
    {page==='device' && <main className="dc-machine" data-device={d.id}>
      <div className="dc-bench">
      <div className="dc-device-left">
      <div className="dc-device-title">
        <div>
          <div className="dc-label">{code}　/　{d.id}　·　{d.difficulty}　·　{story.includes(d.id)?t('主线','MAIN'):t('支线','OPTIONAL')}</div>
          <h1>{l(d.title)}</h1>{!guide&&<p>{l(d.goal)}</p>}
        </div>
        <button className="dc-plain" data-reset onClick={()=>{bump(n=>n+1); saveTrack(reset(track,d.initial))}}>
          ↻ {track.result?t('重玩本关','Replay device'):t('重置关卡','Reset puzzle')}
        </button>
      </div>
      {guide&&<guide.Lesson key={d.id} id={d.id} lang={lang} title={l(d.title)}/>}
        <div className="dc-work">
          <div className="dc-panel">
            <d.Panel key={d.id+'-'+epoch} draft={draft} setDraft={value=>saveTrack(edit(track,value))}
              lang={lang} audioEnabled={audio && !overlay} disabled={!!track.result} submit={value=>submit(value)} />
          </div>
          {track.result ? <div className="dc-result" data-result={track.result}>
            <div><b>{trial?.direct?t('✓ 本关验证通过','✓ Puzzle verified'):track.result==='solved'
              ?t('✓ 设备已恢复','✓ Device restored'):t('≈ 辅助通关','≈ Assisted clear')}</b><p>{l(d.archive)}</p></div>
            {trial ? <nav className="dc-result-nav" aria-label={t('通关后导航','After-clear navigation')}>
              <button type="button" className="dc-action" data-result-story data-ending={!trial.direct&&!next?true:undefined}
                data-next={trial.direct?undefined:next} onClick={()=>trial.direct?trial.resume(lang):goNext()}>
                {story.includes(d.id)?t('继续主线','Continue story'):t('回到主线','Return to story')}
                {!trial.direct && next ? ' · '+next : ''} →
              </button>
              <button type="button" className="dc-plain" data-sequential-next={sequential??''} disabled={!sequential} onClick={goSequential}>
                {t('下一关','Next level')}{sequential?' · '+sequential+' →':t(' · 已到最后一关',' · Final level')}
              </button>
            </nav> : <button className="dc-action" data-ending={next?undefined:true} data-next={next} onClick={goNext}>{next
                ? t('继续主线','Continue')+' · '+next : l(config.endingLabel)} →</button>}
          </div> : <div className="dc-controls">
            <button className="dc-plain" data-undo disabled={!track.cursor} onClick={()=>{
              playCue('undo');saveTrack({...track,cursor:track.cursor-1})
            }}>↶ {t('撤销一步','Undo')}</button>
            <button className="dc-plain" data-redo disabled={track.cursor>=track.history.length-1}
              onClick={()=>saveTrack({...track,cursor:track.cursor+1})}>↷ {t('重做','Redo')}</button>
            {error ? <p role="alert" data-error>{l(error)}</p> : <small>{track.history.length>=historyDepth?t('保留最近 128 步','Latest 128 states'):''}</small>}
            {!d.autoSubmit && <button className="dc-action" data-verify onClick={()=>submit(draft)}>{t('验证','Verify')} →</button>}
          </div>}
          {track.history.length>1 && <Replay device={d} track={track} lang={lang} key={d.id+'-'+track.cursor} />}
        </div>
      </div>
        <aside className="dc-guide">
          <div className="dc-manual">
            <div className="dc-row"><b>{t('设备说明','Device manual')}</b><small>{d.id}</small></div>
            {guide&&<p className="gd-full-goal">{l(d.goal)}</p>}
            <ol>{d.rules.map((r,i)=><li key={i}>{l(r)}</li>)}</ol>
            <details><summary>{t('难度分布','Difficulty profile')}</summary>
              <div className="dc-profile">{meta(d.id).profile.map((s,i)=><label key={i}>
                {t('深度,广度,逻辑,信息,算法,关联,操作,跨关','Depth,Breadth,Logic,Data,Algorithms,Rules,Actions,Links').split(',')[i]}
                <meter value={s} max={10}/>{s}
              </label>)}</div>
            </details>
          </div>
          <div className="dc-manual dc-hints">
            <div className="dc-row"><b>{t('分级提示','Hints')}</b><small>{track.hints} / 6</small></div>
            <div className="dc-ruler">{d.hints.map((_,i)=><i key={i} data-lit={i<track.hints}/>)}</div>
            {d.hints.slice(0,track.hints).map((h,i)=><p key={i}><b>H{i+1}</b> {l(h)}</p>)}
            {!track.result && (track.hints<6 ? run.cu>=fees[track.hints]! ?
              <button className="dc-plain dc-wide" data-hint onClick={()=>{playCue('hint');saveRun(unlockHint(run))}}>
                {t('查看提示','Reveal hint')} H{track.hints+1}　·　{fees[track.hints]} CU
              </button> : <button className="dc-plain dc-wide" data-refill onClick={()=>saveRun({...run,cu:1000})}>{t('免费补充算力','Refill compute for free')}</button>
              : trial?.direct ? null
              : <button className="dc-action dc-wide" data-assist onClick={()=>submit(d.assistDraft?.(draft)??d.solution,'assisted')}>{t('应用 H6 辅助解','Apply H6 solution')}</button>)}
            <small>{trial?.direct?t('提示可免费重读；单关试玩需手动验证。','Reread hints for free. Direct jumps require manual solving.')
              : t('重读免费。应用 H6 会标为辅助通关。','Reread for free. Applying H6 marks an assisted clear.')}</small>
          </div>
        </aside>
      </div>
    </main>}
    {page==='ending' && <Finale lang={lang} onMap={home} onRestart={()=>show('restart')}
      solved={count(run,'solved')} assisted={count(run,'assisted')} />}
    {page==='ending' && following && <nav className="dc-follow" aria-label={t('章节衔接','Chapter transition')}>
      <button type="button" className="dc-action" disabled={save==='busy'} onClick={()=>travel(following)}
        data-continue={following.route.sector}>
        {t('下一章','Next chapter')} · {following.route.sector.toUpperCase()} {l(following.name)} →
      </button>
    </nav>}
    <dialog ref={dialog} onCancel={()=>show(null)} className="dc-dialog">
      <div className="dc-row"><b>{overlay==='archives'?t('已恢复档案','Recovered archives'):t('本地进度','Local progress')}</b>
        <button className="dc-plain" aria-label={t('关闭','Close')} onClick={()=>show(null)}>×</button></div>
      {overlay==='archives' && <>
        {!cleared && <p>{t('每恢复一台设备，就会在这里留下档案。','Each restored device adds a record here.')}</p>}
        {devices.filter(item=>run.tracks[item.id]!.best).map(item=><section key={item.id}>
          <b>{loadTitle(item.id)}</b><p>{l(item.archive)}</p>
        </section>)}
      </>}
      {overlay==='save' && trial && <>
        <p>{t('试玩进度仅在当前页面保留，刷新即清空，不会读取或改动任何正式存档。跳关的结果与主线进度分开。',
          'Playtest progress lasts until refresh and never reads or changes your saves. Direct jumps do not change story progress.')}</p>
        <button className="dc-plain" data-restart onClick={()=>show('restart')}>{t('重开本章主线','Restart chapter story')}</button>
      </>}
      {overlay==='save' && !trial && <>
        {guide && <p data-save-notice>{t('新手版独立保存，不会改动原版。接续旧进度：先在原版导出对应章节的存档，再在这里导入并确认。','This edition saves separately. To continue a classic game, export that chapter in the original edition, then import and confirm it here.')}</p>}
        {others.length>0 && <p><b>{code} · {l(config.name)}</b>　{t('各章独立保存。请切换到对应章节再导入。','Saves are separate. Switch to the matching chapter before importing.')}</p>}
        <p>{t('自动保存在当前浏览器。换电脑、移动文件或清除浏览器数据前，请先导出。','Saved in this browser. Export before moving the file, switching devices or clearing browser data.')}</p>
        <div className="dc-actions">
          <button className="dc-action" data-export onClick={download}>{t('导出存档','Export save')}</button>
          <label className="dc-plain">{t('导入存档','Import save')}
            <input type="file" data-import accept=".json,application/json" onChange={e=>{
              const file=e.target.files?.[0];e.target.value='';if(file)void readImport(file)
            }}/>
          </label>
          <button className="dc-plain" data-restart onClick={()=>show('restart')}>{t('重新开始','Start over')}</button>
        </div>
      </>}
      {(overlay==='restart' || overlay==='import') && <>
        <p>{overlay==='restart' ? t('要从头开始吗？本章的进度和档案将重置。','Start over? This resets progress and archives for this chapter.')
          : t('导入将替换当前进度。已恢复设备：','Import will replace your current progress. Restored devices: ') + (pending?count(pending):0)+' / '+devices.length}</p>
        <div className="dc-actions">{!trial && <button className="dc-plain" onClick={download}>{t('先备份当前进度','Export current progress')}</button>}
          <button className="dc-action" data-confirm onClick={()=>replace(overlay==='import'&&pending?pending:start(devices,lang,route))}>{t('确认','Confirm')}</button>
        </div>
      </>}
    </dialog>
  </div>
}

function Replay({device,track,lang}:{device:Device;track:Track;lang:Run['lang']}) {
  const [step,seek]=useState(0)
  const [open,toggle]=useState(false)
  return <details className="dc-replay" onToggle={event=>toggle(event.currentTarget.open)}>
    <summary>{lang==='zh'?'操作回看':'Review moves'}　{track.cursor} / {track.history.length-1}</summary>
    {open && <div className="dc-review">
    <label>{lang==='zh'?'只读回看':'Read-only replay'}　{step} / {track.history.length-1}
      <input type="range" min={0} max={track.history.length-1} value={step} onChange={e=>seek(+e.target.value)}/></label>
    <div inert><device.Panel key={step} lang={lang} disabled draft={track.history[step]??device.initial}
      setDraft={()=>{}} submit={()=>{}} /></div>
    </div>}
  </details>
}

// Separate entry points can share this player without a network request.
// Switching chapters unmounts the old player and reads only the target slot.
export function boot(primary: Chapter, ...alternates: Chapter[]) {
  mountCampaign(primary,alternates)
}

export function mountCampaign(primary: Chapter, alternates: Chapter[], guide?:Handbook, Picker?:ComponentType<TrialPickerProps>) {
  const chapters = [primary,...alternates].sort((a,b)=>a.route.sector.localeCompare(b.route.sector))
  const root = createRoot(document.getElementById('root')!)
  // A playtest tab has two independent, ephemeral runs: normal chapter progression and direct jumps.
  const storyRuns = new Map<Route['sector'], Run>()
  const jumpRuns = new Map<Route['sector'], Run>()
  let campaignChapter = primary
  async function change(chapter: Chapter, lang: Run['lang'] = 'zh', target?: string, storyEntry?: string | true) {
    const { route, devices, name } = chapter
    const others = chapters.filter(c=>c!==chapter)
    if (others.length) {
      try { history.replaceState(null, '', '#' + route.sector) } catch { /* Some file viewers disallow this. */ }
    }
    document.documentElement.dataset.sector = route.sector
    document.title = '解码协议 · ' + name[0] + ' / PROJECT : DECODE'
    if (Picker) {
      if (!target) campaignChapter = chapter
      const runs = target ? jumpRuns : storyRuns
      const previous = runs.get(route.sector) ?? start(devices,lang,route)
      const storyTarget = storyEntry===true ? route.story.find(id=>!previous.tracks[id]?.best) : storyEntry
      const selected = target ?? storyTarget
      const initial = selected ? {...previous,lang,current:selected} : {...previous,lang}
      const entry: Page = selected ? 'device' : storyEntry===true ? 'ending' : 'map'
      root.render(<App key={route.sector+':' + (target ?? 'story')} initial={initial} revision={0} blocked={false}
        note={null} chapter={chapter} others={others} change={change} guide={guide} trial={{
          Picker, chapters, direct: Boolean(target), entry,
          remember: value=>{ runs.set(route.sector,value) },
          resume: nextLang=>{ void change(campaignChapter,nextLang,undefined,true) },
          advance: (id,nextLang)=>{
            const destination=chapters.find(candidate=>candidate.devices.some(device=>device.id===id))
            if (destination) void change(destination,nextLang,undefined,id)
          },
          map: nextLang=>{ void change(chapter,nextLang) },
          jump: (id,nextLang)=>{
            const destination=chapters.find(candidate=>candidate.devices.some(device=>device.id===id))
            if (destination) void change(destination,nextLang,id)
          },
        }}/>)
      return
    }
    root.render(null)
    let initial = start(devices,lang,route)
    let blocked = false
    let revision = 0
    let note: Pair | null = null
    try {
      const saved = await loadSave(route.sector,guide?'guided':'classic')
      if (saved) {
        initial = restore(saved.payload,devices,route)
        revision = saved.revision
        if (saved.recovered) note = ['已从上一个有效存档恢复。','Recovered the previous valid save.']
      }
    } catch {
      blocked = true
      note = ['存档不可用。本次可游玩，请手动导出进度。','Save unavailable. You can play and export progress manually.']
    }
    root.render(<App key={route.sector} initial={initial} revision={revision} blocked={blocked}
      note={note} chapter={chapter} others={others} change={change} guide={guide}/>)
  }
  void change(chapters.find(c=>location.hash==='#'+c.route.sector) ?? primary)
}
