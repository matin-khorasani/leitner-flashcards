import type { AppState, ValidationResult } from './models'
import { isId } from './guards'
import { createFlashcard, validateCardText, validateDeckName } from './validation'

export type AppMutation = (state: AppState) => ValidationResult<AppState>
export type ApplyMutation = (change: AppMutation) => ValidationResult<AppState>

export function addDeck(state: AppState, id: string, name: string): ValidationResult<AppState> {
  if (!isId(id) || state.decks.some(deck => deck.id === id)) return { ok: false, error: 'شناسهٔ مجموعه معتبر یا یکتا نیست.' }
  const result = validateDeckName(name, state.decks)
  if (!result.ok) return result
  return { ok: true, value: { ...state, decks: [...state.decks, { id, name: result.value }] } }
}

export function renameDeck(state: AppState, id: string, name: string): ValidationResult<AppState> {
  if (!state.decks.some(deck => deck.id === id)) return { ok: false, error: 'مجموعه پیدا نشد.' }
  const result = validateDeckName(name, state.decks, id)
  if (!result.ok) return result
  return { ok: true, value: { ...state, decks: state.decks.map(deck => deck.id === id ? { ...deck, name: result.value } : deck) } }
}

export function deleteDeck(state: AppState, id: string): ValidationResult<AppState> {
  if (!state.decks.some(deck => deck.id === id)) return { ok: false, error: 'مجموعه پیدا نشد.' }
  return {
    ok: true,
    value: {
      ...state,
      decks: state.decks.filter(deck => deck.id !== id),
      cards: state.cards.filter(card => card.deckId !== id),
      activeSession: state.activeSession?.deckId === id ? null : state.activeSession,
    },
  }
}

export function addCard(
  state: AppState,
  input: { id: string; deckId: string; question: string; answer: string },
  now: number,
): ValidationResult<AppState> {
  if (state.cards.some(card => card.id === input.id)) return { ok: false, error: 'شناسهٔ کارت تکراری است.' }
  const result = createFlashcard(input, state.decks, now)
  if (!result.ok) return result
  return { ok: true, value: { ...state, cards: [...state.cards, result.value] } }
}

export function editCard(state: AppState, id: string, question: string, answer: string): ValidationResult<AppState> {
  if (state.cards.some(card => card.id === id && card.cloze)) return { ok: false, error: 'برای این کارت، متن جای خالی را ویرایش کنید.' }
  if (!state.cards.some(card => card.id === id)) return { ok: false, error: 'کارت پیدا نشد.' }
  const result = validateCardText(question, answer)
  if (!result.ok) return result
  return { ok: true, value: { ...state, cards: state.cards.map(card => card.id === id ? { ...card, ...result.value } : card) } }
}

export function deleteCard(state: AppState, id: string): ValidationResult<AppState> {
  if (!state.cards.some(card => card.id === id)) return { ok: false, error: 'کارت پیدا نشد.' }
  let session = state.activeSession
  if (session?.cardIds.includes(id)) {
    const currentId = session.cardIds[session.answers.length]
    const cardIds = session.cardIds.filter(cardId => cardId !== id)
    const answers = session.answers.filter(answer => answer.cardId !== id)
    session = answers.length === cardIds.length
      ? null
      : { ...session, cardIds, answers, phase: currentId === id ? 'question' : session.phase }
  }
  return { ok: true, value: { ...state, cards: state.cards.filter(card => card.id !== id), activeSession: session } }
}
