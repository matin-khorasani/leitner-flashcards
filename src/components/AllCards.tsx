import { useState } from 'react'
import type { Deck, Flashcard } from '../domain/models'
import { searchCards } from '../domain/search'
import type { ReviewFilter } from '../domain/search'

export function AllCards({ cards, decks, now, onOpenDeck }: {
  cards: Flashcard[]; decks: Deck[]; now: number; onOpenDeck: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const visible = searchCards(cards, query, filter, now)
  const names = new Map(decks.map(deck => [deck.id, deck.name]))
  return (
    <section aria-labelledby="all-cards-title">
      <div className="page-heading"><h1 id="all-cards-title">همهٔ کارت‌ها</h1></div>
      <div className="editor search-controls">
        <label htmlFor="card-search">جست‌وجو در سؤال و پاسخ
          <input id="card-search" type="search" dir="auto" value={query} onChange={event => setQuery(event.target.value)} placeholder="متن مورد نظر را بنویسید" />
        </label>
        <label htmlFor="review-filter">وضعیت مرور
          <select id="review-filter" value={filter} onChange={event => {
            const value = event.target.value
            if (value === 'all' || value === 'due' || value === 'upcoming') setFilter(value)
          }}>
            <option value="all">همه</option>
            <option value="due">سررسیدشده</option>
            <option value="upcoming">سررسیدنشده</option>
          </select>
        </label>
        <button type="button" disabled={!query && filter === 'all'} onClick={() => { setQuery(''); setFilter('all') }}>پاک کردن جست‌وجو و فیلتر</button>
      </div>
      <p className="search-count" role="status">{visible.length.toLocaleString('fa-IR')} نتیجه از {cards.length.toLocaleString('fa-IR')} کارت</p>
      {cards.length === 0 ? <p className="empty-state">هنوز کارتی ندارید. از صفحهٔ مجموعه‌ها یک مجموعه و کارت بسازید.</p>
        : visible.length === 0 ? <p className="empty-state">کارتی با این جست‌وجو و وضعیت مرور پیدا نشد.</p>
        : <div className="card-list">{visible.map(card => (
          <article className="flashcard" key={card.id}>
            <div className="card-meta"><span dir="auto">{names.get(card.deckId)}</span><span>جعبهٔ {card.box.toLocaleString('fa-IR')}</span>
              <span>{card.nextReviewAt <= now ? 'سررسیدشده' : 'سررسیدنشده'}</span></div>
            <h2 dir="auto">{card.question}</h2>
            <p className="card-answer" dir="auto">{card.answer}</p>
            <p className="settings-hint">زمان مرور: {new Date(card.nextReviewAt).toLocaleString('fa-IR')}</p>
            <button type="button" onClick={() => onOpenDeck(card.deckId)}>رفتن به مجموعه</button>
          </article>
        ))}</div>}
    </section>
  )
}
