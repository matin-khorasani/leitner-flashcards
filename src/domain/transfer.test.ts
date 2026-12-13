import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createInitialState } from './models'
import { exportCollection, prepareImport, replaceCollection } from './transfer'
import { createAppStorage, STORAGE_KEY } from '../storage/appStorage'
import { validateAppState } from './validation'

const validFile = readFileSync(new URL('../../examples/collection-valid.json', import.meta.url), 'utf8')
const invalidFile = readFileSync(new URL('../../examples/collection-invalid.json', import.meta.url), 'utf8')

function collection() {
  const result = prepareImport(validFile)
  if (!result.ok) throw new Error(result.error)
  return result.value
}
function original() {
  const state = { ...createInitialState(), ...collection() }
  state.settings.reviewUnit = 'minutes'
  state.activeSession = {
    id: 'session', deckId: 'example-web', mode: 'normal', phase: 'question', startedAt: 1000,
    cardIds: ['example-html'], answers: [],
  }
  return state
}

it('round-trips the documented example and preserves review progress', () => {
  const input = collection()
  const card = input.cards[0]
  if (!card) throw new Error('Missing fixture')
  card.box = 5; card.nextReviewAt = 1_900_000_000_000
  const exported = exportCollection({ ...original(), ...input })
  expect(exported.ok).toBe(true)
  if (!exported.ok) return
  expect(prepareImport(exported.value)).toEqual({ ok: true, value: input })
  expect(exported.value).not.toContain('activeSession')
  expect(exported.value).not.toContain('reviewUnit')
  expect(exported.value).not.toContain('lastSessionResult')
})

it('accepts UTF-8 BOM and exports empty collections', () => {
  expect(prepareImport('\uFEFF' + validFile).ok).toBe(true)
  const exported = exportCollection(createInitialState())
  if (!exported.ok) throw new Error(exported.error)
  expect(prepareImport(exported.value)).toEqual({ ok: true, value: { schemaVersion: 1, decks: [], cards: [] } })
})

it.each(['{', '', 'null', '[]', '{}', '{"schemaVersion":2,"decks":[],"cards":[]}', invalidFile])(
  'rejects malformed, unsupported or orphaned input without mutating existing data: %s', text => {
    const state = original()
    const before = JSON.stringify(state)
    expect(prepareImport(text).ok).toBe(false)
    expect(JSON.stringify(state)).toBe(before)
  },
)

it('rejects duplicate IDs, names, invalid boxes and incomplete cards', () => {
  const input = collection()
  const invalid = [
    { ...input, decks: [...input.decks, ...input.decks] },
    { ...input, decks: [...input.decks, { id: 'another', name: input.decks[0]?.name }] },
    { ...input, cards: [...input.cards, ...input.cards] },
    { ...input, cards: input.cards.map(card => ({ ...card, box: 6 })) },
    { ...input, cards: input.cards.map(card => ({ ...card, question: ' ' })) },
    { ...input, cards: input.cards.map(card => ({ ...card, nextReviewAt: 'tomorrow' })) },
  ]
  for (const data of invalid) {
    expect(prepareImport(JSON.stringify(data)).ok).toBe(false)
    expect(replaceCollection(original(), data).ok).toBe(false)
    expect(exportCollection(data).ok).toBe(false)
  }
})

it('previews without changes and replaces all cards while retaining settings and clearing sessions', () => {
  const state = original()
  const before = JSON.stringify(state)
  const incoming = collection()
  incoming.decks[0] = { id: 'new', name: 'جدید' }
  incoming.cards = incoming.cards.map(card => ({ ...card, id: 'new-card', deckId: 'new' }))
  const text = JSON.stringify(incoming)
  expect(prepareImport(text).ok).toBe(true)
  expect(JSON.stringify(state)).toBe(before)
  const result = replaceCollection(state, incoming)
  if (!result.ok) throw new Error(result.error)
  expect(validateAppState(result.value).ok).toBe(true)
  expect(result.value.decks).toEqual(incoming.decks)
  expect(result.value.cards).toEqual(incoming.cards)
  expect(result.value.settings).toEqual(state.settings)
  expect(result.value.activeSession).toBeNull()
  expect(result.value.lastSessionResult).toBeNull()
  incoming.cards.length = 0
  expect(result.value.cards).toHaveLength(1)
  expect(JSON.stringify(state)).toBe(before)
})

it('copies only supported fields when exchanging a file', () => {
  const input = collection()
  const data = { ...input, decks: input.decks.map(deck => ({ ...deck, extra: 'ignored' })), unknown: 'ignored' }
  expect(prepareImport(JSON.stringify(data))).toEqual({ ok: true, value: input })
})

it('rejects an invalid import before storage and commits a valid one in a single write', () => {
  let text: string | null = JSON.stringify(original())
  let blocked = true
  let writes = 0
  const port = {
    getItem: () => text,
    setItem: (key: string, value: string) => {
      expect(key).toBe(STORAGE_KEY)
      if (blocked) throw new Error('QuotaExceededError')
      text = value; writes++
    },
  }
  const storage = createAppStorage(() => port)
  const loaded = storage.load()
  const before = text
  expect(replaceCollection(loaded.state, { schemaVersion: 1 }).ok).toBe(false)
  expect(text).toBe(before)
  const next = replaceCollection(loaded.state, { schemaVersion: 1, decks: [], cards: [] })
  if (!next.ok) throw new Error(next.error)
  expect(storage.save(next.value).ok).toBe(false)
  expect(text).toBe(before)
  blocked = false
  expect(storage.save(next.value).ok).toBe(true)
  expect(writes).toBe(1)
  expect(createAppStorage(() => port).load().state).toEqual(next.value)
})
