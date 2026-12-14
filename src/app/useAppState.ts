import { useRef, useState } from 'react'
import type { AppState, ValidationResult } from '../domain/models'
import type { AppMutation } from '../domain/operations'
import { createAppStorage } from '../storage/appStorage'
import type { LoadResult } from '../storage/appStorage'
import { createStudyHistory } from '../domain/studyHistory'
import type { HistoryDirection } from '../domain/studyHistory'

export function useAppState() {
  const [storage] = useState(() => createAppStorage())
  const [snapshot, setSnapshot] = useState<LoadResult>(() => storage.load())
  const current = useRef(snapshot)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [history] = useState(createStudyHistory)

  function publish(next: LoadResult) {
    current.current = next
    setSnapshot(next)
    setSaveError(null)
  }

  function accept(result: ValidationResult<AppState>) {
    if (!result.ok) {
      setSaveError(result.error)
      return false
    }
    publish({ status: 'ready', state: result.value })
    return true
  }

  function update(change: (state: AppState) => AppState) {
    return mutate(state => ({ ok: true, value: change(state) })).ok
  }

  function mutate(change: AppMutation, kind: 'change' | 'answer' | 'history' = 'change'): ValidationResult<AppState> {
    if (current.current.status !== 'ready') return { ok: false, error: 'ابتدا مشکل خواندن اطلاعات را برطرف کنید.' }
    const before = current.current.state
    const changed = change(structuredClone(before))
    if (!changed.ok) return changed
    // Saving is synchronous and outside React updaters; failures never advance UI state.
    const saved = storage.save(changed.value)
    if (saved.ok && kind !== 'history') history.observe(before, saved.value, kind === 'answer')
    accept(saved)
    return saved
  }

  function moveHistory(direction: HistoryDirection) {
    const result = mutate(state => history.prepare(state, direction), 'history')
    if (result.ok) history.commit(direction)
    return result
  }

  return {
    snapshot, saveError, update, mutate,
    applyAnswer: (change: AppMutation) => mutate(change, 'answer'),
    canUndo: history.canUndo, canRedo: history.canRedo, moveHistory,
    reload: () => { history.clear(); publish(storage.load()) },
    recover: () => { history.clear(); return accept(storage.recover()) },
  }
}
