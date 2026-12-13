import { expect, it } from 'vitest'
import type { Flashcard } from './models'
import { searchCards } from './search'

const cards: Flashcard[] = [
  { id: 'a', deckId: 'one', question: 'What is React?', answer: 'A UI library', box: 1, nextReviewAt: 999 },
  { id: 'b', deckId: 'two', question: 'نام کتابخانه', answer: 'REACT', box: 2, nextReviewAt: 1001 },
  { id: 'c', deckId: 'one', question: 'وب', answer: 'HTML', box: 1, nextReviewAt: 1000 },
]
it.each([
  { query: 'react', filter: 'all', ids: ['a', 'b'] },
  { query: ' ReAcT ', filter: 'due', ids: ['a'] },
  { query: 'react', filter: 'upcoming', ids: ['b'] },
  { query: 'html', filter: 'due', ids: ['c'] },
  { query: 'وب', filter: 'all', ids: ['c'] },
  { query: '', filter: 'due', ids: ['a', 'c'] },
  { query: '  ', filter: 'all', ids: ['a', 'b', 'c'] },
  { query: 'missing', filter: 'all', ids: [] },
] satisfies { query: string; filter: 'all' | 'due' | 'upcoming'; ids: string[] }[])('combines text and review status: $query / $filter', ({ query, filter, ids }) => {
  expect(searchCards(cards, query, filter, 1000).map(card => card.id)).toEqual(ids)
})
it('preserves the source, restores every card after clearing and reacts to time', () => {
  const original = JSON.stringify(cards)
  const frozen = Object.freeze(cards.map(card => Object.freeze({ ...card })))
  expect(searchCards(frozen, 'react', 'due', 1000)).toHaveLength(1)
  expect(searchCards(frozen, 'react', 'due', 1001)).toHaveLength(2)
  const all = searchCards(frozen, '', 'all', 1001)
  expect(all).toEqual(cards)
  all.pop()
  expect(frozen).toHaveLength(3)
  expect(JSON.stringify(cards)).toBe(original)
  expect(searchCards([], '', 'all', 1000)).toEqual([])
})
