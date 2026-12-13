import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { mountScene } from './scene'
import './styles.css'

type Language = 'zh' | 'en'
type Bilingual = readonly [zh: string, en: string]
const copy = {
  region: ['数字废墟', 'Digital Ruins'],
  loading: ['正在接入场景', 'Connecting'],
  online: ['场景在线', 'Scene online'],
  offline: ['场景已断开', 'Scene offline'],
  failed: ['场景加载失败', 'Scene failed to load'],
  scene: ['悬浮在平台上的信号核心', 'Signal core hovering above a platform'],
  pulses: ['脉冲计数', 'Pulse count'],
  send: ['发送脉冲', 'Send pulse'],
  disconnect: ['断开连接', 'Disconnect'],
  connect: ['重新连接', 'Reconnect'],
  language: ['切换为英文', 'Switch to Chinese'],
} satisfies Record<string, Bilingual>

type Connection = 'loading' | 'offline' | 'failed' | { sendPulse: () => void }

function App() {
  const [language, setLanguage] = useState<Language>('zh')
  const [connection, setConnection] = useState<Connection>('loading')
  const [pulses, setPulses] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof mountScene> | null>(null)
  const status = typeof connection === 'string' ? connection : 'online'
  const t = (key: keyof typeof copy) => copy[key][language === 'zh' ? 0 : 1]

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  }, [language])

  useEffect(() => {
    const parent = host.current
    if (!parent) return

    // StrictMode may clean up the first effect while Phaser is still loading.
    let disposed = false
    import('./scene').then(({ mountScene }) => {
      if (disposed) return
      scene.current = mountScene(parent, {
        ready: sendPulse => { if (!disposed) setConnection({ sendPulse }) },
        pulse: () => { if (!disposed) setPulses(count => count + 1) },
      })
    }).catch(error => {
      if (disposed) return
      console.error(error)
      setConnection('failed')
    })
    return () => {
      disposed = true
      scene.current?.destroy()
      scene.current = null
    }
  }, [])

  function toggleScene() {
    if (status === 'failed') {
      window.location.reload()
    } else if (status === 'offline') {
      setConnection('loading')
      scene.current?.reconnect()
    } else if (status === 'online') {
      scene.current?.disconnect()
      setPulses(0)
      setConnection('offline')
    }
  }

  return (
    <>
      <header>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="currentColor" d="M2 3h12v5H7v7H2zm16 0h12v12h-5V8h-7zM2 18h5v6h7v5H2zm23 0h5v11H18v-5h7zM12 12h8v8h-8z" />
          </svg>
          <span>PROJECT <b>:</b> DECODE</span>
        </div>
        <span className="status" role="status" data-state={status}>{t(status)}</span>
        <button className="language" aria-label={t('language')}
          onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" />
          </svg>
          {language === 'zh' ? 'EN' : '简中'}
        </button>
      </header>
      <main>
        <div className="viewport">
          <div className="region">
            <span>R01</span>
            <h1>{t('region')}</h1>
            <a className="chapter-link" href="./play.html">{language === 'zh' ? '进入剧情' : 'Play chapter'} <b aria-hidden="true">↗</b></a>
            <a className="metro-link" href="./metro.html">{language === 'zh' ? '第二章 · 机械都市' : 'R02 · Mechanical City'} <b aria-hidden="true">↗</b></a>
            <a className="lab-link" href="./lab.html">{language === 'zh' ? '第三章 · 科研禁区' : 'R03 · Restricted Lab'} <b aria-hidden="true">↗</b></a>
            <a className="zero-link" href="./zero.html">{language === 'zh' ? '终章 · 零号空间' : 'R04 · Zero Space'} <b aria-hidden="true">↗</b></a>
            <a className="challenge-link" href="./challenge.html">{language === 'zh' ? '随机挑战' : 'Random challenges'} <b aria-hidden="true">↗</b></a>
            <a className="bench-link" href="./workbench.html">{language === 'zh' ? '数据流工作台' : 'Dataflow bench'} <b aria-hidden="true">↗</b></a>
            <a className="evidence-link" href="./evidence.html">{language === 'zh' ? '证据室' : 'Evidence room'} <b aria-hidden="true">↗</b></a>
            <a className="guided-link" href="./guided.html">{language === 'zh' ? '新手版 · 从这里开始' : 'Guided story'} <b aria-hidden="true">↗</b></a>
          </div>
          <div className="scene" ref={host} role="img" aria-label={t('scene')} aria-hidden={status !== 'online'} />
          {status !== 'online' && <p className="placeholder">{t(status)}</p>}
        </div>
        <div className="controls">
          <div className="meter">
            <span id="pulse-label">{t('pulses')}</span>
            <output aria-labelledby="pulse-label">{String(pulses).padStart(3, '0')}</output>
          </div>
          <button disabled={status === 'loading'} onClick={toggleScene}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v10M6 5a9 9 0 1 0 12 0" /></svg>
            {t(status === 'online' ? 'disconnect' : 'connect')}
          </button>
          <button className="send" disabled={typeof connection === 'string'}
            onClick={typeof connection === 'object' ? connection.sendPulse : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12h5l3-9 5 18 3-9h6" /></svg>
            {t('send')}
          </button>
        </div>
      </main>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
if (new URLSearchParams(window.location.search).get('sdk-demo') === '1') {
  import('./sdk-demo').then(({ default: SdkDemo }) => {
    root.render(<StrictMode><SdkDemo /></StrictMode>)
  }).catch(error => {
    console.error(error)
    root.render(<p role="alert">验证台加载失败 / SDK verification could not load.</p>)
  })
} else {
  root.render(<StrictMode><App /></StrictMode>)
}
