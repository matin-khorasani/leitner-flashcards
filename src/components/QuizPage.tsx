import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../domain/models'
import { advanceQuiz, answerQuiz, startQuiz } from '../domain/quiz'
import type { Quiz } from '../domain/quiz'

export function QuizPage({ state }: { state: AppState }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const card = quiz?.cards[quiz.phase === 'feedback' ? quiz.answers.length - 1 : quiz.answers.length]
  useEffect(() => { if (quiz) heading.current?.focus() }, [quiz?.phase, card?.id])
  const correct = quiz?.answers.filter(answer => answer.correct).length ?? 0
  return <section className="study-area" aria-labelledby="quiz-title">
    <h1 id="quiz-title" ref={heading} tabIndex={-1}>آزمون نوشتاری{quiz?.phase === 'result' ? '؛ نتیجه' : ''}</h1>
    <p>این تمرین جعبه و زمان مرور را تغییر نمی‌دهد. با خروج از این صفحه یا بارگذاری مجدد، آزمون پاک می‌شود.</p>
    {!quiz ? <>
      <p>تمام کارت‌های مجموعه در آزمون شرکت می‌کنند. فاصله‌های ابتدا و انتهای پاسخ نادیده گرفته می‌شوند؛ سایر حروف و فاصله‌ها باید مطابق پاسخ باشند.</p>
      {state.activeSession && <p className="empty-state">ابتدا جلسهٔ مطالعهٔ نیمه‌تمام را پایان دهید.</p>}
      {!state.decks.length && <p className="empty-state">برای آزمون، ابتدا یک مجموعه و چند کارت بسازید.</p>}
      <div className="deck-grid">{state.decks.map(deck => {
        const count = state.cards.filter(item => item.deckId === deck.id).length
        return <article className="deck-tile" key={deck.id}>
          <h2 dir="auto">{deck.name}</h2><p>{count.toLocaleString('fa-IR')} کارت</p>
          <button type="button" disabled={!count || Boolean(state.activeSession)} onClick={() => {
            const result = startQuiz(state, deck.id)
            if (!result.ok) { setError(result.error); return }
            setQuiz(result.value); setText(''); setError('')
          }}>شروع آزمون</button>
        </article>
      })}</div>
    </> : quiz.phase === 'result' ? <>
      <p dir="auto">{quiz.deckName}</p>
      <p role="status">{correct.toLocaleString('fa-IR')} درست · {(quiz.answers.length - correct).toLocaleString('fa-IR')} غلط</p>
      <h2>جزئیات اشتباه‌ها</h2>
      {correct === quiz.answers.length && <p>همهٔ پاسخ‌ها درست بودند.</p>}
      <div className="card-list">{quiz.answers.map((answer, index) => answer.correct ? null : <article className="flashcard" key={answer.cardId}>
        <h3 dir="auto">{quiz.cards[index]?.question}</h3>
        <p>پاسخ شما:</p><p className="card-answer" dir="auto">{answer.text.trim() ? answer.text : 'بدون پاسخ'}</p>
        <p>پاسخ درست:</p><p className="card-answer" dir="auto">{quiz.cards[index]?.expected}</p>
      </article>)}</div>
      <button type="button" onClick={() => setQuiz(null)}>بازگشت به انتخاب مجموعه</button>
    </> : card && <>
      <p>کارت {(quiz.phase === 'feedback' ? quiz.answers.length : quiz.answers.length + 1).toLocaleString('fa-IR')} از {quiz.cards.length.toLocaleString('fa-IR')}</p>
      <article className="review-card">
        <h2 dir="auto">{card.question}</h2>
        {quiz.phase === 'question' ? <form onSubmit={event => {
          event.preventDefault()
          setQuiz(current => current ? answerQuiz(current, card.id, text) : current)
        }}>
          <label htmlFor="quiz-answer">{card.cloze ? 'عبارت پنهان‌شده' : 'پاسخ شما'}<textarea id="quiz-answer" dir="auto" value={text} onChange={event => setText(event.target.value)} rows={3} /></label>
          <button className="primary" type="submit">بررسی پاسخ</button>
        </form> : <div className="review-answer">
          <p role="status">{quiz.answers.at(-1)?.correct ? 'پاسخ درست است.' : 'پاسخ نادرست است.'}</p>
          <p>پاسخ درست:</p><p dir="auto">{card.expected}</p>
          <button className="primary" type="button" onClick={() => {
            setQuiz(current => current ? advanceQuiz(current, card.id) : current); setText('')
          }}>{quiz.answers.length === quiz.cards.length ? 'نمایش نتیجهٔ آزمون' : 'سؤال بعدی'}</button>
        </div>}
      </article>
      <button className="end-session" type="button" onClick={() => {
        if (window.confirm('آزمون بسته شود؟ پاسخ‌های این تمرین ذخیره نمی‌شوند.')) setQuiz(null)
      }}>خروج از آزمون</button>
    </>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </section>
}
