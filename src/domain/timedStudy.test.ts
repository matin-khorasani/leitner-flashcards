import { expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { revealAnswer, startSession, submitAnswer } from './study'
import { validateAppState } from './validation'
function value(result: ValidationResult<AppState>) {
  if (!result.ok) throw new Error(result.error)
  expect(validateAppState(result.value).ok).toBe(true)
  return result.value
}
function start(mode: 'normal' | 'timed' = 'timed') {
  const state = createInitialState()
  state.decks = [{ id: 'deck', name: 'وب' }]
  state.cards = ['a', 'b'].map(id => ({ id, deckId: 'deck', question: id, answer: 'پاسخ', box: 1, nextReviewAt: 0 }))
  return value(startSession(state, 'deck', 'session', 0, mode))
}
it('records expiry before reveal, advances once, and includes timeouts in results', () => {
  const state = value(submitAnswer(start(), 'session', 'a', false, 15000, true))
  expect(state.activeSession?.answers[0]).toMatchObject({ correct: false, timedOut: true, newBox: 1 })
  expect(submitAnswer(state, 'session', 'a', true, 15000).ok).toBe(false)
  expect(submitAnswer(state, 'session', 'a', false, 15000, true).ok).toBe(false)
  const finished = value(submitAnswer(value(revealAnswer(state, 'session', 'b')), 'session', 'b', true, 16000))
  expect(finished.lastSessionResult).toMatchObject({ correct: 1, incorrect: 1, timedOut: 1, mode: 'timed' })
})
it('rejects timeout in normal mode or a correct timeout answer', () => {
  expect(submitAnswer(start('normal'), 'session', 'a', false, 15000, true).ok).toBe(false)
  expect(submitAnswer(start(), 'session', 'a', true, 15000, true).ok).toBe(false)
})
it('rejects a timeout arriving after an already saved manual answer', () => {
  const state = value(submitAnswer(value(revealAnswer(start(), 'session', 'a')), 'session', 'a', true, 14000))
  expect(submitAnswer(state, 'session', 'a', false, 15000, true).ok).toBe(false)
  expect(state.activeSession?.answers).toHaveLength(1)
})
