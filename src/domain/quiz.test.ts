import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { advanceQuiz, answerQuiz, startQuiz } from './quiz'
import { saveCloze } from './cloze'
import { startSession } from './study'

function value<T>(result: ValidationResult<T>): T {
  if (!result.ok) throw new Error(result.error)
  return result.value
}
function fixture(): AppState {
  return { ...createInitialState(), decks: [{ id: 'd', name: 'Deck' }, { id: 'empty', name: 'Empty' }], cards: [
    { id: 'a', deckId: 'd', question: 'A?', answer: ' Hello world ', box: 5, nextReviewAt: 999999 },
    { id: 'b', deckId: 'd', question: 'B?', answer: 'B', box: 1, nextReviewAt: 0 },
  ] }
}

describe('written practice', () => {
  it('includes future cards and never changes collection or schedules', () => {
    const state = fixture(); const original = JSON.stringify(state)
    let quiz = value(startQuiz(state, 'd'))
    expect(quiz.cards.map(card => card.id)).toEqual(['a', 'b'])
    quiz = answerQuiz(quiz, 'a', '  Hello world\n')
    expect(quiz.phase).toBe('feedback'); expect(quiz.answers[0]?.correct).toBe(true)
    quiz = advanceQuiz(quiz, 'a'); quiz = answerQuiz(quiz, 'b', 'wrong')
    quiz = advanceQuiz(quiz, 'b')
    expect(quiz.phase).toBe('result')
    expect(quiz.answers).toEqual([
      { cardId: 'a', text: '  Hello world\n', correct: true },
      { cardId: 'b', text: 'wrong', correct: false },
    ])
    expect(JSON.stringify(state)).toBe(original)
  })
  it.each(['hello world', 'Hello  world', '', '   '])('only trims the outside of an answer: %s', text => {
    expect(answerQuiz(value(startQuiz(fixture(), 'd')), 'a', text).answers[0]?.correct).toBe(false)
  })
  it('prevents duplicate submissions, skipped feedback and stale next clicks', () => {
    const initial = value(startQuiz(fixture(), 'd'))
    expect(advanceQuiz(initial, 'a')).toBe(initial)
    expect(answerQuiz(initial, 'b', 'B')).toBe(initial)
    const answered = answerQuiz(initial, 'a', 'Hello world')
    expect(answerQuiz(answered, 'a', 'wrong')).toBe(answered)
    const next = advanceQuiz(answered, 'a')
    expect(advanceQuiz(next, 'a')).toBe(next)
    expect(answerQuiz(next, 'a', 'Hello world')).toBe(next)
  })
  it('uses the hidden phrase as the cloze answer', () => {
    let id = 0
    const state = value(saveCloze(fixture(), { deckId: 'd', noteId: 'n', text: '[[Iran]]: [[Tehran]]', editing: false }, 0, () => `c${++id}`))
    const quiz = value(startQuiz(state, 'd'))
    expect(quiz.cards.slice(2)).toEqual([
      { id: 'c1', question: '[…]: Tehran', expected: 'Iran', cloze: true },
      { id: 'c2', question: 'Iran: […]', expected: 'Tehran', cloze: true },
    ])
  })
  it('rejects empty or missing decks and overlapping study sessions', () => {
    expect(startQuiz(fixture(), 'empty').ok).toBe(false)
    expect(startQuiz(fixture(), 'missing').ok).toBe(false)
    expect(startQuiz(value(startSession(fixture(), 'd', 's', 1000)), 'd').ok).toBe(false)
  })
})
