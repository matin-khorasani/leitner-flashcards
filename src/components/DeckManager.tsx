import { useState } from 'react'
import type { AppState, Deck, ValidationResult } from '../domain/models'
import { getNextReviewAt } from '../domain/leitner'
import { addDeck, deleteDeck, renameDeck } from '../domain/operations'
import type { ApplyMutation } from '../domain/operations'

function DeckForm({ deck, apply, onDone }: { deck: Deck | null; apply: ApplyMutation; onDone: () => void }) {
  const [name, setName] = useState(deck?.name ?? '')
  const [error, setError] = useState('')
  return (
    <form className="editor" noValidate onSubmit={event => {
      event.preventDefault()
      const result = apply(state => deck ? renameDeck(state, deck.id, name) : addDeck(state, crypto.randomUUID(), name))
      if (!result.ok) { setError(result.error); return }
      setName('')
      setError('')
      onDone()
    }}>
      <label htmlFor="deck-name">{deck ? 'ویرایش نام مجموعه' : 'نام مجموعهٔ جدید'}</label>
      <div className="form-row">
        <input id="deck-name" value={name} onChange={event => setName(event.target.value)} required autoFocus={Boolean(deck)}
          aria-invalid={Boolean(error)} aria-describedby={error ? 'deck-error' : undefined} autoComplete="off" />
        <button className="primary" type="submit">{deck ? 'ذخیرهٔ نام' : 'ساخت مجموعه'}</button>
        {deck && <button type="button" onClick={onDone}>انصراف</button>}
      </div>
      {error && <p className="form-error" id="deck-error" role="alert">{error}</p>}
    </form>
  )
}

export function DeckManager({ state, apply, onOpen, onStudy, now }: {
  state: AppState; apply: ApplyMutation; onOpen: (id: string) => void; now: number
  onStudy: (id: string, mode?: 'normal' | 'timed') => ValidationResult<AppState>
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const editing = state.decks.find(deck => deck.id === editingId) ?? null
  return (
    <section aria-labelledby="decks-title">
      <div className="page-heading"><div><p className="eyebrow">هر روز، کمی ماندگارتر</p><h1 id="decks-title">مجموعه‌های من</h1></div>
        <span className="count-label">{state.decks.length.toLocaleString('fa-IR')} مجموعه</span></div>
      <DeckForm key={editing?.id ?? 'new'} deck={editing} apply={apply} onDone={() => setEditingId(null)} />
      {error && <p role="alert" className="form-error">{error}</p>}
      {state.decks.length === 0 ? <p className="empty-state">هنوز مجموعه‌ای نساخته‌اید. با یک موضوع مثل «واژگان انگلیسی» شروع کنید.</p> : (
        <div className="deck-grid">
          {state.decks.map(deck => {
            const cards = state.cards.filter(card => card.deckId === deck.id)
            const due = cards.filter(card => card.nextReviewAt <= now).length
            const nextReview = getNextReviewAt(cards, deck.id, now)
            return (
              <article className="deck-tile" key={deck.id}>
                <h2 dir="auto">{deck.name}</h2>
                <p className="card-counts">{cards.length.toLocaleString('fa-IR')} کارت <span>·</span> {due.toLocaleString('fa-IR')} آمادهٔ مرور</p>
                {due === 0 && nextReview !== null && <p className="settings-hint">مرور بعدی: {new Date(nextReview).toLocaleString('fa-IR')}</p>}
                <div className="tile-actions">
                  <button type="button" disabled={due === 0 || state.activeSession !== null} onClick={() => {
                    const result = onStudy(deck.id, 'timed')
                    setError(result.ok ? '' : result.error)
                  }}>مطالعهٔ زمان‌دار</button>
                  <button type="button" className="primary" disabled={due === 0 || state.activeSession !== null} onClick={() => {
                    const result = onStudy(deck.id)
                    setError(result.ok ? '' : result.error)
                  }}>شروع مطالعه</button>
                  <button className="primary" type="button" onClick={() => onOpen(deck.id)}>دیدن کارت‌ها</button>
                  <button type="button" aria-label={`ویرایش ${deck.name}`} onClick={() => { setEditingId(deck.id); setError('') }}>ویرایش</button>
                  <button type="button" className="danger" aria-label={`حذف ${deck.name}`} onClick={() => {
                    if (!window.confirm(`مجموعهٔ «${deck.name}» و تمام کارت‌ها و جلسهٔ نیمه‌تمام آن حذف شوند؟`)) return
                    const result = apply(current => deleteDeck(current, deck.id))
                    setError(result.ok ? '' : result.error)
                  }}>حذف</button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
