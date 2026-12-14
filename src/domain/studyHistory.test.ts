import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { createStudyHistory } from './studyHistory'
import { finishSession, revealAnswer, startSession, submitAnswer } from './study'
import { validateAppState } from './validation'
import { createAppStorage } from '../storage/appStorage'

function value<T>(result: ValidationResult<T>): T {
  if (!result.ok) throw new Error(result.error)
  return result.value
}
function fixture(mode: 'normal' | 'timed' = 'normal'): AppState {
  const state: AppState = { ...createInitialState(), decks: [{ id: 'd', name: 'Deck' }], cards: [
    { id: 'a', deckId: 'd', question: 'A?', answer: 'A', box: 4, nextReviewAt: 0 },
    { id: 'b', deckId: 'd', question: 'B?', answer: 'B', box: 5, nextReviewAt: 0 },
    { id: 'c', deckId: 'd', question: 'C?', answer: 'C', box: 1, nextReviewAt: 0 },
  ] }
  return value(revealAnswer(value(startSession(state, 'd', 's', 1000, mode)), 's', 'a'))
}

describe('normal review history', () => {
  it('restores exact scheduling, queue, phase and statistics, then reapplies the same timestamp', () => {
    const history = createStudyHistory()
    const before = fixture()
    const after = value(submitAnswer(before, 's', 'a', true, 2000))
    history.observe(before, after, true)
    const undone = value(history.prepare(after, 'undo')); history.commit('undo')
    expect(undone).toEqual(before)
    expect(validateAppState(undone).ok).toBe(true)
    expect(history.canUndo).toBe(false); expect(history.canRedo).toBe(true)
    const redone = value(history.prepare(undone, 'redo')); history.commit('redo')
    expect(redone).toEqual(after)
    expect(redone.cards[0]).toMatchObject({ box: 5, nextReviewAt: 1382402000 })
    expect(history.canRedo).toBe(false)
  })
  it('supports successive undos and invalidates redo when a new answer is saved', () => {
    const history = createStudyHistory()
    const before = fixture()
    const first = value(submitAnswer(before, 's', 'a', true, 2000))
    history.observe(before, first, true)
    const revealed = value(revealAnswer(first, 's', 'b'))
    history.observe(first, revealed, false)
    const second = value(submitAnswer(revealed, 's', 'b', false, 3000))
    history.observe(revealed, second, true)
    const undoSecond = value(history.prepare(second, 'undo')); history.commit('undo')
    const undoFirst = value(history.prepare(undoSecond, 'undo')); history.commit('undo')
    expect(undoFirst).toEqual(before)
    const different = value(submitAnswer(undoFirst, 's', 'a', false, 4000))
    history.observe(undoFirst, different, true)
    expect(history.canRedo).toBe(false)
    expect(history.prepare(different, 'redo').ok).toBe(false)
  })
  it('clears on early finish, completion, reload and unrelated data changes', () => {
    const before = fixture()
    const after = value(submitAnswer(before, 's', 'a', true, 2000))
    for (const next of [
      value(finishSession(after, 's', 3000)),
      { ...after, settings: { reviewUnit: 'minutes' } } satisfies AppState,
      { ...after, cards: after.cards.filter(card => card.id !== 'c') },
    ]) {
      const history = createStudyHistory()
      history.observe(before, after, true); history.observe(after, next, false)
      expect(history.canUndo).toBe(false)
    }
    const history = createStudyHistory()
    history.observe(before, after, true); history.clear()
    expect(history.canUndo).toBe(false)
    let current = after
    for (const id of ['b', 'c']) {
      current = value(revealAnswer(current, 's', id))
      const next = value(submitAnswer(current, 's', id, true, 4000))
      history.observe(current, next, true); current = next
    }
    expect(current.lastSessionResult?.reason).toBe('completed')
    expect(history.canUndo).toBe(false)
  })
  it('never records timed reviews or restores stale state', () => {
    const before = fixture('timed')
    const after = value(submitAnswer(before, 's', 'a', true, 2000))
    const history = createStudyHistory()
    history.observe(before, after, true)
    expect(history.canUndo).toBe(false)
    const normal = fixture()
    const next = value(submitAnswer(normal, 's', 'a', true, 2000))
    history.observe(normal, next, true)
    expect(history.prepare({ ...next, cards: [] }, 'undo').ok).toBe(false)
  })
  it('keeps history and stored data on failed save, then allows a retry', () => {
    const before = fixture()
    const after = value(submitAnswer(before, 's', 'a', true, 2000))
    let raw = JSON.stringify(after)
    let fail = true
    const storage = createAppStorage(() => ({
      getItem: () => raw,
      setItem: (_key, text) => { if (fail) throw new Error('full'); raw = text },
    }))
    storage.load()
    const history = createStudyHistory(); history.observe(before, after, true)
    const restored = value(history.prepare(after, 'undo'))
    expect(storage.save(restored).ok).toBe(false)
    expect(history.canUndo).toBe(true); expect(JSON.parse(raw)).toEqual(after)
    fail = false
    expect(storage.save(restored).ok).toBe(true); history.commit('undo')
    expect(JSON.parse(raw)).toEqual(before)
    expect(history.canRedo).toBe(true)
  })
})
