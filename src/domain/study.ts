import type { AppState, StudyResult, StudySession, ValidationResult } from './models'
import { isId, isTimestamp } from './guards'
import { getDueCards, reviewCard } from './leitner'

export function startSession(state: AppState, deckId: string, id: string, now: number, mode: StudySession['mode'] = 'normal'): ValidationResult<AppState> {
  if (mode !== 'normal' && mode !== 'timed') return { ok: false, error: 'حالت جلسه معتبر نیست.' }
  if (state.activeSession) return { ok: false, error: 'ابتدا جلسهٔ نیمه‌تمام را ادامه دهید یا پایان دهید.' }
  if (!isId(id) || !isTimestamp(now)) return { ok: false, error: 'شناسه یا زمان شروع جلسه معتبر نیست.' }
  if (!state.decks.some(deck => deck.id === deckId)) return { ok: false, error: 'مجموعه پیدا نشد.' }
  const cards = getDueCards(state.cards, deckId, now)
  if (!cards.length) return { ok: false, error: 'این مجموعه کارت آمادهٔ مرور ندارد.' }
  return {
    ok: true,
    value: {
      ...state, lastSessionResult: null,
      activeSession: { id, deckId, mode, phase: 'question', startedAt: now, cardIds: cards.map(card => card.id), answers: [] },
    },
  }
}

function currentSession(state: AppState, sessionId: string, cardId: string): ValidationResult<StudySession> {
  const session = state.activeSession
  if (!session || session.id !== sessionId || session.cardIds[session.answers.length] !== cardId) {
    return { ok: false, error: 'این کارت دیگر کارت فعلی جلسه نیست.' }
  }
  return { ok: true, value: session }
}

export function revealAnswer(state: AppState, sessionId: string, cardId: string): ValidationResult<AppState> {
  const result = currentSession(state, sessionId, cardId)
  if (!result.ok) return result
  return { ok: true, value: { ...state, activeSession: { ...result.value, phase: 'answer' } } }
}

function makeResult(state: AppState, session: StudySession, now: number, reason: StudyResult['reason']): StudyResult {
  return {
    sessionId: session.id,
    deckName: state.decks.find(deck => deck.id === session.deckId)?.name ?? 'مجموعه',
    mode: session.mode, reason, startedAt: session.startedAt, endedAt: now,
    total: session.cardIds.length,
    correct: session.answers.filter(answer => answer.correct).length,
    incorrect: session.answers.filter(answer => !answer.correct).length,
    changed: session.answers.filter(answer => answer.previousBox !== answer.newBox).length,
    timedOut: session.answers.filter(answer => answer.timedOut).length,
  }
}

function validAnswerTime(session: StudySession, now: number): boolean {
  return isTimestamp(now) && now >= (session.answers.at(-1)?.answeredAt ?? session.startedAt)
}

export function submitAnswer(
  state: AppState, sessionId: string, cardId: string, correct: boolean, now: number, timedOut = false,
): ValidationResult<AppState> {
  const current = currentSession(state, sessionId, cardId)
  if (!current.ok) return current
  const session = current.value
  if (timedOut && (session.mode !== 'timed' || correct)) return { ok: false, error: 'پایان زمان فقط پاسخ غلط در جلسهٔ زمان‌دار است.' }
  if (!timedOut && session.phase !== 'answer') return { ok: false, error: 'ابتدا پاسخ کارت را ببینید.' }
  if (!validAnswerTime(session, now)) return { ok: false, error: 'زمان ثبت پاسخ معتبر نیست.' }
  const card = state.cards.find(item => item.id === cardId)
  if (!card) return { ok: false, error: 'کارت پیدا نشد.' }
  const reviewed = reviewCard(card, correct, state.settings, now)
  if (!reviewed.ok) return reviewed
  const nextSession: StudySession = {
    ...session, phase: 'question',
    answers: [...session.answers, {
      cardId, correct, previousBox: card.box, newBox: reviewed.value.box, answeredAt: now, timedOut,
    }],
  }
  const finished = nextSession.answers.length === nextSession.cardIds.length
  return {
    ok: true,
    value: {
      ...state,
      cards: state.cards.map(item => item.id === cardId ? reviewed.value : item),
      activeSession: finished ? null : nextSession,
      lastSessionResult: finished ? makeResult(state, nextSession, now, 'completed') : null,
    },
  }
}

export function finishSession(state: AppState, sessionId: string, now: number): ValidationResult<AppState> {
  const session = state.activeSession
  if (!session || session.id !== sessionId) return { ok: false, error: 'جلسهٔ مورد نظر فعال نیست.' }
  if (!validAnswerTime(session, now)) return { ok: false, error: 'زمان پایان جلسه معتبر نیست.' }
  return { ok: true, value: { ...state, activeSession: null, lastSessionResult: makeResult(state, session, now, 'stopped') } }
}
