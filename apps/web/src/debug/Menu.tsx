import { useId, useRef, useState } from 'react'
import './menu.css'

type Props = {
  items: readonly {id:string;title:string;region:string;sector:string;required:boolean;done:boolean}[]
  lang: 'zh'|'en'
  onOpen: (id:string)=>void
  onLang: ()=>void
}

const normalize = (value:string) => value.normalize('NFKC').trim().toLowerCase()

function matches(item:Props['items'][number],query:string) {
  if (!query) return true
  const numeric = /^(?:p\s*)?(\d{1,2})$/.exec(query)
  if (numeric) {
    const id = /^p(\d{1,2})$/.exec(normalize(item.id))
    return Boolean(id && Number(id[1]) === Number(numeric[1]))
  }
  const text = normalize(item.id + ' ' + item.title)
  return query.split(/\s+/).every(part => text.includes(part))
}

export function Menu({items,lang,onOpen,onLang}:Props) {
  const [sector,setSector] = useState('all')
  const [search,setSearch] = useState('')
  const searchId = useId()
  const resultsId = useId()
  const input = useRef<HTMLInputElement>(null)
  const t = (zh:string,en:string) => lang === 'zh' ? zh : en
  const regions = new Map(items.map(item => [item.sector,item.region]))
  const query = normalize(search)
  const visible = items.filter(item => (sector === 'all' || item.sector === sector) && matches(item,query))
  const groups = [...regions].map(([key,region]) => ({
    sector:key, region, items:visible.filter(item => item.sector === key),
  })).filter(group => group.items.length)
  const done = items.filter(item => item.done).length

  function clearSearch() {
    setSearch('')
    input.current?.focus()
  }

  return <main className="debug-menu" data-debug-menu>
    <div className="debug-frame">
      <div className="debug-top">
        <div className="debug-brand">PROJECT <b>:</b> DECODE <small>LOCAL CONSOLE</small></div>
        <button className="debug-lang" type="button" data-debug-lang onClick={onLang}
          aria-label={t('切换为英文','Switch to Chinese')}>{t('EN','简中')}</button>
      </div>
      <section className="debug-hero" aria-labelledby={searchId+'-title'}>
        <div>
          <p className="debug-kicker">{t('本机调试 / 非正式进度','LOCAL DEBUG / NOT CAMPAIGN PROGRESS')}</p>
          <h1 id={searchId+'-title'}>{t('设备调试台','Device Debug Console')}</h1>
          <p className="debug-note">{t('任意关卡可直接进入。本页实测结果不写入玩家存档。',
            'Open any puzzle directly. Results in this tab are never written to player saves.')}</p>
        </div>
        <div className="debug-meter" aria-label={t('本页实际通过数量','Verified clears in this tab')}>
          <small>{t('本页实测通过','VERIFIED IN THIS TAB')}</small>
          <strong>{done}<i> / {items.length}</i></strong>
        </div>
        <svg className="debug-etch" viewBox="0 0 600 160" aria-hidden="true">
          <path d="M-20 110h203l44-44h112l40-40h207M130 149h172l48-48h123l40-40h96M270 16h120l18-18h179M459 136h55l27-27h76"/>
          <circle cx="227" cy="66" r="5"/><circle cx="379" cy="26" r="5"/>
          <circle cx="350" cy="101" r="5"/><circle cx="513" cy="61" r="5"/>
        </svg>
      </section>
      <div className="debug-filters">
        <div className="debug-find">
          <label htmlFor={searchId}>{t('查找关卡','Find a puzzle')}</label>
          <input id={searchId} ref={input} type="search" value={search} data-debug-search
            aria-controls={resultsId} placeholder={t('关卡编号或名称','Puzzle number or title')}
            onChange={event=>setSearch(event.currentTarget.value)}
            onKeyDown={event=>{
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Escape' && search) {
                event.preventDefault()
                event.stopPropagation()
                clearSearch()
              } else if (event.key === 'Enter' && visible.length === 1) {
                event.preventDefault()
                onOpen(visible[0]!.id)
              }
            }}/>
          <button className="debug-clear" type="button" disabled={!search} onClick={clearSearch}
            aria-label={t('清空搜索','Clear search')}>×</button>
        </div>
        <nav className="debug-sectors" aria-label={t('按章节筛选','Filter by chapter')}>
          <button type="button" data-debug-sector="all" aria-pressed={sector === 'all'} onClick={()=>setSector('all')}>
            {t('全部','All')}
          </button>
          {[...regions].map(([key,region]) => <button type="button" key={key} data-debug-sector={key}
            aria-pressed={sector === key} title={region} onClick={()=>setSector(key)}>
            <b>{key.toUpperCase()}</b><span>{region}</span>
          </button>)}
        </nav>
        <p className="debug-count" role="status" aria-live="polite">
          {t(`显示 ${visible.length} / ${items.length} 关`,`Showing ${visible.length} / ${items.length} puzzles`)}
        </p>
      </div>
      <div className="debug-groups" id={resultsId} data-debug-filtered={groups.length === 1}>
        {groups.map(group => <section className="debug-group" key={group.sector} data-debug-group={group.sector}
          aria-labelledby={searchId+'-'+group.sector}>
          <h2 id={searchId+'-'+group.sector}><b>{group.sector.toUpperCase()}</b> {group.region}</h2>
          <div className="debug-task-grid">
            {group.items.map(item => <button type="button" className="debug-task" key={item.id} data-debug-jump={item.id}
              data-debug-done={item.done} onClick={()=>onOpen(item.id)}>
              <code>{item.id}</code>
              <span className="debug-task-title">{item.title}</span>
              <span className="debug-task-flags">
                <small data-main={item.required}>{item.required ? t('主线','Story') : t('支线','Optional')}</small>
                {item.done && <small className="debug-verified">{t('已通过','Verified')}</small>}
              </span>
              <span className="debug-arrow" aria-hidden="true">↗</span>
            </button>)}
          </div>
        </section>)}
        {!groups.length && <div className="debug-empty">
          <p>{t('没有匹配的关卡。试试 P01、01 或 1，或换一个标题关键词。',
            'No puzzles match. Try P01, 01 or 1, or search for a different title.')}</p>
          <button type="button" onClick={()=>{setSector('all');clearSearch()}}>{t('恢复全部关卡','Show all puzzles')}</button>
        </div>}
      </div>
    </div>
  </main>
}
