import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { local, levels } from './copy.ts'
import type { Completion, Language, LevelId } from './copy.ts'
import { ClipboardGame } from './clipboard.tsx'
import { ProtocolGame } from './protocol.tsx'
import { LightsGame } from './lights.tsx'
import './styles.css'

const games = { P01: ClipboardGame, P02: ProtocolGame, P03: LightsGame }

function App() {
  const [language, setLanguage] = useState<Language>('zh')
  const [current, setCurrent] = useState<LevelId>('P01')
  const [completed, setCompleted] = useState<Partial<Record<LevelId, Completion>>>({})
  const total = Object.keys(completed).length

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  }, [language])

  function open(id: LevelId) {
    setCurrent(id)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function finish(id: LevelId, completion: Completion) {
    setCompleted((previous) => previous[id] === 'solved' || previous[id] === completion
      ? previous
      : { ...previous, [id]: completion })
  }

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand">
            <span className="brand-glyph" aria-hidden="true"><i /><i /><i /><i /></span>
            <div><strong>PROJECT : DECODE</strong><span>{local(language, ['解码协议', 'Intake console'])}</span></div>
          </div>
          <div className="mast-tools">
            <span className="offline-mark"><i />{local(language, ['离线试玩', 'Offline prototype'])}</span>
            <button className="secondary language-button" type="button"
              onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}
              aria-label={local(language, ['切换为英文', 'Switch to Chinese'])}>
              {local(language, ['EN', '简中'])}
            </button>
          </div>
        </div>
      </header>
      <div className="layout">
        <nav className="sidebar" aria-label={local(language, ['设备列表', 'Devices'])}>
          <div className="sidebar-heading">
            <span className="region-code">R01</span>
            <h2>{local(language, ['数字废墟', 'Digital Ruins'])}</h2>
            <p>{local(language, ['通信中断。重启入口的三台设备，恢复记录。', 'The signal is down. Restore three intake devices and recover their records.'])}</p>
          </div>
          <div className="nav-list">
            {levels.map((level) => (
              <button type="button" key={level.id} data-open-level={level.id} className="nav-item"
                data-active={current === level.id} aria-current={current === level.id ? 'page' : undefined}
                onClick={() => open(level.id)}>
                <span className="nav-id">{level.id}</span>
                <span className="nav-label">
                  <strong>{local(language, level.name)}</strong>
                  <small>{local(language, level.device)}</small>
                </span>
                <span className="nav-status" data-state={completed[level.id] ?? 'open'}
                  title={local(language, completed[level.id] === 'assisted' ? ['辅助通关', 'Assisted clear'] : completed[level.id] ? ['已完成', 'Cleared'] : ['未完成', 'Pending'])}
                  aria-hidden="true">{completed[level.id] ? '✓' : '›'}</span>
              </button>
            ))}
          </div>
          <div className="progress-box">
            <div className="progress-label"><span>{local(language, ['恢复进度', 'Restoration'])}</span><strong aria-live="polite">{total} / 3</strong></div>
            <div className="progress-steps" aria-hidden="true">{levels.map(({ id }) =>
              <i key={id} data-state={completed[id] ?? 'open'} />)}</div>
            <p>{local(language, total === 3
              ? ['三台设备已恢复。', 'All three devices are online.']
              : ['各关可独立进入，刷新后重新开始。', 'Open devices in any order. Refresh to start over.'])}</p>
          </div>
        </nav>
        <main className="main-panel">
          {levels.map((level) => {
            const Game = games[level.id]
            const nextLevel = levels[level.index + 1]
            return (
              <div key={level.id} hidden={level.id !== current}>
                <Game level={level} language={language} finish={(value) => finish(level.id, value)}
                  next={nextLevel ? () => open(nextLevel.id) : undefined} />
              </div>
            )
          })}
        </main>
      </div>
    </>
  )
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)
