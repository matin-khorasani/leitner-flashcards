import type { BoxNumber, Flashcard, Settings, ValidationResult } from './models'
import { isFlashcard, isSettings, isTimestamp } from './guards'

const nextBox: Record<BoxNumber, BoxNumber> = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 5 }
const intervals: Record<BoxNumber, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 }
const unitMilliseconds: Record<Settings['reviewUnit'], number> = {
  days: 86_400_000,
  minutes: 60_000,
}

export function getNextBox(box: BoxNumber, correct: boolean): BoxNumber {
  return correct ? nextBox[box] : 1
}

// The caller supplies the clock. No UI, storage or global state is changed here.
export function reviewCard(
  card: Flashcard,
  correct: boolean,
  settings: Settings,
  answeredAt: number,
): ValidationResult<Flashcard> {
  if (!isFlashcard(card) || typeof correct !== 'boolean' || !isSettings(settings)) {
    return { ok: false, error: 'کارت یا تنظیمات مرور معتبر نیست.' }
  }
  if (!isTimestamp(answeredAt)) return { ok: false, error: 'زمان ثبت پاسخ معتبر نیست.' }

  const box = getNextBox(card.box, correct)
  const nextReviewAt = answeredAt + intervals[box] * unitMilliseconds[settings.reviewUnit]
  if (!isTimestamp(nextReviewAt)) return { ok: false, error: 'زمان مرور بعدی از محدودهٔ مجاز خارج است.' }

  return { ok: true, value: { ...card, box, nextReviewAt } }
}

export function getDueCards(cards: readonly Flashcard[], deckId: string, now: number): Flashcard[] {
  return cards
    .filter(card => card.deckId === deckId && card.nextReviewAt <= now)
    .sort((left, right) => left.nextReviewAt - right.nextReviewAt)
}

export function getNextReviewAt(cards: readonly Flashcard[], deckId: string, now: number): number | null {
  const futureTimes = cards
    .filter(card => card.deckId === deckId && card.nextReviewAt > now)
    .map(card => card.nextReviewAt)
  return futureTimes.reduce<number | null>((earliest, time) => earliest === null ? time : Math.min(earliest, time), null)
}
