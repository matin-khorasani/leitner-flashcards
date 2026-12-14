import type { AppState, Flashcard, ValidationResult } from './models'
import { isId, isTimestamp } from './guards'
import { parseCloze, renderCloze } from './clozeText'
import { deleteCard } from './operations'

export function deleteCloze(state: AppState, noteId: string): ValidationResult<AppState> {
  const cards = state.cards.filter(card => card.cloze?.noteId === noteId)
  if (!cards.length) return { ok: false, error: 'متن جای خالی پیدا نشد.' }
  let next = state
  for (const card of cards) {
    const result = deleteCard(next, card.id)
    if (!result.ok) return result
    next = result.value
  }
  return { ok: true, value: next }
}

export function saveCloze(
  state: AppState, input: { deckId: string; noteId: string; text: string; editing: boolean },
  now: number, makeId: () => string,
): ValidationResult<AppState> {
  const { deckId, noteId, text, editing } = input
  if (!isId(noteId) || !isTimestamp(now) || !state.decks.some(deck => deck.id === deckId)) {
    return { ok: false, error: 'مجموعه، شناسه یا زمان معتبر نیست.' }
  }
  const old = state.cards.filter(card => card.cloze?.noteId === noteId)
  if (editing !== (old.length > 0) || old.some(card => card.deckId !== deckId)) {
    return { ok: false, error: 'متن جای خالی پیدا نشد یا شناسهٔ آن تکراری است.' }
  }
  const parsed = parseCloze(text)
  if (!parsed.ok) return parsed
  const matches = new Map<string, Flashcard[]>()
  for (const card of [...old].sort((a, b) => (a.cloze?.blankIndex ?? 0) - (b.cloze?.blankIndex ?? 0))) {
    if (!card.cloze) continue
    const previous = parseCloze(card.cloze.text)
    const blank = previous.ok ? previous.value.blanks[card.cloze.blankIndex] : undefined
    if (blank === undefined) return { ok: false, error: 'متن قبلی معتبر نیست.' }
    matches.set(blank, [...(matches.get(blank) ?? []), card])
  }
  const ids = new Set(state.cards.map(card => card.id))
  const cards: Flashcard[] = []
  for (const [blankIndex, blank] of parsed.value.blanks.entries()) {
    const previous = matches.get(blank)?.shift()
    const id = previous?.id ?? makeId()
    if (!previous && (!isId(id) || ids.has(id))) return { ok: false, error: 'شناسهٔ کارت معتبر یا یکتا نیست.' }
    ids.add(id)
    cards.push({ id, deckId, question: renderCloze(parsed.value, blankIndex), answer: renderCloze(parsed.value),
      box: previous?.box ?? 1, nextReviewAt: previous?.nextReviewAt ?? now,
      cloze: { noteId, text, blankIndex } })
  }
  let next = state
  for (const removed of old.filter(card => !cards.some(item => item.id === card.id))) {
    const result = deleteCard(next, removed.id)
    if (!result.ok) return result
    next = result.value
  }
  return { ok: true, value: { ...next, cards: [...next.cards.filter(card => card.cloze?.noteId !== noteId), ...cards] } }
}
