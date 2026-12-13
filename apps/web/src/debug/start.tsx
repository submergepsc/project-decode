// Standalone local inspection tool: no campaign mount, save loader, unlock writes, or URL options.
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ruins } from '../campaign/ruins'
import { city } from '../metro/city'
import { lab } from '../lab/lab'
import { zero } from '../zero/zero'
import { edit,settle,start } from '../campaign/engine/run'
import type { Track } from '../campaign/engine/run'
import type { Language, Pair } from '../campaign/device'
import { handbook } from '../guide/kit'
import { Menu } from './Menu'
import './device.css'

const all=[ruins,city,lab,zero]
const rooms=all.flatMap(region=>region.devices.map(device=>({region,device})))
const empty=()=>Object.assign({},...all.map(c=>start(c.devices,'zh',c.route).tracks)) as Record<string,Track>

function Inspector(){
  const [lang,switchTo]=useState<Language>('zh')
  const [id,choose]=useState<string|null>(null)
  const [work,store]=useState(empty)
  const [notice,report]=useState<Pair|null>(null)
  const [epoch,bump]=useState(0)
  const room=rooms.find(r=>r.device.id===id)
  const zh=lang==='zh'
  const t=(a:string,b:string)=>zh?a:b
  const text=(p:Pair)=>p[zh?0:1]
  const onLang=()=>switchTo(zh?'en':'zh')
  function jump(target:string|null){
    choose(target)
    report(null)
    document.documentElement.dataset.sector=rooms.find(r=>r.device.id===target)?.region.route.sector??'r01'
    window.scrollTo(0,0)
  }
  useEffect(()=>{document.documentElement.lang=zh?'zh-CN':'en'},[zh])
  if(!room)return <Menu lang={lang} onLang={onLang} onOpen={jump} items={rooms.map(({region,device:d})=>({
    id:d.id,title:text(d.title),region:text(region.name),sector:region.route.sector,
    required:region.route.story.includes(d.id),done:!!work[d.id]!.result,
  }))}/>
  const {region,device:d}=room
  const position=rooms.indexOf(room)
  const track=work[d.id]!
  const draft=track.history[track.cursor]!
  function change(next:Track){
    report(null)
    store(previous=>({...previous,[d.id]:next}))
  }
  function verify(answer:string){
    if(track.result)return
    const checked=region.verify(d.id,answer)
    if(checked!==true){report(checked);return}
    change(settle(track,d.solvedDraft?.(answer)??answer,'solved'))
  }
  function reset(){
    change({history:[d.initial],cursor:0,hints:0,result:null,best:null,witness:null})
    bump(n=>n+1)
  }
  return <div className="dc-shell local-inspector" data-guided="true" data-sector={region.route.sector}>
    <header className="dc-bar">
      <button className="dc-action" data-debug-back onClick={()=>jump(null)}>← {t('返回跳关面板','Level picker')}</button>
      <strong>{t('本机调试','LOCAL DEBUG')}</strong>
      <span>{t('仅本页有效，不写正式存档','In memory only · no campaign saves')}</span>
      <div className="inspect-end">
        <button className="dc-plain" data-debug-prev disabled={!position} onClick={()=>jump(rooms[position-1]!.device.id)}>← {t('上一关','Previous')}</button>
        <button className="dc-plain" data-debug-next disabled={position===rooms.length-1} onClick={()=>jump(rooms[position+1]!.device.id)}>{t('下一关','Next')} →</button>
        <button className="dc-plain" data-lang onClick={onLang}>{t('EN','中文')}</button>
      </div>
    </header>
    <main className="dc-machine" data-device={d.id} key={d.id}>
      <div className="dc-device-title">
        <div><div className="dc-label">{text(region.name)}　/　{d.id}　·　{d.difficulty}</div>
          <h1>{text(d.title)}</h1></div>
        <button className="dc-plain" data-reset onClick={reset}>↻ {t('重置本次测试','Reset this test')}</button>
      </div>
      <handbook.Lesson id={d.id} title={text(d.title)} lang={lang}/>
      <div className="dc-bench">
        <div className="dc-work">
          <div className="dc-panel">
            <d.Panel key={d.id+'-'+epoch} draft={draft} setDraft={value=>change(edit(track,value))}
              lang={lang} disabled={!!track.result} audioEnabled={false} submit={verify}/>
          </div>
          {track.result?
            <div className="dc-result" data-result="solved"><div><b>{t('测试通过 · 不计入剧情','Verified · not campaign progress')}</b>
              <p>{text(d.archive)}</p></div><button className="dc-plain" onClick={reset}>{t('再测一次','Retry')}</button></div>:
            <div className="dc-controls">
              <button className="dc-plain" data-undo disabled={!track.cursor} onClick={()=>change({...track,cursor:track.cursor-1})}>↶ {t('撤销一步','Undo')}</button>
              <button className="dc-plain" data-redo disabled={track.cursor===track.history.length-1} onClick={()=>change({...track,cursor:track.cursor+1})}>↷ {t('重做','Redo')}</button>
              {notice?<p role="alert" data-error>{text(notice)}</p>:<small/>}
              {!d.autoSubmit&&<button className="dc-action" data-verify onClick={()=>verify(draft)}>{t('验证','Verify')} →</button>}
            </div>}
        </div>
        <aside className="dc-guide"><div className="dc-manual"><div className="dc-row">
          <b>{t('设备说明','Device manual')}</b><small>{d.id}</small></div>
          <p className="gd-full-goal">{text(d.goal)}</p>
          <ol>{d.rules.map((line,i)=><li key={i}>{text(line)}</li>)}</ol>
        </div></aside>
      </div>
    </main>
  </div>
}
createRoot(document.getElementById('root')!).render(<Inspector/>)
