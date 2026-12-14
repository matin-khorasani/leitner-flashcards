import { useState } from 'react'
import type { AppState, Deck, Flashcard, ValidationResult } from '../domain/models'
import { getNextReviewAt } from '../domain/leitner'
import { addCard, deleteCard, editCard } from '../domain/operations'
import type { ApplyMutation } from '../domain/operations'
import { deleteCloze } from '../domain/cloze'
import { ClozeForm } from './ClozeForm'

function CardForm({ card, deckId, apply, onDone }: {
  card: Flashcard | null; deckId: string; apply: ApplyMutation; onDone: () => void
}) {
  const [question, setQuestion] = useState(card?.question ?? '')
  const [answer, setAnswer] = useState(card?.answer ?? '')
  const [error, setError] = useState('')
  return (
    <form className="editor card-editor" noValidate onSubmit={event => {
      event.preventDefault()
      const result = apply(state => card
        ? editCard(state, card.id, question, answer)
        : addCard(state, { id: crypto.randomUUID(), deckId, question, answer }, Date.now()))
      if (!result.ok) { setError(result.error); return }
      setQuestion(''); setAnswer(''); setError(''); onDone()
    }}>
      <h2>{card ? 'ویرایش کارت' : 'کارت جدید'}</h2>
      <div className="card-fields">
        <label htmlFor="card-question">سؤال<textarea id="card-question" dir="auto" value={question} onChange={event => setQuestion(event.target.value)} required rows={3} autoFocus={Boolean(card)} aria-describedby={error ? 'card-error' : undefined} /></label>
        <label htmlFor="card-answer">پاسخ<textarea id="card-answer" dir="auto" value={answer} onChange={event => setAnswer(event.target.value)} required rows={3} aria-describedby={error ? 'card-error' : undefined} /></label>
      </div>
      {error && <p id="card-error" role="alert" className="form-error">{error}</p>}
      <div className="tile-actions">
        <button className="primary" type="submit">{card ? 'ذخیرهٔ کارت' : 'افزودن کارت'}</button>
        {card && <button type="button" onClick={onDone}>انصراف</button>}
      </div>
    </form>
  )
}

export function CardManager({ deck, cards, apply, onBack, onStudy, hasSession, now }: {
  deck: Deck; cards: Flashcard[]; apply: ApplyMutation; onBack: () => void; now: number
  onStudy: (id: string, mode?: 'normal' | 'timed') => ValidationResult<AppState>; hasSession: boolean
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [kind, setKind] = useState<'basic' | 'cloze'>('basic')
  const [error, setError] = useState('')
  const editing = cards.find(card => card.id === editingId) ?? null
  const due = cards.filter(card => card.nextReviewAt <= now).length
  const nextReview = getNextReviewAt(cards, deck.id, now)
  return (
    <section aria-labelledby="cards-title">
      <button className="back-button" type="button" onClick={onBack}>بازگشت به مجموعه‌ها</button>
      <div className="page-heading"><h1 id="cards-title" dir="auto">{deck.name}</h1><span className="count-label">{cards.length.toLocaleString('fa-IR')} کارت</span></div>
      <div className="study-entry">
        <button type="button" disabled={due === 0 || hasSession} onClick={() => {
          const result = onStudy(deck.id, 'timed')
          setError(result.ok ? '' : result.error)
        }}>مطالعهٔ زمان‌دار</button>
        <button className="primary" type="button" disabled={due === 0 || hasSession} onClick={() => {
          const result = onStudy(deck.id)
          setError(result.ok ? '' : result.error)
        }}>شروع مطالعه</button>
        <span>{due.toLocaleString('fa-IR')} کارت آمادهٔ مرور</span>
        {due === 0 && nextReview !== null && <span>مرور بعدی: {new Date(nextReview).toLocaleString('fa-IR')}</span>}
      </div>
      <div className="tile-actions" role="group" aria-label="نوع کارت جدید">
        <button type="button" aria-pressed={kind === 'basic'} onClick={() => { setEditingId(null); setKind('basic') }}>سؤال و پاسخ</button>
        <button type="button" aria-pressed={kind === 'cloze'} onClick={() => { setEditingId(null); setKind('cloze') }}>جای خالی</button>
      </div>
      {kind === 'cloze'
        ? <ClozeForm key={editing?.cloze?.noteId ?? 'new-cloze'} card={editing} deckId={deck.id} apply={apply} onDone={() => setEditingId(null)} />
        : <CardForm key={editing?.id ?? 'new'} card={editing} deckId={deck.id} apply={apply} onDone={() => setEditingId(null)} />}
      {error && <p role="alert" className="form-error">{error}</p>}
      {cards.length === 0 ? <p className="empty-state">اولین کارت سؤال و پاسخ یا متن جای خالی این مجموعه را بنویسید. کارت جدید بلافاصله آمادهٔ مرور است.</p> : (
        <div className="card-list">
          {cards.map(card => (
            <article key={card.id} className="flashcard">
              <div className="card-meta"><span>جعبهٔ {card.box.toLocaleString('fa-IR')}</span><span>{card.nextReviewAt <= now ? 'آمادهٔ مرور' : `مرور بعدی: ${new Date(card.nextReviewAt).toLocaleString('fa-IR')}`}</span></div>
              <h2 dir="auto">{card.question}</h2>
              <p className="card-answer" dir="auto">{card.answer}</p>
              <div className="tile-actions">
                <button type="button" aria-label={`ویرایش کارت ${card.question}`} onClick={() => { setEditingId(card.id); setKind(card.cloze ? 'cloze' : 'basic') }}>{card.cloze ? 'ویرایش متن جای خالی' : 'ویرایش کارت'}</button>
                <button className="danger" type="button" aria-label={card.cloze ? `حذف متن و کارت‌های ${card.question}` : `حذف کارت ${card.question}`} onClick={() => {
                  if (!window.confirm(card.cloze ? 'این متن و تمام کارت‌های جای خالی آن حذف شوند؟ کارت‌ها از جلسهٔ نیمه‌تمام هم حذف می‌شوند.' : 'این کارت حذف شود؟ اگر در جلسهٔ نیمه‌تمام باشد، از صف و آمار آن جلسه هم حذف می‌شود.')) return
                  const result = apply(state => card.cloze ? deleteCloze(state, card.cloze.noteId) : deleteCard(state, card.id))
                  setError(result.ok ? '' : result.error)
                  if (result.ok) setEditingId(null)
                }}>{card.cloze ? 'حذف متن و کارت‌ها' : 'حذف کارت'}</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
