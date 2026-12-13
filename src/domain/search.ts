import type { Flashcard } from './models'

export type ReviewFilter = 'all' | 'due' | 'upcoming'

export function searchCards(
  cards: readonly Flashcard[], query: string, filter: ReviewFilter, now: number,
): Flashcard[] {
  const text = query.trim().normalize('NFC').toLowerCase()
  return cards.filter(card => {
    const matchesText = card.question.normalize('NFC').toLowerCase().includes(text)
      || card.answer.normalize('NFC').toLowerCase().includes(text)
    const due = card.nextReviewAt <= now
    return matchesText && (filter === 'all' || (filter === 'due' ? due : !due))
  })
}
