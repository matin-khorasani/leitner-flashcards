import { useEffect, useState } from 'react'
import { useAppState } from './useAppState'
import { DeckManager } from '../components/DeckManager'
import { CardManager } from '../components/CardManager'

export default function App() {
  const { snapshot, saveError, update, mutate, reload, recover } = useAppState()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const selected = snapshot.state.decks.find(deck => deck.id === selectedId)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <main className="app-shell">
      <header className="app-header">
        <span className="brand-mark" aria-hidden="true">ل</span>
        <span>جعبهٔ لایتنر</span>
      </header>

      {(snapshot.status === 'blocked' || saveError) && (
        <section className="storage-notice" aria-label="وضعیت ذخیره‌سازی">
          <p role="alert">{saveError ?? (snapshot.status === 'blocked' ? snapshot.error : '')}</p>
          <div className="notice-actions">
            <button type="button" onClick={reload}>بارگذاری دوبارهٔ اطلاعات</button>
            {snapshot.status === 'blocked' && snapshot.recoverable && (
              <button type="button" onClick={() => {
                if (window.confirm('یک نسخه از اطلاعات قبلی نگه داشته شود و برنامه با اطلاعات خالی شروع کند؟')) recover()
              }}>نگهداری نسخهٔ قبلی و شروع دوباره</button>
            )}
          </div>
        </section>
      )}

      <div className="workspace">
        {snapshot.status === 'ready' && (selected
          ? <CardManager key={selected.id} deck={selected}
              cards={snapshot.state.cards.filter(card => card.deckId === selected.id)}
              apply={mutate} onBack={() => setSelectedId(null)} now={now} />
          : <DeckManager state={snapshot.state} apply={mutate} onOpen={setSelectedId} now={now} />)}
        <section className="settings-panel" aria-labelledby="settings-title">
          <h2 id="settings-title">تنظیمات مرور</h2>
          <label className="setting-option">
            <input
              type="checkbox"
              checked={snapshot.state.settings.reviewUnit === 'minutes'}
              disabled={snapshot.status !== 'ready'}
              onChange={event => {
                const reviewUnit = event.target.checked ? 'minutes' : 'days'
                update(state => ({ ...state, settings: { ...state.settings, reviewUnit } }))
              }}
            />
            حالت آزمایشی: فاصلهٔ مرور بر حسب دقیقه
          </label>
          <p className="settings-hint">در حالت عادی فاصله‌ها بر حسب روز هستند. تغییر این گزینه، زمان مرور ثبت‌شدهٔ کارت‌های قبلی را تغییر نمی‌دهد.</p>
        </section>
      </div>
    </main>
  )
}
