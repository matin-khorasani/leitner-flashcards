import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { addCard, addDeck, deleteCard, deleteDeck, editCard, renameDeck } from './operations'
import { validateAppState } from './validation'
import { createAppStorage } from '../storage/appStorage'

function value(result: ValidationResult<AppState>): AppState {
  if (!result.ok) throw new Error(result.error)
  expect(validateAppState(result.value).ok).toBe(true)
  return result.value
}

function fixture(): AppState {
  return {
    ...createInitialState(),
    decks: [{ id: 'one', name: 'وب' }, { id: 'two', name: 'ریاضی' }],
    cards: [
      { id: 'a', deckId: 'one', question: 'اول', answer: 'پاسخ', box: 3, nextReviewAt: 9000 },
      { id: 'b', deckId: 'one', question: 'دوم', answer: 'پاسخ', box: 1, nextReviewAt: 1000 },
      { id: 'c', deckId: 'one', question: 'سوم', answer: 'پاسخ', box: 1, nextReviewAt: 1000 },
      { id: 'other', deckId: 'two', question: 'دیگر', answer: 'پاسخ', box: 4, nextReviewAt: 9000 },
    ],
    activeSession: {
      id: 'session', deckId: 'one', mode: 'normal', phase: 'answer', startedAt: 1000,
      cardIds: ['a', 'b', 'c'], answers: [{ cardId: 'a', correct: true, previousBox: 2, newBox: 3, answeredAt: 1100, timedOut: false }],
    },
  }
}

describe('deck operations', () => {
  it('creates and renames a deck with trimmed unique names', () => {
    const state = value(addDeck(createInitialState(), 'one', ' Web '))
    expect(state.decks).toEqual([{ id: 'one', name: 'Web' }])
    expect(addDeck(state, 'two', ' web ').ok).toBe(false)
    expect(addDeck(state, 'one', 'Math').ok).toBe(false)
    expect(addDeck(state, ' ', 'Math').ok).toBe(false)
    expect(addDeck(state, 'two', ' ').ok).toBe(false)
    expect(value(renameDeck(state, 'one', ' WEB ')).decks[0]?.name).toBe('WEB')
    expect(renameDeck(fixture(), 'one', 'ریاضی').ok).toBe(false)
    expect(renameDeck(state, 'missing', 'Math').ok).toBe(false)
  })

  it('deletes only the chosen deck, its cards and its session without mutating input', () => {
    const original = fixture()
    const before = JSON.stringify(original)
    const result = value(deleteDeck(original, 'one'))
    expect(result.decks.map(deck => deck.id)).toEqual(['two'])
    expect(result.cards.map(card => card.id)).toEqual(['other'])
    expect(result.activeSession).toBeNull()
    expect(JSON.stringify(original)).toBe(before)
    expect(value(deleteDeck(original, 'two')).activeSession).toEqual(original.activeSession)
    expect(deleteDeck(original, 'missing').ok).toBe(false)
  })
})

describe('card operations', () => {
  it('creates immediately due cards without extending an existing session queue', () => {
    const state = fixture()
    const input = { id: 'new', deckId: 'one', question: ' سؤال ', answer: ' پاسخ ' }
    const result = value(addCard(state, input, 2000))
    expect(result.cards.at(-1)).toEqual({ ...input, question: 'سؤال', answer: 'پاسخ', box: 1, nextReviewAt: 2000 })
    expect(result.activeSession).toEqual(state.activeSession)
    expect(addCard(state, { ...input, id: 'a' }, 2000).ok).toBe(false)
    expect(addCard(state, { ...input, deckId: 'missing' }, 2000).ok).toBe(false)
    expect(addCard(state, { ...input, question: ' ' }, 2000).ok).toBe(false)
  })

  it('preserves review history and other cards when editing content', () => {
    const state = fixture()
    const result = value(editCard(state, 'a', ' جدید ', ' پاسخ جدید '))
    expect(result.cards[0]).toEqual({ ...state.cards[0], question: 'جدید', answer: 'پاسخ جدید' })
    expect(result.activeSession).toEqual(state.activeSession)
    expect(result.cards.slice(1)).toEqual(state.cards.slice(1))
    expect(state.cards[0]?.question).toBe('اول')
    expect(editCard(state, 'missing', 'سؤال', 'پاسخ').ok).toBe(false)
    expect(editCard(state, 'a', 'سؤال', '').ok).toBe(false)
  })

  it('removes an answered card and its recorded answer while keeping the current card', () => {
    const state = value(deleteCard(fixture(), 'a'))
    expect(state.activeSession?.cardIds).toEqual(['b', 'c'])
    expect(state.activeSession?.answers).toEqual([])
    expect(state.activeSession?.phase).toBe('answer')
  })

  it('moves to the question of the next card when the current card is deleted', () => {
    const state = value(deleteCard(fixture(), 'b'))
    expect(state.activeSession?.cardIds).toEqual(['a', 'c'])
    expect(state.activeSession?.answers).toHaveLength(1)
    expect(state.activeSession?.phase).toBe('question')
  })

  it('preserves the current card when deleting a later or unrelated card', () => {
    expect(value(deleteCard(fixture(), 'c')).activeSession?.phase).toBe('answer')
    expect(value(deleteCard(fixture(), 'other')).activeSession).toEqual(fixture().activeSession)
    expect(deleteCard(fixture(), 'missing').ok).toBe(false)
  })

  it('clears the session when no unanswered cards remain', () => {
    const state = value(deleteCard(value(deleteCard(fixture(), 'c')), 'b'))
    expect(state.activeSession).toBeNull()
    expect(state.cards.map(card => card.id)).toEqual(['a', 'other'])
  })
})

it('round-trips CRUD operations through the same persistence boundary used by the UI', () => {
  const entries = new Map<string, string>()
  const port = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, text: string) => { entries.set(key, text) } }
  const storage = createAppStorage(() => port)
  let state = storage.load().state
  state = value(storage.save(value(addDeck(state, 'deck', 'وب'))))
  state = value(storage.save(value(addCard(state, { id: 'a', deckId: 'deck', question: 'سؤال', answer: 'پاسخ' }, 1000))))
  state = value(storage.save(value(addCard(state, { id: 'b', deckId: 'deck', question: 'دوم', answer: 'پاسخ' }, 1000))))
  state = value(storage.save(value(editCard(state, 'a', 'ویرایش‌شده', 'پاسخ جدید'))))
  state = value(storage.save(value(deleteCard(state, 'b'))))
  expect(createAppStorage(() => port).load().state).toEqual(state)
  state = value(storage.save(value(deleteDeck(state, 'deck'))))
  expect(createAppStorage(() => port).load().state).toEqual(createInitialState())
})
