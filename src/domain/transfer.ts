import type { AppState, CardCollection, ValidationResult } from './models'
import { parseCollectionJson, validateCollection } from './validation'

// Copy only the supported collection fields. Settings and sessions are not exchanged.
function copyCollection(collection: CardCollection): CardCollection {
  return {
    schemaVersion: 1,
    decks: collection.decks.map(({ id, name }) => ({ id, name })),
    cards: collection.cards.map(({ id, deckId, question, answer, box, nextReviewAt, cloze }) => (
      { id, deckId, question, answer, box, nextReviewAt,
        ...(cloze ? { cloze: { noteId: cloze.noteId, text: cloze.text, blankIndex: cloze.blankIndex } } : {}) }
    )),
  }
}

export function exportCollection(value: unknown): ValidationResult<string> {
  const result = validateCollection(value)
  if (!result.ok) return result
  return { ok: true, value: JSON.stringify(copyCollection(result.value), null, 2) }
}

export function prepareImport(text: string): ValidationResult<CardCollection> {
  // Some editors add a UTF-8 byte-order mark at the beginning of a JSON file.
  const result = parseCollectionJson(text.replace(/^\uFEFF/, ''))
  if (!result.ok) return result
  return { ok: true, value: copyCollection(result.value) }
}

export function replaceCollection(state: AppState, value: unknown): ValidationResult<AppState> {
  const result = validateCollection(value)
  if (!result.ok) return result
  return {
    ok: true,
    value: { ...state, ...copyCollection(result.value), activeSession: null, lastSessionResult: null },
  }
}
