import { useState } from 'react'
import type { FormEvent } from 'react'
import type { PuzzleSnapshot, ReadonlyJson } from '@decode/puzzle-sdk'
import { createSdkDemoRegistry, sdkDemo } from '@decode/puzzle-sdk/examples'
import './sdk-demo.css'

type Language = 'zh' | 'en'
const words: Record<string, readonly [string, string]> = {
  title: ['谜题 SDK 验证台', 'Puzzle SDK verification'],
  subtitle: ['两个验证样例，不是正式关卡。', 'Two verification examples, not story levels.'],
  return: ['返回正式入口', 'Back to the main scene'],
  'text.goal': ['把下面的十六进制读数写成十进制。', 'Enter the decimal value of the hexadecimal byte.'],
  'text.input': ['十进制值', 'Decimal value'],
  'dial.goal': ['将拨盘移到目标位置，再提交。', 'Move the dial to the target, then submit.'],
  'dial.target': ['目标位置', 'Target position'],
  'dial.position': ['当前位置', 'Current position'],
  'action.previous': ['往回一格', 'Step back'],
  'action.next': ['前进一格', 'Step forward'],
  submit: ['提交', 'Submit'],
  reset: ['重开样例', 'Restart examples'],
  attempts: ['提交次数', 'Attempts'],
  'sdkDemo.solved': ['验证通过。', 'Accepted.'],
  'sdkDemo.decimalOnly': ['请输入 1–3 位十进制数字。', 'Enter 1–3 decimal digits.'],
  'sdkDemo.wrongValue': ['这个数值不对，再核对一次。', 'That value does not match. Check it again.'],
  'sdkDemo.tryDial': ['拨盘还没到目标。', 'The dial has not reached the target.'],
  'sdkDemo.stateMismatch': ['提交的数据与当前拨盘不符。', 'The submission does not match the current dial.'],
  'sdk.dialRange': ['拨盘只能在 0–4 之间移动。', 'The dial is bounded from 0 to 4.'],
  'sdk.invalidAnswer': ['提交格式不正确。', 'The submission format is invalid.'],
  'sdk.alreadySolved': ['这个样例已经通过。', 'This example has already passed.'],
}

function field(state: ReadonlyJson, key: string) {
  if (typeof state !== 'object' || state === null || Array.isArray(state)) return undefined
  return (state as { readonly [key: string]: ReadonlyJson })[key]
}

const newSessions = () => {
  const registry = createSdkDemoRegistry()
  const { text, dial } = sdkDemo
  return {
    textMeta: registry.get(text.id),
    dialMeta: registry.get(dial.id),
    text: registry.createInstance(text.id, { ...text, instanceId: 'sdk-text-run' }),
    dial: registry.createInstance(dial.id, { ...dial, instanceId: 'sdk-dial-run' }),
  }
}

export default function SdkDemo() {
  const [language, setLanguage] = useState<Language>('zh')
  const [sessions, setSessions] = useState(newSessions)
  const [value, setValue] = useState('')
  const [textFeedback, setTextFeedback] = useState('')
  const [dialFeedback, setDialFeedback] = useState('')
  const [text, setText] = useState<PuzzleSnapshot>(() => sessions.text.getSnapshot())
  const [dial, setDial] = useState<PuzzleSnapshot>(() => sessions.dial.getSnapshot())
  const t = (key: string) => words[key]?.[language === 'zh' ? 0 : 1] ?? key

  function reset() {
    const next = newSessions()
    setSessions(next)
    setValue('')
    setTextFeedback('')
    setDialFeedback('')
    setText(next.text.getSnapshot())
    setDial(next.dial.getSnapshot())
  }
  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = sessions.text.submitAnswer({ kind: 'text', value })
    setText(result.snapshot)
    setTextFeedback(result.validation.feedbackKey)
  }
  function move(direction: -1 | 1) {
    const result = sessions.dial.dispatchAction({ direction })
    setDial(result.snapshot)
    setDialFeedback(result.ok ? '' : result.feedback.feedbackKey)
  }
  function submitDial() {
    const result = sessions.dial.submitAnswer({ kind: 'state', value: dial.state })
    setDial(result.snapshot)
    setDialFeedback(result.validation.feedbackKey)
  }

  return <>
    <header className="sdk-header">
      <div className="brand">PROJECT <b>:</b> DECODE / SDK</div>
      <a href="./">{t('return')}</a>
      <button className="language" aria-label={language === 'zh' ? '切换为英文' : 'Switch to Chinese'}
        onClick={() => {
          const next = language === 'zh' ? 'en' : 'zh'
          document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en'
          setLanguage(next)
        }}>{language === 'zh' ? 'EN' : '简中'}</button>
    </header>
    <main className="sdk-main">
      <h1>{t('title')}</h1>
      <p>{t('subtitle')}</p>
      <div className="sdk-grid">
        <section aria-labelledby="sdk-text-title" data-state={text.status}>
          <h2 id="sdk-text-title">{sessions.textMeta.title[language]}</h2>
          <p>{t('text.goal')}</p>
          <code className="sdk-readout">{String(field(text.state, 'hex'))}</code>
          <form onSubmit={submitText}>
            <label htmlFor="sdk-number">{t('text.input')}</label>
            <input id="sdk-number" inputMode="numeric" value={value} maxLength={12}
              disabled={text.status === 'SOLVED'} onChange={event => setValue(event.target.value)} />
            <button type="submit" disabled={text.status === 'SOLVED'}>{t('submit')}</button>
          </form>
          <p className="sdk-feedback" role="status">{textFeedback && t(textFeedback)}</p>
          <p className="sdk-attempts">{t('attempts')}: {text.attempts}</p>
        </section>
        <section aria-labelledby="sdk-dial-title" data-state={dial.status}>
          <h2 id="sdk-dial-title">{sessions.dialMeta.title[language]}</h2>
          <p>{t('dial.goal')}</p>
          <p>{t('dial.target')}: {String(field(dial.state, 'target'))}</p>
          <div className="sdk-position">
            <span id="sdk-dial-label">{t('dial.position')}</span>
            <output aria-labelledby="sdk-dial-label">{String(field(dial.state, 'position'))}</output>
          </div>
          <div className="sdk-buttons">
            <button disabled={dial.status === 'SOLVED'} onClick={() => move(-1)}>{t('action.previous')}</button>
            <button disabled={dial.status === 'SOLVED'} onClick={() => move(1)}>{t('action.next')}</button>
            <button disabled={dial.status === 'SOLVED'} onClick={submitDial}>{t('submit')}</button>
          </div>
          <p className="sdk-feedback" role="status">{dialFeedback && t(dialFeedback)}</p>
          <p className="sdk-attempts">{t('attempts')}: {dial.attempts}</p>
        </section>
      </div>
      <button className="sdk-reset" onClick={reset}>{t('reset')}</button>
    </main>
  </>
}
