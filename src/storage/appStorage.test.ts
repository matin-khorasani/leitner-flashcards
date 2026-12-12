import { describe, expect, it } from 'vitest'
import { createInitialState } from '../domain/models'
import type { AppState } from '../domain/models'
import { createAppStorage, RECOVERY_PREFIX, STORAGE_KEY } from './appStorage'
import type { StoragePort } from './appStorage'

class MemoryStorage implements StoragePort {
  values = new Map<string, string>()
  denyRead = false
  denyWrite = false
  denyMainWrite = false
  writes = 0
  getItem(key: string) {
    if (this.denyRead) throw new Error('SecurityError')
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.denyWrite || (this.denyMainWrite && key === STORAGE_KEY)) throw new Error('QuotaExceededError')
    this.values.set(key, value)
    this.writes++
  }
}

function populatedState(): AppState {
  return {
    ...createInitialState(),
    decks: [{ id: 'deck', name: 'وب' }],
    cards: [
      { id: 'one', deckId: 'deck', question: 'اول', answer: 'پاسخ', box: 2, nextReviewAt: 2000 },
      { id: 'two', deckId: 'deck', question: 'دوم', answer: 'پاسخ', box: 1, nextReviewAt: 1000 },
    ],
    settings: { reviewUnit: 'minutes' },
    activeSession: {
      id: 'session', deckId: 'deck', mode: 'timed', phase: 'answer', startedAt: 1000,
      cardIds: ['one', 'two'],
      answers: [{ cardId: 'one', correct: true, previousBox: 1, newBox: 2, answeredAt: 1100, timedOut: false }],
    },
  }
}

describe('loading and persistence', () => {
  it('starts empty without writing during load, including repeated loads', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    expect(storage.load()).toEqual({ status: 'ready', state: createInitialState() })
    storage.load()
    expect(port.writes).toBe(0)
  })

  it('persists all data in one write and resumes the same card with previous answers', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    storage.load()
    const state = populatedState()
    expect(storage.save(state)).toEqual({ ok: true, value: state })
    expect(port.writes).toBe(1)
    const loaded = createAppStorage(() => port).load()
    expect(loaded).toEqual({ status: 'ready', state })
    const session = loaded.state.activeSession
    expect(session?.cardIds[session.answers.length]).toBe('two')
    expect(session?.phase).toBe('answer')
    expect(session?.answers).toHaveLength(1)
  })

  it('preserves edits and deletions after a new repository is created', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    storage.load()
    storage.save(populatedState())
    const changed = { ...populatedState(), activeSession: null, cards: [] }
    changed.decks = [{ id: 'deck', name: 'نام جدید' }]
    expect(storage.save(changed).ok).toBe(true)
    expect(createAppStorage(() => port).load().state).toEqual(changed)
    storage.save(createInitialState())
    expect(createAppStorage(() => port).load().state).toEqual(createInitialState())
  })

  it('validates writes and does not keep a shared mutable object', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    storage.load()
    const state = populatedState()
    storage.save(state)
    const before = port.getItem(STORAGE_KEY)
    state.decks[0] = { id: 'deck', name: 'تغییر ذخیره‌نشده' }
    expect(port.getItem(STORAGE_KEY)).toBe(before)
    expect(storage.save({ ...state, settings: null }).ok).toBe(false)
    expect(port.getItem(STORAGE_KEY)).toBe(before)
  })

  it('refuses writes before loading and detects changes by another tab', () => {
    const port = new MemoryStorage()
    const first = createAppStorage(() => port)
    const second = createAppStorage(() => port)
    expect(first.save(createInitialState()).ok).toBe(false)
    first.load()
    second.load()
    first.save(populatedState())
    expect(second.save(createInitialState()).ok).toBe(false)
    expect(first.load().state).toEqual(populatedState())
    second.load()
    expect(second.save(createInitialState()).ok).toBe(true)
  })
})

describe('invalid stored data and explicit recovery', () => {
  it.each(['', '{', 'null', '[]', '{}', '{"schemaVersion":999}', JSON.stringify({ ...populatedState(), cards: [{}] })])(
    'blocks automatic writes without changing corrupt data: %s', raw => {
      const port = new MemoryStorage()
      port.values.set(STORAGE_KEY, raw)
      const storage = createAppStorage(() => port)
      expect(storage.load()).toMatchObject({ status: 'blocked', recoverable: true })
      expect(storage.save(createInitialState()).ok).toBe(false)
      expect(port.getItem(STORAGE_KEY)).toBe(raw)
      expect(port.writes).toBe(0)
    },
  )

  it('backs up the exact original data before starting fresh and preserves unrelated keys', () => {
    const port = new MemoryStorage()
    port.values.set(STORAGE_KEY, '{broken')
    port.values.set('other-app', 'keep')
    const storage = createAppStorage(() => port)
    storage.load()
    expect(storage.recover()).toEqual({ ok: true, value: createInitialState() })
    const backups = [...port.values].filter(([key]) => key.startsWith(RECOVERY_PREFIX))
    expect(backups).toHaveLength(1)
    expect(backups[0]?.[1]).toBe('{broken')
    expect(port.getItem('other-app')).toBe('keep')
    expect(storage.load().status).toBe('ready')
    expect(storage.save(populatedState()).ok).toBe(true)
  })

  it('never resets valid, missing, unread or externally repaired data', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    expect(storage.recover().ok).toBe(false)
    storage.load()
    expect(storage.recover().ok).toBe(false)
    storage.save(populatedState())
    expect(storage.recover().ok).toBe(false)
    port.values.set(STORAGE_KEY, '{')
    storage.load()
    port.values.set(STORAGE_KEY, JSON.stringify(populatedState()))
    expect(storage.recover().ok).toBe(false)
    expect(storage.load().state).toEqual(populatedState())
  })
})

describe('browser access and quota failures', () => {
  it('catches a throwing localStorage getter', () => {
    const storage = createAppStorage(() => { throw new Error('SecurityError') })
    expect(storage.load()).toMatchObject({ status: 'blocked', recoverable: false })
    expect(storage.save(createInitialState()).ok).toBe(false)
  })

  it('supports retry after read and write failures without reporting false success', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    port.denyRead = true
    expect(storage.load().status).toBe('blocked')
    port.denyRead = false
    storage.load()
    storage.save(populatedState())
    const before = port.getItem(STORAGE_KEY)
    port.denyWrite = true
    expect(storage.save(createInitialState()).ok).toBe(false)
    expect(port.getItem(STORAGE_KEY)).toBe(before)
    port.denyWrite = false
    expect(storage.save(createInitialState()).ok).toBe(true)
  })

  it('retains the original when backup or reset writes fail', () => {
    const port = new MemoryStorage()
    port.values.set(STORAGE_KEY, '{')
    const storage = createAppStorage(() => port)
    storage.load()
    port.denyWrite = true
    expect(storage.recover().ok).toBe(false)
    expect(port.getItem(STORAGE_KEY)).toBe('{')
    expect(port.writes).toBe(0)
    port.denyWrite = false
    port.denyMainWrite = true
    expect(storage.recover().ok).toBe(false)
    expect(port.getItem(STORAGE_KEY)).toBe('{')
    expect(port.writes).toBe(1)
    port.denyMainWrite = false
    expect(storage.recover().ok).toBe(true)
  })

  it('handles serialization failure without changing the saved state', () => {
    const port = new MemoryStorage()
    const storage = createAppStorage(() => port)
    storage.load()
    storage.save(populatedState())
    const before = port.getItem(STORAGE_KEY)
    const state = populatedState()
    Object.defineProperty(state.settings, 'extra', { enumerable: true, value: state.settings })
    expect(storage.save(state).ok).toBe(false)
    expect(port.getItem(STORAGE_KEY)).toBe(before)
  })
})
