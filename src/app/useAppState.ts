import { useRef, useState } from 'react'
import type { AppState, ValidationResult } from '../domain/models'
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
    if (current.current.status !== 'ready') return false
    // Saving happens in the event handler, not in an effect or React state updater.
    // A failed write does not advance the visible application state.
    return accept(storage.save(change(structuredClone(current.current.state))))
  }

  return {
    snapshot, saveError, update,
    reload: () => publish(storage.load()),
    recover: () => accept(storage.recover()),
  }
}
