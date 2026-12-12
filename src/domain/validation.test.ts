import { describe, expect, it } from 'vitest'
import { createInitialState } from './models'
import type { AppState, StudySession } from './models'
import { isBoxNumber, isTimestamp } from './guards'
import {
  createFlashcard, parseAppStateJson, parseCollectionJson, validateAppState,
  validateCardText, validateCollection, validateDeckName,
} from './validation'

const now = 1_800_000_000_000

function fixture(): AppState {
  return {
    ...createInitialState(),
    decks: [{ id: 'deck-1', name: 'وب' }],
    cards: [
      { id: 'card-1', deckId: 'deck-1', question: 'سؤال اول', answer: 'پاسخ اول', box: 2, nextReviewAt: now },
      { id: 'card-2', deckId: 'deck-1', question: 'سؤال دوم', answer: 'پاسخ دوم', box: 1, nextReviewAt: now },
    ],
  }
}

function sessionFixture(): StudySession {
  return {
    id: 'session-1', deckId: 'deck-1', mode: 'normal', phase: 'question', startedAt: now,
    cardIds: ['card-1', 'card-2'],
    answers: [{ cardId: 'card-1', correct: true, previousBox: 1, newBox: 2, answeredAt: now, timedOut: false }],
  }
}

describe('form validation', () => {
  it('trims names and rejects duplicates while allowing the edited deck itself', () => {
    const decks = [{ id: 'd1', name: 'Web' }]
    expect(validateDeckName('  web  ', decks).ok).toBe(false)
    expect(validateDeckName(' WEB ', decks, 'd1')).toEqual({ ok: true, value: 'WEB' })
    expect(validateDeckName('  وب  ', decks)).toEqual({ ok: true, value: 'وب' })
    expect(validateDeckName('Cafe\u0301', [{ id: 'd2', name: 'Café' }]).ok).toBe(false)
  })

  it.each(['', ' \n\t ', null, undefined, 0, {}])('rejects empty or non-text form fields: %j', value => {
    expect(validateDeckName(value, []).ok).toBe(false)
    expect(validateCardText(value, 'پاسخ').ok).toBe(false)
    expect(validateCardText('سؤال', value).ok).toBe(false)
  })

  it('creates a card that can be reviewed immediately without changing the input', () => {
    const input = { id: 'new', deckId: 'deck-1', question: ' سؤال ', answer: ' پاسخ ' }
    expect(createFlashcard(input, fixture().decks, now)).toEqual({
      ok: true,
      value: { ...input, question: 'سؤال', answer: 'پاسخ', box: 1, nextReviewAt: now },
    })
    expect(input.question).toBe(' سؤال ')
    expect(createFlashcard(input, [], now).ok).toBe(false)
    expect(createFlashcard({ ...input, id: ' ' }, fixture().decks, now).ok).toBe(false)
    expect(createFlashcard(input, fixture().decks, NaN).ok).toBe(false)
  })
})

describe('numeric boundaries', () => {
  it.each([1, 2, 3, 4, 5])('accepts box %s', box => expect(isBoxNumber(box)).toBe(true))
  it.each([0, 6, -1, 1.5, '1', null, NaN, Infinity])('rejects invalid box %j', box => {
    expect(isBoxNumber(box)).toBe(false)
  })
  it.each([-1, 0.1, NaN, Infinity, '2026-01-01', 8_640_000_000_000_001])('rejects invalid time %j', time => {
    expect(isTimestamp(time)).toBe(false)
  })
  it('accepts the epoch and the upper supported date boundary', () => {
    expect(isTimestamp(0)).toBe(true)
    expect(isTimestamp(8_640_000_000_000_000)).toBe(true)
  })
})

describe('collection and persisted state validation', () => {
  it('returns fresh initial state and accepts valid empty storage data', () => {
    const state = createInitialState()
    state.decks.push({ id: 'd1', name: 'وب' })
    state.settings.reviewUnit = 'minutes'
    expect(createInitialState().decks).toEqual([])
    expect(createInitialState().settings.reviewUnit).toBe('days')
    expect(validateAppState(createInitialState()).ok).toBe(true)
  })

  it('round-trips JSON without modifying the source', () => {
    const state = fixture()
    const original = JSON.stringify(state)
    expect(parseAppStateJson(original)).toEqual({ ok: true, value: state })
    expect(parseCollectionJson(original)).toEqual({
      ok: true, value: { schemaVersion: 1, decks: state.decks, cards: state.cards },
    })
    expect(JSON.stringify(state)).toBe(original)
  })

  it.each(['', '{', 'null', '[]', '{}', '{"schemaVersion":2}', '{"schemaVersion":1}'])('rejects invalid JSON data: %s', text => {
    expect(parseCollectionJson(text).ok).toBe(false)
    expect(parseAppStateJson(text).ok).toBe(false)
  })

  it.each([
    { box: 0 }, { box: 6 }, { box: '2' }, { box: undefined },
    { nextReviewAt: Infinity }, { nextReviewAt: 'tomorrow' },
    { question: ' ' }, { answer: '' }, { id: ' card-1' }, { deckId: 'missing' },
  ])('rejects a malformed or orphaned card: %j', patch => {
    const state = fixture()
    const broken = { ...state, cards: state.cards.map(card => ({ ...card, ...patch })) }
    expect(validateCollection(broken).ok).toBe(false)
  })

  it('rejects duplicate IDs, duplicate names and missing collection arrays', () => {
    const state = fixture()
    expect(validateCollection({ ...state, decks: [...state.decks, ...state.decks] }).ok).toBe(false)
    expect(validateCollection({ ...state, cards: [...state.cards, ...state.cards] }).ok).toBe(false)
    expect(validateCollection({ ...state, decks: [...state.decks, { id: 'd2', name: ' وب ' }] }).ok).toBe(false)
    expect(validateCollection({ ...state, cards: null }).ok).toBe(false)
    expect(validateCollection({ ...state, decks: {} }).ok).toBe(false)
    expect(validateCollection({ ...state, cards: new Array(2) }).ok).toBe(false)
  })

  it('requires explicit valid settings and a single session or null', () => {
    const state = fixture()
    expect(validateAppState({ ...state, settings: { reviewUnit: 'minutes' } }).ok).toBe(true)
    expect(validateAppState({ ...state, settings: { reviewUnit: 'seconds' } }).ok).toBe(false)
    expect(validateAppState({ ...state, settings: undefined }).ok).toBe(false)
    expect(validateAppState({ ...state, activeSession: undefined }).ok).toBe(false)
    expect(validateAppState({ ...state, activeSession: [sessionFixture()] }).ok).toBe(false)
  })
})

describe('resumable session validation', () => {
  it('accepts question/answer phases and timeout answers in timed sessions', () => {
    const session = sessionFixture()
    expect(validateAppState({ ...fixture(), activeSession: session }).ok).toBe(true)
    expect(validateAppState({ ...fixture(), activeSession: { ...session, phase: 'answer' } }).ok).toBe(true)
    const timed = {
      ...session, mode: 'timed',
      answers: session.answers.map(answer => ({ ...answer, correct: false, newBox: 1, timedOut: true })),
    }
    expect(validateAppState({ ...fixture(), activeSession: timed }).ok).toBe(true)
  })

  it.each([
    { deckId: 'missing' }, { mode: 'unknown' }, { phase: 'finished' },
    { cardIds: [] }, { cardIds: ['missing', 'card-2'] },
    { cardIds: ['card-1', 'card-1'] }, { cardIds: ['card-1'] },
    { startedAt: now + 1 }, { answers: null },
  ])('rejects inconsistent session state: %j', patch => {
    expect(validateAppState({ ...fixture(), activeSession: { ...sessionFixture(), ...patch } }).ok).toBe(false)
  })

  it.each([
    { cardId: 'card-2' }, { answeredAt: now - 1 }, { correct: 'yes' },
    { timedOut: true }, { newBox: 6 }, { newBox: 3 },
  ])('rejects invalid session answers: %j', patch => {
    const session = sessionFixture()
    const invalidSession = { ...session, answers: session.answers.map(answer => ({ ...answer, ...patch })) }
    expect(validateAppState({ ...fixture(), activeSession: invalidSession }).ok).toBe(false)
  })

  it('rejects cards belonging to another deck', () => {
    const state = fixture()
    state.decks.push({ id: 'deck-2', name: 'ریاضی' })
    state.cards = state.cards.map(card => ({ ...card, deckId: 'deck-2' }))
    expect(validateAppState({ ...state, activeSession: sessionFixture() }).ok).toBe(false)
  })
})
