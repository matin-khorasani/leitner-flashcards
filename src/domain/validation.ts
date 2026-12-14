import type { AppState, CardCollection, Deck, Flashcard, StudySession, ValidationResult } from './models'
import { getNextBox } from './leitner'
import { validClozeGroups } from './clozeText'
import {
  isArrayOf, isDeck, isFlashcard, isId, isNonEmptyText,
  isRecord, isSettings, isStudySession, isStudyResult, isTimestamp,
} from './guards'

function failure(error: string): { ok: false; error: string } {
  return { ok: false, error }
}

function normalizedName(name: string): string {
  return name.trim().normalize('NFC').toLowerCase()
}

export function validateDeckName(
  name: unknown,
  decks: readonly Deck[],
  editingId?: string,
): ValidationResult<string> {
  if (!isNonEmptyText(name)) return failure('نام مجموعه نباید خالی باشد.')
  if (decks.some(deck => deck.id !== editingId && normalizedName(deck.name) === normalizedName(name))) {
    return failure('مجموعه‌ای با این نام وجود دارد.')
  }
  return { ok: true, value: name.trim() }
}

export function validateCardText(
  question: unknown,
  answer: unknown,
): ValidationResult<{ question: string; answer: string }> {
  if (!isNonEmptyText(question)) return failure('سؤال کارت نباید خالی باشد.')
  if (!isNonEmptyText(answer)) return failure('پاسخ کارت نباید خالی باشد.')
  return { ok: true, value: { question: question.trim(), answer: answer.trim() } }
}

export function createFlashcard(
  input: { id: string; deckId: string; question: string; answer: string },
  decks: readonly Deck[],
  now: number,
): ValidationResult<Flashcard> {
  if (!isId(input.id)) return failure('شناسهٔ کارت معتبر نیست.')
  if (!decks.some(deck => deck.id === input.deckId)) return failure('مجموعهٔ کارت پیدا نشد.')
  if (!isTimestamp(now)) return failure('زمان ایجاد کارت معتبر نیست.')
  const text = validateCardText(input.question, input.answer)
  if (!text.ok) return text
  return {
    ok: true,
    value: { id: input.id, deckId: input.deckId, ...text.value, box: 1, nextReviewAt: now },
  }
}

export function validateCollection(value: unknown): ValidationResult<CardCollection> {
  if (!isRecord(value) || value.schemaVersion !== 1) {
    return failure('ساختار یا نسخهٔ داده پشتیبانی نمی‌شود.')
  }
  if (!isArrayOf(value.decks, isDeck)) return failure('اطلاعات مجموعه‌ها معتبر نیست.')
  if (!isArrayOf(value.cards, isFlashcard)) return failure('اطلاعات کارت‌ها معتبر نیست.')

  const deckIds = new Set(value.decks.map(deck => deck.id))
  const names = new Set(value.decks.map(deck => normalizedName(deck.name)))
  if (deckIds.size !== value.decks.length) return failure('شناسهٔ مجموعه تکراری است.')
  if (names.size !== value.decks.length) return failure('نام مجموعه تکراری است.')
  if (new Set(value.cards.map(card => card.id)).size !== value.cards.length) {
    return failure('شناسهٔ کارت تکراری است.')
  }
  if (value.cards.some(card => !deckIds.has(card.deckId))) {
    return failure('کارت بدون مجموعهٔ معتبر وجود دارد.')
  }
  if (!validClozeGroups(value.cards)) return failure('متن یا کارت‌های جای خالی با هم سازگار نیستند.')
  return { ok: true, value: { schemaVersion: 1, decks: value.decks, cards: value.cards } }
}

function validateSessionLinks(session: StudySession, data: CardCollection): ValidationResult<StudySession> {
  if (!data.decks.some(deck => deck.id === session.deckId)) {
    return failure('مجموعهٔ جلسه پیدا نشد.')
  }
  const deckCardIds = new Set(data.cards.filter(card => card.deckId === session.deckId).map(card => card.id))
  if (session.cardIds.length === 0 || session.cardIds.some(id => !deckCardIds.has(id))) {
    return failure('صف کارت‌های جلسه خالی است یا کارت نامرتبط دارد.')
  }
  if (new Set(session.cardIds).size !== session.cardIds.length) {
    return failure('کارت تکراری در صف جلسه وجود دارد.')
  }
  if (session.answers.length >= session.cardIds.length) {
    return failure('جلسهٔ نیمه‌تمام باید کارت پاسخ‌داده‌نشده داشته باشد.')
  }
  let previousTime = session.startedAt
  for (const [index, answer] of session.answers.entries()) {
    if (answer.cardId !== session.cardIds[index]) return failure('ترتیب پاسخ‌ها با صف جلسه سازگار نیست.')
    if (answer.answeredAt < previousTime) return failure('زمان پاسخ‌های جلسه معتبر نیست.')
    if (answer.timedOut && (answer.correct || session.mode !== 'timed')) {
      return failure('پاسخ ثبت‌شده برای پایان زمان معتبر نیست.')
    }
    if (answer.newBox !== getNextBox(answer.previousBox, answer.correct)) {
      return failure('تغییر جعبهٔ ثبت‌شده با پاسخ کارت سازگار نیست.')
    }
    previousTime = answer.answeredAt
  }
  return { ok: true, value: session }
}

export function validateAppState(value: unknown): ValidationResult<AppState> {
  const collection = validateCollection(value)
  if (!collection.ok) return collection
  if (!isRecord(value) || !isSettings(value.settings)) return failure('تنظیمات معتبر نیست.')

  let activeSession: StudySession | null = null
  if (value.activeSession !== null) {
    if (!isStudySession(value.activeSession)) return failure('اطلاعات جلسهٔ نیمه‌تمام معتبر نیست.')
    const session = validateSessionLinks(value.activeSession, collection.value)
    if (!session.ok) return session
    activeSession = session.value
  }
  // Earlier version-1 saves did not have a final result yet.
  const lastSessionResult = value.lastSessionResult ?? null
  if (lastSessionResult !== null && (!isStudyResult(lastSessionResult) || activeSession !== null)) {
    return failure('نتیجهٔ ذخیره‌شدهٔ جلسه معتبر نیست.')
  }
  return { ok: true, value: { ...collection.value, settings: value.settings, activeSession, lastSessionResult } }
}

function parseJson<T>(text: string, validate: (value: unknown) => ValidationResult<T>): ValidationResult<T> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return failure('متن ورودی یک فایل JSON معتبر نیست.')
  }
  return validate(value)
}

export function parseCollectionJson(text: string): ValidationResult<CardCollection> {
  return parseJson(text, validateCollection)
}

export function parseAppStateJson(text: string): ValidationResult<AppState> {
  return parseJson(text, validateAppState)
}
