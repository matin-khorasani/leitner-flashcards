import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { finishSession, revealAnswer, startSession, submitAnswer } from './study'
import { validateAppState } from './validation'
import { createAppStorage } from '../storage/appStorage'

const now = 100_000
function fixture(): AppState {
  return {
    ...createInitialState(),
    settings: { reviewUnit: 'minutes' },
    decks: [{ id: 'deck', name: 'وب' }, { id: 'empty', name: 'خالی' }],
    cards: [
      { id: 'newer', deckId: 'deck', question: 'دوم', answer: 'پاسخ دوم', box: 1, nextReviewAt: now },
      { id: 'old', deckId: 'deck', question: 'اول', answer: 'پاسخ اول', box: 2, nextReviewAt: now - 1000 },
      { id: 'future', deckId: 'deck', question: 'آینده', answer: 'پاسخ', box: 4, nextReviewAt: now + 1 },
    ],
  }
}
function value(result: ValidationResult<AppState>): AppState {
  if (!result.ok) throw new Error(result.error)
  expect(validateAppState(result.value).ok).toBe(true)
  return result.value
}
const started = () => value(startSession(fixture(), 'deck', 'session', now))

describe('starting a normal session', () => {
  it('snapshots only due cards, oldest first, and does not change cards', () => {
    const state = fixture()
    const before = JSON.stringify(state)
    const next = value(startSession(state, 'deck', 'session', now))
    expect(next.activeSession).toMatchObject({ cardIds: ['old', 'newer'], phase: 'question', mode: 'normal', answers: [] })
    expect(next.cards).toEqual(state.cards)
    expect(JSON.stringify(state)).toBe(before)
  })
  it('rejects empty or missing decks and overlapping sessions', () => {
    expect(startSession(fixture(), 'empty', 'session', now).ok).toBe(false)
    expect(startSession(fixture(), 'missing', 'session', now).ok).toBe(false)
    expect(startSession(started(), 'deck', 'second', now).ok).toBe(false)
    expect(startSession(fixture(), 'deck', '', now).ok).toBe(false)
    expect(startSession(fixture(), 'deck', 'session', NaN).ok).toBe(false)
  })
  it('does not pull new cards into an existing queue', () => {
    const state = started()
    state.cards.push({ id: 'added', deckId: 'deck', question: 'تازه', answer: 'پاسخ', box: 1, nextReviewAt: now })
    const next = value(revealAnswer(state, 'session', 'old'))
    expect(next.activeSession?.cardIds).toEqual(['old', 'newer'])
  })
})

describe('answer transitions', () => {
  it('requires showing the answer first and checks both session and card identity', () => {
    expect(submitAnswer(started(), 'session', 'old', true, now).ok).toBe(false)
    expect(revealAnswer(started(), 'wrong-session', 'old').ok).toBe(false)
    expect(revealAnswer(started(), 'session', 'newer').ok).toBe(false)
    const revealed = value(revealAnswer(started(), 'session', 'old'))
    expect(revealed.activeSession?.phase).toBe('answer')
    expect(revealed.cards).toEqual(fixture().cards)
  })
  it('saves one answer, updates only that card, advances to a question and rejects repeated clicks', () => {
    const revealed = value(revealAnswer(started(), 'session', 'old'))
    const state = value(submitAnswer(revealed, 'session', 'old', true, now + 1000))
    expect(state.activeSession?.answers).toEqual([
      { cardId: 'old', correct: true, previousBox: 2, newBox: 3, answeredAt: now + 1000, timedOut: false },
    ])
    expect(state.cards.find(card => card.id === 'old')).toMatchObject({ box: 3, nextReviewAt: now + 1000 + 240_000 })
    expect(state.cards.filter(card => card.id !== 'old')).toEqual(fixture().cards.filter(card => card.id !== 'old'))
    expect(state.activeSession?.phase).toBe('question')
    expect(submitAnswer(state, 'session', 'old', true, now + 1000).ok).toBe(false)
    expect(submitAnswer(state, 'session', 'newer', true, now + 1000).ok).toBe(false)
    expect(revealed.activeSession?.answers).toHaveLength(0)
  })
  it('completes with accurate statistics and no active session', () => {
    let state = value(submitAnswer(value(revealAnswer(started(), 'session', 'old')), 'session', 'old', true, now + 1000))
    state = value(submitAnswer(value(revealAnswer(state, 'session', 'newer')), 'session', 'newer', false, now + 2000))
    expect(state.activeSession).toBeNull()
    expect(state.lastSessionResult).toEqual({
      sessionId: 'session', deckName: 'وب', mode: 'normal', reason: 'completed', startedAt: now, endedAt: now + 2000,
      total: 2, correct: 1, incorrect: 1, changed: 1, timedOut: 0,
    })
    expect(state.cards.find(card => card.id === 'newer')).toMatchObject({ box: 1, nextReviewAt: now + 2000 + 60_000 })
    expect(submitAnswer(state, 'session', 'newer', false, now + 2000).ok).toBe(false)
  })
  it('does not count a correct response in box five as a box change', () => {
    const state = fixture()
    state.cards = [{ id: 'five', deckId: 'deck', question: 'سؤال', answer: 'پاسخ', box: 5, nextReviewAt: now }]
    const session = value(revealAnswer(value(startSession(state, 'deck', 'session', now)), 'session', 'five'))
    expect(value(submitAnswer(session, 'session', 'five', true, now)).lastSessionResult?.changed).toBe(0)
  })
  it.each([NaN, -1, now - 1])('rejects invalid answer/end time %s', time => {
    const state = value(revealAnswer(started(), 'session', 'old'))
    expect(submitAnswer(state, 'session', 'old', true, time).ok).toBe(false)
    expect(finishSession(state, 'session', time).ok).toBe(false)
  })
})

describe('stopping and restoration', () => {
  it('stops without changing any unanswered cards, including when there are no answers', () => {
    const emptyResult = value(finishSession(started(), 'session', now + 500))
    expect(emptyResult.cards).toEqual(fixture().cards)
    expect(emptyResult.lastSessionResult).toMatchObject({ correct: 0, incorrect: 0, changed: 0, reason: 'stopped' })
    let state = value(submitAnswer(value(revealAnswer(started(), 'session', 'old')), 'session', 'old', false, now + 1000))
    const cards = structuredClone(state.cards)
    state = value(finishSession(state, 'session', now + 3000))
    expect(state.cards).toEqual(cards)
    expect(state.lastSessionResult).toMatchObject({ total: 2, correct: 0, incorrect: 1, changed: 1, reason: 'stopped' })
    expect(finishSession(state, 'session', now + 4000).ok).toBe(false)
  })
  it('reloads from the current card and preserves the final result atomically', () => {
    let text: string | null = null
    let fail = false
    const port = { getItem: () => text, setItem: (_key: string, value: string) => { if (fail) throw new Error('full'); text = value } }
    const storage = createAppStorage(() => port)
    storage.load()
    let state = value(storage.save(value(revealAnswer(started(), 'session', 'old'))))
    const restored = createAppStorage(() => port).load().state
    expect(restored.activeSession?.phase).toBe('answer')
    fail = true
    const before = text
    expect(storage.save(value(submitAnswer(state, 'session', 'old', true, now + 1000))).ok).toBe(false)
    expect(text).toBe(before)
    fail = false
    state = value(storage.save(value(submitAnswer(state, 'session', 'old', true, now + 1000))))
    expect(createAppStorage(() => port).load().state.activeSession).toEqual(state.activeSession)
    state = value(storage.save(value(submitAnswer(value(revealAnswer(state, 'session', 'newer')), 'session', 'newer', false, now + 2000))))
    expect(createAppStorage(() => port).load().state.lastSessionResult).toEqual(state.lastSessionResult)
  })
  it('loads legacy saves and rejects inconsistent persisted summary statistics', () => {
    const { lastSessionResult: omitted, ...legacy } = createInitialState()
    expect(omitted).toBeNull()
    expect(value(validateAppState(legacy)).lastSessionResult).toBeNull()
    const stopped = value(finishSession(started(), 'session', now))
    expect(validateAppState({ ...stopped, lastSessionResult: { ...stopped.lastSessionResult, correct: 3 } }).ok).toBe(false)
    expect(validateAppState({ ...stopped, activeSession: started().activeSession }).ok).toBe(false)
  })
})
