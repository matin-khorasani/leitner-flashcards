import { useState } from 'react'
import type { AppState, StudySession, ValidationResult } from '../domain/models'
import { getDueCards, getNextReviewAt } from '../domain/leitner'

export function StudyHome({ state, now, onStudy, onManage }: {
  state: AppState; now: number; onManage: () => void
  onStudy: (id: string, mode: StudySession['mode']) => ValidationResult<AppState>
}) {
  const [error, setError] = useState('')
  return (
    <section aria-labelledby="study-home-title">
      <h1 id="study-home-title">مطالعه</h1>
      <p className="description">یک مجموعه انتخاب کنید. فقط کارت‌هایی که زمان مرورشان رسیده وارد جلسه می‌شوند.</p>
      {state.activeSession && <p className="settings-hint">برای شروع جلسهٔ تازه، ابتدا جلسهٔ نیمه‌تمام را ادامه دهید یا پایان دهید.</p>}
      {state.decks.length === 0 ? <div className="empty-state">
        <p>برای شروع مطالعه، یک مجموعه و چند کارت بسازید.</p>
        <button type="button" className="primary" onClick={onManage}>رفتن به مجموعه‌ها</button>
      </div> : <div className="deck-grid">{state.decks.map(deck => {
        const due = getDueCards(state.cards, deck.id, now).length
        const next = getNextReviewAt(state.cards, deck.id, now)
        return <article className="deck-tile" key={deck.id}>
          <h2 dir="auto">{deck.name}</h2>
          <p>{due.toLocaleString('fa-IR')} کارت آمادهٔ مرور</p>
          {due === 0 && <p className="settings-hint">{next === null ? 'این مجموعه هنوز کارتی ندارد.' : `نزدیک‌ترین مرور: ${new Date(next).toLocaleString('fa-IR')}`}</p>}
          <div className="tile-actions">
            <button type="button" className="primary" disabled={due === 0 || state.activeSession !== null} onClick={() => {
              const result = onStudy(deck.id, 'normal'); setError(result.ok ? '' : result.error)
            }}>شروع مطالعه</button>
            <button type="button" disabled={due === 0 || state.activeSession !== null} onClick={() => {
              const result = onStudy(deck.id, 'timed'); setError(result.ok ? '' : result.error)
            }}>مطالعهٔ زمان‌دار</button>
          </div>
        </article>
      })}</div>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </section>
  )
}
