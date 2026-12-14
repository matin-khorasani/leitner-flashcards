export type BoxNumber = 1 | 2 | 3 | 4 | 5

export interface Deck {
  id: string
  name: string
}

export interface Flashcard {
  id: string
  deckId: string
  question: string
  answer: string
  box: BoxNumber
  // Unix timestamp in milliseconds, independent of display locale.
  nextReviewAt: number
  cloze?: { noteId: string; text: string; blankIndex: number }
}

export interface Settings {
  reviewUnit: 'days' | 'minutes'
}

export interface StudyAnswer {
  cardId: string
  correct: boolean
  previousBox: BoxNumber
  newBox: BoxNumber
  answeredAt: number
  timedOut: boolean
}

export interface StudySession {
  id: string
  deckId: string
  mode: 'normal' | 'timed'
  phase: 'question' | 'answer'
  startedAt: number
  // Fixed queue. The current card is cardIds[answers.length].
  cardIds: string[]
  answers: StudyAnswer[]
}

export interface CardCollection {
  schemaVersion: 1
  decks: Deck[]
  cards: Flashcard[]
}

export interface StudyResult {
  sessionId: string
  deckName: string
  mode: StudySession['mode']
  reason: 'completed' | 'stopped'
  startedAt: number
  endedAt: number
  total: number
  correct: number
  incorrect: number
  changed: number
  timedOut: number
}

export interface AppState extends CardCollection {
  settings: Settings
  activeSession: StudySession | null
  lastSessionResult: StudyResult | null
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string }

export function createInitialState(): AppState {
  return {
    schemaVersion: 1,
    decks: [],
    cards: [],
    settings: { reviewUnit: 'days' },
    activeSession: null,
    lastSessionResult: null,
  }
}
