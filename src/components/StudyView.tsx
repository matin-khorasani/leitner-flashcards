import { useEffect, useRef, useState } from 'react'
import type { AppState, StudyResult, StudySession } from '../domain/models'
import type { ApplyMutation } from '../domain/operations'
import { finishSession, revealAnswer, submitAnswer } from '../domain/study'
import { CARD_DURATION_MS, watchDeadline } from '../app/countdown'
import type { HistoryDirection } from '../domain/studyHistory'
import type { ValidationResult } from '../domain/models'

const number = (value: number) => value.toLocaleString('fa-IR', { maximumFractionDigits: 1 })

export function StudyView({ state, session, apply, applyAnswer, onPause, canUndo, canRedo, moveHistory }: {
  state: AppState; session: StudySession; apply: ApplyMutation; onPause: () => void
  applyAnswer: ApplyMutation; canUndo: boolean; canRedo: boolean
  moveHistory: (direction: HistoryDirection) => ValidationResult<AppState>
}) {
  const [error, setError] = useState('')
  const [deadline] = useState(() => Date.now() + CARD_DURATION_MS)
  const [seconds, setSeconds] = useState(15)
  const expire = useRef<() => void>(() => {})
  const heading = useRef<HTMLHeadingElement>(null)
  const cardId = session.cardIds[session.answers.length]
  const card = state.cards.find(item => item.id === cardId)
  const correct = session.answers.filter(answer => answer.correct).length
  useEffect(() => { heading.current?.focus() }, [cardId])
  useEffect(() => { expire.current = () => answer(false, true) })
  useEffect(() => {
    if (session.mode !== 'timed') return
    return watchDeadline(deadline, setSeconds, () => expire.current())
  }, [deadline, session.mode])

  function answer(correctAnswer: boolean, timeout = false) {
    if (!card) return
    const now = Date.now()
    const timedOut = session.mode === 'timed' && (timeout || now >= deadline)
    const result = applyAnswer(current => submitAnswer(current, session.id, card.id, timedOut ? false : correctAnswer, now, timedOut))
    setError(result.ok ? '' : result.error)
  }

  return (
    <section className="study-area" aria-labelledby="study-title">
      <div className="page-heading">
        <div><p className="eyebrow">جلسهٔ مطالعه</p><h1 id="study-title" dir="auto">{state.decks.find(deck => deck.id === session.deckId)?.name}</h1></div>
        {session.mode === 'normal' && <button type="button" onClick={onPause}>توقف موقت و بازگشت</button>}
      </div>
      <div className="study-progress" aria-live="polite">
        <span>کارت {number(session.answers.length + 1)} از {number(session.cardIds.length)}</span>
        <span>{number(correct)} درست · {number(session.answers.length - correct)} غلط</span>
      </div>
      <progress aria-label="پیشرفت جلسه" max={session.cardIds.length} value={session.answers.length} />
      {session.mode === 'timed' && <p role="timer" className={`countdown ${seconds <= 5 ? 'countdown-warning' : ''}`}>زمان باقی‌مانده: {number(seconds)} ثانیه</p>}
      {card && <article className="review-card">
        <span className="eyebrow">سؤال · جعبهٔ {number(card.box)}</span>
        <h2 tabIndex={-1} ref={heading} dir="auto">{card.question}</h2>
        {session.phase === 'question' ? (
          <button type="button" className="primary" onClick={() => {
            if (session.mode === 'timed' && Date.now() >= deadline) { answer(false, true); return }
            const result = apply(current => revealAnswer(current, session.id, card.id))
            setError(result.ok ? '' : result.error)
          }}>نمایش پاسخ</button>
        ) : (
          <>
            <div className="review-answer"><p className="eyebrow">پاسخ</p><p dir="auto">{card.answer}</p></div>
            <div className="answer-actions">
              <button type="button" className="primary" onClick={() => answer(true)}>بلد بودم</button>
              <button type="button" onClick={() => answer(false)}>بلد نبودم</button>
            </div>
          </>
        )}
      </article>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {session.mode === 'normal' && <div className="tile-actions history-actions" aria-label="تاریخچهٔ پاسخ‌ها">
        <button type="button" disabled={!canUndo} onClick={() => {
          const result = moveHistory('undo'); setError(result.ok ? '' : result.error)
        }}>بازگردانی پاسخ</button>
        <button type="button" disabled={!canRedo} onClick={() => {
          const result = moveHistory('redo'); setError(result.ok ? '' : result.error)
        }}>اعمال دوبارهٔ پاسخ</button>
      </div>}
      {error && session.mode === 'timed' && seconds === 0 && <button type="button" onClick={() => answer(false, true)}>تلاش دوباره برای ثبت پایان زمان</button>}
      <button type="button" className="end-session" onClick={() => {
        if (session.mode === 'timed' && Date.now() >= deadline) { answer(false, true); return }
        if (!window.confirm('جلسه پایان یابد؟ کارت‌های پاسخ‌داده‌نشده تغییر نمی‌کنند.')) return
        if (session.mode === 'timed' && Date.now() >= deadline) { answer(false, true); return }
        const result = apply(current => finishSession(current, session.id, Date.now()))
        setError(result.ok ? '' : result.error)
      }}>پایان زودهنگام جلسه</button>
    </section>
  )
}

export function StudySummary({ result, onClose }: { result: StudyResult; onClose: () => void }) {
  const answered = result.correct + result.incorrect
  const seconds = Math.floor((result.endedAt - result.startedAt) / 1000)
  return (
    <section className="study-area" aria-labelledby="result-title">
      <p className="eyebrow" dir="auto">{result.deckName}</p>
      <h1 id="result-title">نتیجهٔ جلسه</h1>
      <p>{result.reason === 'completed' ? 'همهٔ کارت‌های این جلسه مرور شدند.' : 'جلسه زودتر پایان یافت؛ کارت‌های باقی‌مانده تغییر نکردند.'}</p>
      <dl className="result-grid">
        <div><dt>پاسخ درست</dt><dd>{number(result.correct)}</dd></div>
        <div><dt>پاسخ غلط</dt><dd>{number(result.incorrect)}</dd></div>
        <div><dt>درصد موفقیت</dt><dd>{number(answered ? result.correct / answered * 100 : 0)}٪</dd></div>
        <div><dt>مدت جلسه</dt><dd>{number(Math.floor(seconds / 60))} دقیقه و {number(seconds % 60)} ثانیه</dd></div>
        <div><dt>تغییر جعبه</dt><dd>{number(result.changed)} کارت</dd></div>
        <div><dt>مرورنشده</dt><dd>{number(result.total - answered)} کارت</dd></div>
        {result.mode === 'timed' && <div><dt>پایان زمان</dt><dd>{number(result.timedOut)} کارت</dd></div>}
      </dl>
      <button className="primary" type="button" onClick={onClose}>بازگشت به مجموعه‌ها</button>
    </section>
  )
}
