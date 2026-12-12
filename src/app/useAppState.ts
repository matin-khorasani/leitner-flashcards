import { useRef, useState } from 'react'
import type { AppState, ValidationResult } from '../domain/models'
import type { AppMutation } from '../domain/operations'
import { createAppStorage } from '../storage/appStorage'
import type { LoadResult } from '../storage/appStorage'

export function useAppState() {
  const [storage] = useState(() => createAppStorage())
  const [snapshot, setSnapshot] = useState<LoadResult>(() => storage.load())
  const current = useRef(snapshot)
  const [saveError, setSaveError] = useState<string | null>(null)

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

  function mutate(change: AppMutation): ValidationResult<AppState> {
    if (current.current.status !== 'ready') return { ok: false, error: 'ابتدا مشکل خواندن اطلاعات را برطرف کنید.' }
    const changed = change(structuredClone(current.current.state))
    if (!changed.ok) return changed
    // Saving is synchronous and outside React updaters; failures never advance UI state.
    const saved = storage.save(changed.value)
    accept(saved)
    return saved
  }

  return {
    snapshot, saveError, update, mutate,
    reload: () => publish(storage.load()),
    recover: () => accept(storage.recover()),
  }
}
