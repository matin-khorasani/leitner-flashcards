import { useEffect, useRef, useState } from 'react'
import { useAppState } from './useAppState'
import { DeckManager } from '../components/DeckManager'
import { CardManager } from '../components/CardManager'
import { AllCards } from '../components/AllCards'
import { DataTransfer } from '../components/DataTransfer'
import { SettingsPage } from '../components/SettingsPage'
import { StudyHome } from '../components/StudyHome'
import { StudySummary, StudyView } from '../components/StudyView'
import type { StudySession } from '../domain/models'
import { startSession } from '../domain/study'
import { QuizPage } from '../components/QuizPage'

export default function App() {
  const { snapshot, saveError, update, mutate, reload, recover, applyAnswer, canUndo, canRedo, moveHistory } = useAppState()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [page, setPage] = useState<'decks' | 'all' | 'study' | 'quiz' | 'settings' | 'transfer'>('decks')
  const content = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(Date.now)
  const [studyVisible, setStudyVisible] = useState(true)
  const selected = snapshot.state.decks.find(deck => deck.id === selectedId)
  const { activeSession, lastSessionResult } = snapshot.state

  function beginStudy(deckId: string, mode: StudySession['mode'] = 'normal') {
    const result = mutate(state => startSession(state, deckId, crypto.randomUUID(), Date.now(), mode))
    if (result.ok) { setStudyVisible(true); setPage('study') }
    return result
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    content.current?.focus()
  }, [page, selectedId, studyVisible, activeSession?.id, lastSessionResult?.sessionId])

  return (
    <main className="app-shell">
      <a className="skip-link" href="#page-content">رفتن به محتوای صفحه</a>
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
        {snapshot.status === 'ready' && !(studyVisible && (activeSession || lastSessionResult)) && (
          <nav className="page-nav" aria-label="صفحه‌های برنامه">
            <button type="button" aria-current={page === 'decks' ? 'page' : undefined} onClick={() => { setPage('decks'); setSelectedId(null) }}>مجموعه‌ها</button>
            <button type="button" aria-current={page === 'all' ? 'page' : undefined} onClick={() => { setPage('all'); setSelectedId(null) }}>همهٔ کارت‌ها</button>
            <button type="button" aria-current={page === 'study' ? 'page' : undefined} onClick={() => { setPage('study'); setSelectedId(null) }}>مطالعه</button>
            <button type="button" aria-current={page === 'quiz' ? 'page' : undefined} onClick={() => { setPage('quiz'); setSelectedId(null) }}>آزمون نوشتاری</button>
            <button type="button" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => { setPage('settings'); setSelectedId(null) }}>تنظیمات</button>
            <button type="button" aria-current={page === 'transfer' ? 'page' : undefined} onClick={() => { setPage('transfer'); setSelectedId(null) }}>ورود و خروج اطلاعات</button>
          </nav>
        )}
        {snapshot.status === 'ready' && activeSession && !studyVisible && (
          <div className="resume-session"><span>یک جلسهٔ نیمه‌تمام دارید.</span>
            <button type="button" className="primary" onClick={() => setStudyVisible(true)}>ادامهٔ مطالعه</button></div>
        )}
        <div id="page-content" ref={content} tabIndex={-1}>
        {snapshot.status === 'blocked' && <section aria-labelledby="blocked-title">
          <h1 id="blocked-title">خواندن اطلاعات ممکن نشد</h1>
          <p>برای ادامه از گزینه‌های بازیابی بالای صفحه استفاده کنید. اطلاعات قبلی تا رفع مشکل تغییر نمی‌کنند.</p>
        </section>}
        {snapshot.status === 'ready' && (activeSession && studyVisible
          ? <StudyView key={activeSession.id + activeSession.cardIds[activeSession.answers.length]} state={snapshot.state} session={activeSession} apply={mutate} applyAnswer={applyAnswer} canUndo={canUndo} canRedo={canRedo} moveHistory={moveHistory} onPause={() => setStudyVisible(false)} />
          : lastSessionResult && studyVisible
          ? <StudySummary result={lastSessionResult} onClose={() => {
              if (update(state => ({ ...state, lastSessionResult: null }))) { setSelectedId(null); setStudyVisible(false); setPage('decks') }
            }} />
          : page === 'quiz'
          ? <QuizPage state={snapshot.state} />
          : page === 'settings'
          ? <SettingsPage state={snapshot.state} update={update} />
          : page === 'study'
          ? <StudyHome state={snapshot.state} now={now} onStudy={beginStudy} onManage={() => { setPage('decks'); setSelectedId(null) }} />
          : page === 'transfer'
          ? <DataTransfer state={snapshot.state} apply={mutate} />
          : page === 'all'
          ? <AllCards cards={snapshot.state.cards} decks={snapshot.state.decks} now={now} onOpenDeck={id => { setPage('decks'); setSelectedId(id) }} />
          : selected
          ? <CardManager key={selected.id} deck={selected}
              cards={snapshot.state.cards.filter(card => card.deckId === selected.id)}
              apply={mutate} onBack={() => setSelectedId(null)} onStudy={beginStudy} hasSession={activeSession !== null} now={now} />
          : <DeckManager state={snapshot.state} apply={mutate} onOpen={setSelectedId} onStudy={beginStudy} now={now} />)}
        </div>
      </div>
    </main>
  )
}
