import type { AppState, ValidationResult } from './models'
import { parseCloze } from './clozeText'

export interface QuizCard { id: string; question: string; expected: string; cloze: boolean }
export interface QuizAnswer { cardId: string; text: string; correct: boolean }
export interface Quiz {
  deckName: string
  cards: QuizCard[]
  answers: QuizAnswer[]
  phase: 'question' | 'feedback' | 'result'
}

export function startQuiz(state: AppState, deckId: string): ValidationResult<Quiz> {
  if (state.activeSession) return { ok: false, error: 'ابتدا جلسهٔ مطالعهٔ نیمه‌تمام را پایان دهید.' }
  const deck = state.decks.find(item => item.id === deckId)
  if (!deck) return { ok: false, error: 'مجموعه پیدا نشد.' }
  const cards: QuizCard[] = []
  for (const card of state.cards.filter(item => item.deckId === deckId)) {
    let expected = card.answer
    if (card.cloze) {
      const parsed = parseCloze(card.cloze.text)
      const blank = parsed.ok ? parsed.value.blanks[card.cloze.blankIndex] : undefined
      if (blank === undefined) return { ok: false, error: 'متن جای خالی معتبر نیست.' }
      expected = blank
    }
    cards.push({ id: card.id, question: card.question, expected, cloze: Boolean(card.cloze) })
  }
  if (!cards.length) return { ok: false, error: 'این مجموعه کارتی ندارد.' }
  return { ok: true, value: { deckName: deck.name, cards, answers: [], phase: 'question' } }
}

export function answerQuiz(quiz: Quiz, cardId: string, text: string): Quiz {
  const card = quiz.cards[quiz.answers.length]
  if (quiz.phase !== 'question' || !card || card.id !== cardId) return quiz
  return { ...quiz, phase: 'feedback', answers: [...quiz.answers,
    { cardId, text, correct: text.trim() === card.expected.trim() }] }
}

export function advanceQuiz(quiz: Quiz, cardId: string): Quiz {
  if (quiz.phase !== 'feedback' || quiz.answers.at(-1)?.cardId !== cardId) return quiz
  return { ...quiz, phase: quiz.answers.length === quiz.cards.length ? 'result' : 'question' }
}
