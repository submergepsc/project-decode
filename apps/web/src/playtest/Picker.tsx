import { useEffect, useId, useRef, useState } from 'react'
import type { TrialPickerProps } from '../campaign/player'
import './picker.css'

const normalize=(value:string)=>value.normalize('NFKC').trim().toLowerCase()

export function Picker({chapters,lang,onJump,onClose}: TrialPickerProps){
  const modal=useRef<HTMLDialogElement>(null)
  const title=useId(), searchId=useId()
  const [sector,setSector]=useState('all')
  const [input,search]=useState('')
  const zi=lang==='zh'?0:1
  const t=(zh:string,en:string)=>zi===0?zh:en
  const query=normalize(input)
  const numeric=/^(?:p\s*)?(\d{1,2})$/.exec(query)
  const groups=chapters.filter(chapter=>sector==='all'||sector===chapter.route.sector).map(chapter=>({
    chapter,
    devices:chapter.devices.filter(device=>numeric? Number(device.id.slice(1))===Number(numeric[1])
      : normalize(device.id+' '+device.title.join(' ')).includes(query)),
  })).filter(group=>group.devices.length)
  const shown=groups.reduce((n,g)=>n+g.devices.length,0)
  const total=chapters.reduce((n,c)=>n+c.devices.length,0)

  useEffect(()=>{ const dialog=modal.current; dialog?.showModal(); return ()=>dialog?.close() },[])
  return <dialog ref={modal} className="dc-dialog dc-playtest-picker" data-playtest-picker aria-labelledby={title}
    onCancel={event=>{event.preventDefault();onClose()}}>
    <div className="dc-row">
      <div><div className="dc-label">{t('地图试玩','MAP PLAYTEST')}</div><h2 id={title}>{t('试玩跳关','Jump to a puzzle')}</h2></div>
      <button type="button" className="dc-plain" data-playtest-close onClick={onClose}>{t('关闭','Close')} ×</button>
    </div>
    <p>{t('可直接玩任意关。返回时回到那一章的地图，跳关不推进主线，也不会写入存档。',
      'Play any puzzle directly and return to its chapter map. Jumps do not advance the story or write saves.')}</p>
    <form className="dc-playtest-search" onSubmit={event=>{
      event.preventDefault()
      const match=groups[0]?.devices[0]
      if(shown===1&&match)onJump(match.id)
    }}>
      <label htmlFor={searchId}>{t('查找关卡','Find a puzzle')}</label>
      <input id={searchId} type="search" placeholder={t('例如 P01 或关卡名称','E.g. P01 or puzzle title')}
        data-playtest-search value={input} onChange={event=>search(event.currentTarget.value)}
        onKeyDown={event=>{if(event.key==='Escape'&&!event.nativeEvent.isComposing){event.preventDefault();onClose()}}}/>
      <span role="status">{shown} / {total}</span>
    </form>
    <nav className="dc-playtest-sectors" aria-label={t('按章节筛选','Filter by chapter')}>
      {['all',...chapters.map(chapter=>chapter.route.sector)].map(key=><button key={key} type="button"
        className="dc-plain" data-playtest-sector={key} aria-pressed={sector===key} onClick={()=>setSector(key)}>
        {key==='all'?t('全部','All'):key.toUpperCase()}
      </button>)}
    </nav>
    <div className="dc-playtest-groups">
      {groups.map(({chapter,devices})=><section key={chapter.route.sector}>
        <h3>{chapter.route.sector.toUpperCase()} · {chapter.name[zi]}</h3>
        <div className="dc-playtest-devices">
          {devices.map(device=><button type="button" key={device.id} className="dc-plain"
            data-playtest-jump={device.id} onClick={()=>onJump(device.id)}>
            <b>{device.id}</b> <span>{device.title[zi]}</span>
          </button>)}
        </div>
      </section>)}
      {!shown && <p>{t('没有找到这关，试试关卡编号或标题。','No matches. Try a puzzle number or title.')}</p>}
    </div>
  </dialog>
}
