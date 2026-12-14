import type { AppState, ValidationResult } from './models'

type Entry = { before: AppState; after: AppState }
export type HistoryDirection = 'undo' | 'redo'

// Revealing the current answer does not invalidate the preceding review.
function signature(state: AppState): string {
  return JSON.stringify({ ...state, activeSession: state.activeSession
    ? { ...state.activeSession, phase: 'question' } : null })
}

export function createStudyHistory() {
  let past: Entry[] = []
  let future: Entry[] = []
  function clear() { past = []; future = [] }
  return {
    clear,
    get canUndo() { return past.length > 0 },
    get canRedo() { return future.length > 0 },
    observe(before: AppState, after: AppState, answer: boolean) {
      if (before.activeSession?.mode !== 'normal' || after.activeSession?.id !== before.activeSession.id) {
        clear(); return
      }
      if (answer) {
        past.push({ before: structuredClone(before), after: structuredClone(after) })
        future = []
      } else if (signature(before) !== signature(after)) clear()
    },
    prepare(state: AppState, direction: HistoryDirection): ValidationResult<AppState> {
      const entry = (direction === 'undo' ? past : future).at(-1)
      const expected = direction === 'undo' ? entry?.after : entry?.before
      if (!entry || !expected || state.activeSession?.mode !== 'normal' || signature(state) !== signature(expected)) {
        return { ok: false, error: 'پاسخی برای بازگردانی یا اعمال دوباره در این جلسه وجود ندارد.' }
      }
      return { ok: true, value: structuredClone(direction === 'undo' ? entry.before : entry.after) }
    },
    commit(direction: HistoryDirection) {
      const source = direction === 'undo' ? past : future
      const target = direction === 'undo' ? future : past
      const entry = source.pop()
      if (entry) target.push(entry)
    },
  }
}
