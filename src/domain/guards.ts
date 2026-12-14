import type { BoxNumber, Deck, Flashcard, Settings, StudyAnswer, StudySession, StudyResult } from './models'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function isId(value: unknown): value is string {
  return isNonEmptyText(value) && value === value.trim()
}

export function isTimestamp(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value >= 0
    && value <= 8_640_000_000_000_000
}

export function isBoxNumber(value: unknown): value is BoxNumber {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5
}

export function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  // Array.from visits empty slots too, so sparse arrays are rejected.
  return Array.isArray(value) && Array.from(value).every(guard)
}

export function isDeck(value: unknown): value is Deck {
  return isRecord(value) && isId(value.id) && isNonEmptyText(value.name)
}

export function isFlashcard(value: unknown): value is Flashcard {
  return isRecord(value)
    && isId(value.id) && isId(value.deckId)
    && isNonEmptyText(value.question) && isNonEmptyText(value.answer)
    && isBoxNumber(value.box) && isTimestamp(value.nextReviewAt)
    && (value.cloze === undefined || (isRecord(value.cloze)
      && isId(value.cloze.noteId) && isNonEmptyText(value.cloze.text)
      && typeof value.cloze.blankIndex === 'number'
      && Number.isSafeInteger(value.cloze.blankIndex) && value.cloze.blankIndex >= 0))
}

export function isSettings(value: unknown): value is Settings {
  return isRecord(value) && (value.reviewUnit === 'days' || value.reviewUnit === 'minutes')
}

function isStudyAnswer(value: unknown): value is StudyAnswer {
  return isRecord(value)
    && isId(value.cardId)
    && typeof value.correct === 'boolean'
    && typeof value.timedOut === 'boolean'
    && isBoxNumber(value.previousBox) && isBoxNumber(value.newBox)
    && isTimestamp(value.answeredAt)
}

export function isStudySession(value: unknown): value is StudySession {
  return isRecord(value)
    && isId(value.id) && isId(value.deckId)
    && (value.mode === 'normal' || value.mode === 'timed')
    && (value.phase === 'question' || value.phase === 'answer')
    && isTimestamp(value.startedAt)
    && isArrayOf(value.cardIds, isId)
    && isArrayOf(value.answers, isStudyAnswer)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function isStudyResult(value: unknown): value is StudyResult {
  if (!isRecord(value) || !isId(value.sessionId) || !isNonEmptyText(value.deckName)
    || (value.mode !== 'normal' && value.mode !== 'timed')
    || (value.reason !== 'completed' && value.reason !== 'stopped')
    || !isTimestamp(value.startedAt) || !isTimestamp(value.endedAt)
    || !isCount(value.total) || !isCount(value.correct) || !isCount(value.incorrect)
    || !isCount(value.changed) || !isCount(value.timedOut)) return false
  const answered = value.correct + value.incorrect
  return value.total > 0 && value.endedAt >= value.startedAt && answered <= value.total
    && value.changed <= answered && value.timedOut <= value.incorrect
    && (value.mode === 'timed' || value.timedOut === 0)
    && (value.reason === 'completed' ? answered === value.total : answered < value.total)
}
