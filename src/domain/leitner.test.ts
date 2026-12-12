import { describe, expect, it } from 'vitest'
import type { BoxNumber, Flashcard, Settings } from './models'
import { getDueCards, getNextReviewAt, reviewCard } from './leitner'

const now = 1_800_000_000_000
function card(box: BoxNumber = 1): Flashcard {
  return { id: 'card-1', deckId: 'deck-1', question: 'سؤال', answer: 'پاسخ', box, nextReviewAt: now - 1000 }
}

// Reference table from the assignment, independent of the implementation constants.
const transitions: { from: BoxNumber; correct: boolean; to: BoxNumber; interval: number }[] = [
  { from: 1, correct: true, to: 2, interval: 2 },
  { from: 2, correct: true, to: 3, interval: 4 },
  { from: 3, correct: true, to: 4, interval: 8 },
  { from: 4, correct: true, to: 5, interval: 16 },
  { from: 5, correct: true, to: 5, interval: 16 },
  { from: 1, correct: false, to: 1, interval: 1 },
  { from: 2, correct: false, to: 1, interval: 1 },
  { from: 3, correct: false, to: 1, interval: 1 },
  { from: 4, correct: false, to: 1, interval: 1 },
  { from: 5, correct: false, to: 1, interval: 1 },
]
const modes: { reviewUnit: Settings['reviewUnit']; milliseconds: number }[] = [
  { reviewUnit: 'days', milliseconds: 86_400_000 },
  { reviewUnit: 'minutes', milliseconds: 60_000 },
]

describe.each(modes)('review in $reviewUnit', ({ reviewUnit, milliseconds }) => {
  it.each(transitions)('box $from, correct=$correct → box $to after $interval units', row => {
    const original = Object.freeze(card(row.from))
    const result = reviewCard(original, row.correct, { reviewUnit }, now)
    expect(result).toEqual({ ok: true, value: { ...original, box: row.to, nextReviewAt: now + row.interval * milliseconds } })
    if (result.ok) expect(result.value).not.toBe(original)
    expect(original.box).toBe(row.from)
    expect(original.nextReviewAt).toBe(now - 1000)
  })
})

it.each([NaN, Infinity, -1, 0.5, 8_640_000_000_000_000])('rejects invalid or overflowing review time %s', time => {
  expect(reviewCard(card(), true, { reviewUnit: 'days' }, time).ok).toBe(false)
})

it('selects only due cards from the chosen deck, oldest first, without changing the source order', () => {
  const cards = Object.freeze([
    { ...card(), id: 'current', nextReviewAt: now },
    { ...card(), id: 'future', nextReviewAt: now + 1 },
    { ...card(), id: 'old', nextReviewAt: now - 100 },
    { ...card(), id: 'other', deckId: 'deck-2' },
  ])
  expect(getDueCards(cards, 'deck-1', now).map(item => item.id)).toEqual(['old', 'current'])
  expect(cards.map(item => item.id)).toEqual(['current', 'future', 'old', 'other'])
  expect(getDueCards(cards, 'missing', now)).toEqual([])
})

it('finds the nearest future review in the chosen deck or returns null', () => {
  const cards = [
    card(),
    { ...card(), id: 'late', nextReviewAt: now + 100 },
    { ...card(), id: 'soon', nextReviewAt: now + 10 },
    { ...card(), id: 'other', deckId: 'deck-2', nextReviewAt: now + 1 },
  ]
  expect(getNextReviewAt(cards, 'deck-1', now)).toBe(now + 10)
  expect(getNextReviewAt(cards, 'missing', now)).toBeNull()
  expect(getNextReviewAt([card()], 'deck-1', now)).toBeNull()
  expect(getNextReviewAt([], 'deck-1', now)).toBeNull()
})
