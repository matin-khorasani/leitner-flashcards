import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, ValidationResult } from './models'
import { parseCloze, renderCloze } from './clozeText'
import { deleteCloze, saveCloze } from './cloze'
import { parseAppStateJson, validateAppState, validateCollection } from './validation'
import { exportCollection, prepareImport } from './transfer'
import { revealAnswer, startSession, submitAnswer } from './study'
import { editCard } from './operations'

function value<T>(result: ValidationResult<T>): T {
  if (!result.ok) throw new Error(result.error)
  return result.value
}
function fixture(text = 'پایتخت [[ایران]]، [[تهران]] است.'): AppState {
  const state = { ...createInitialState(), decks: [{ id: 'deck', name: 'جغرافیا' }] }
  let id = 0
  return value(saveCloze(state, { deckId: 'deck', noteId: 'note', text, editing: false }, 1000, () => `c${++id}`))
}
function edit(state: AppState, text: string): AppState {
  let id = 0
  const next = value(saveCloze(state, { deckId: 'deck', noteId: 'note', text, editing: true }, 2000, () => `new${++id}`))
  expect(validateAppState(next).ok).toBe(true)
  return next
}

describe('cloze syntax and creation', () => {
  it.each(['plain', '[[open', 'close]]', '[[a [[b]]]]', '[[]]', '[[  ]]', '[[a]] trailing ]]'])(
    'rejects malformed or missing blanks: %s', text => expect(parseCloze(text).ok).toBe(false),
  )
  it('creates independent immediately due cards hiding only their own blank', () => {
    const state = fixture()
    expect(state.cards.map(card => card.question)).toEqual(['پایتخت […]، تهران است.', 'پایتخت ایران، […] است.'])
    expect(state.cards.map(card => card.answer)).toEqual(['پایتخت ایران، تهران است.', 'پایتخت ایران، تهران است.'])
    expect(state.cards.map(card => [card.box, card.nextReviewAt])).toEqual([[1, 1000], [1, 1000]])
    expect(validateAppState(state).ok).toBe(true)
  })
  it('preserves newlines and renders adjacent blanks', () => {
    const parsed = value(parseCloze('[[A]][[B]]\nend'))
    expect(renderCloze(parsed, 1)).toBe('A[…]\nend')
  })
  it('rejects duplicate IDs without mutating state', () => {
    const state = fixture()
    const before = JSON.stringify(state)
    expect(saveCloze(state, { deckId: 'deck', noteId: 'other', text: '[[a]][[b]]', editing: false }, 1000, () => 'same').ok).toBe(false)
    expect(JSON.stringify(state)).toBe(before)
  })
})

describe('preserving cloze review history', () => {
  it('keeps IDs and schedules through surrounding edits, reordering, additions and removals', () => {
    const state = fixture()
    state.cards = state.cards.map(card => ({ ...card, box: 4, nextReviewAt: 999999 }))
    const before = JSON.stringify(state)
    const next = edit(state, '[[تهران]] در [[ایران]] و [[آسیا]]')
    expect(next.cards.map(card => [card.id, card.box, card.nextReviewAt])).toEqual([
      ['c2', 4, 999999], ['c1', 4, 999999], ['new1', 1, 2000],
    ])
    const removed = edit(next, 'تهران در [[ایران]]')
    expect(removed.cards.map(card => [card.id, card.box, card.nextReviewAt])).toEqual([['c1', 4, 999999]])
    expect(JSON.stringify(state)).toBe(before)
  })
  it('matches duplicate phrases by occurrence order', () => {
    const state = fixture('[[A]] [[B]] [[A]]')
    const next = edit(state, '[[A]] [[A]] [[B]] [[A]]')
    expect(next.cards.map(card => card.id)).toEqual(['c1', 'c3', 'c2', 'new1'])
    expect(edit(next, '[[A]]').cards[0]?.id).toBe('c1')
  })
  it('replaces changed blank text with a new card', () => {
    expect(edit(fixture('[[old]]'), '[[new]]').cards[0]).toMatchObject({ id: 'new1', box: 1, nextReviewAt: 2000 })
  })
  it('keeps an existing session queue and removes deleted blanks safely', () => {
    const state = value(startSession(fixture(), 'deck', 's', 1000))
    const next = edit(state, 'پایتخت ایران، [[تهران]] در [[آسیا]] است.')
    expect(next.activeSession).toMatchObject({ cardIds: ['c2'], answers: [], phase: 'question' })
    expect(value(deleteCloze(next, 'note')).activeSession).toBeNull()
  })
  it.each(['normal', 'timed'] satisfies Array<'normal' | 'timed'>)('reviews and reloads independent cards in %s mode', mode => {
    let state = value(startSession(fixture(), 'deck', 's', 1000, mode))
    state = value(revealAnswer(state, 's', 'c1'))
    state = value(submitAnswer(state, 's', 'c1', true, 2000))
    const reloaded = value(parseAppStateJson(JSON.stringify(state)))
    expect(reloaded.cards[0]).toMatchObject({ box: 2, nextReviewAt: 172802000 })
    expect(reloaded.cards[1]).toMatchObject({ box: 1, nextReviewAt: 1000 })
    expect(reloaded.activeSession).toMatchObject({ cardIds: ['c1', 'c2'], phase: 'question', answers: [{ cardId: 'c1' }] })
    if (mode === 'timed') {
      state = value(submitAnswer(reloaded, 's', 'c2', false, 17000, true))
      expect(state.lastSessionResult?.timedOut).toBe(1)
      expect(state.cards[1]).toMatchObject({ box: 1, nextReviewAt: 86417000 })
    }
  })
  it('rejects malformed edits, stale notes and ordinary card edits', () => {
    const state = fixture()
    expect(saveCloze(state, { deckId: 'deck', noteId: 'note', text: 'invalid', editing: true }, 1000, () => 'id').ok).toBe(false)
    expect(saveCloze(state, { deckId: 'deck', noteId: 'missing', text: '[[a]]', editing: true }, 1000, () => 'id').ok).toBe(false)
    expect(editCard(state, 'c1', 'question', 'answer').ok).toBe(false)
  })
})

describe('cloze persistence and exchange validation', () => {
  it('round-trips source metadata, IDs and review state', () => {
    const state = fixture()
    expect(value(prepareImport(value(exportCollection(state)))).cards).toEqual(state.cards)
    expect(value(parseAppStateJson(JSON.stringify(state)))).toEqual(state)
  })
  it.each([
    { noteId: '', text: '[[a]]', blankIndex: 0 },
    { noteId: 'note', text: '[[a]]', blankIndex: -1 },
    { noteId: 'note', text: '[[a]]', blankIndex: 0.5 },
    null,
  ])('rejects malformed metadata', cloze => {
    const state = fixture()
    expect(validateCollection({ ...state, cards: [{ ...state.cards[0], cloze }] }).ok).toBe(false)
  })
  it('rejects missing cards, duplicate indices and inconsistent source or rendered text', () => {
    const state = fixture()
    const first = state.cards[0]
    const second = state.cards[1]
    if (!first?.cloze || !second?.cloze) throw new Error('Missing fixture')
    for (const cards of [
      [first],
      [first, { ...second, cloze: { ...second.cloze, blankIndex: 0 } }],
      [first, { ...second, cloze: { ...second.cloze, text: '[[different]]' } }],
      [first, { ...second, answer: 'wrong' }],
      [first, { ...second, cloze: { ...second.cloze, blankIndex: 2 } }],
    ]) expect(validateCollection({ ...state, cards }).ok).toBe(false)
  })
})
