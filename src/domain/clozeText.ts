import type { Flashcard, ValidationResult } from './models'

export interface ClozeText { parts: string[]; blanks: string[] }

export function parseCloze(text: string): ValidationResult<ClozeText> {
  const parts: string[] = []
  const blanks: string[] = []
  let cursor = 0
  let opening = -1
  for (const token of text.matchAll(/\[\[|\]\]/g)) {
    if (token[0] === '[[') {
      if (opening !== -1) return { ok: false, error: 'جای خالی تو‌در‌تو مجاز نیست.' }
      parts.push(text.slice(cursor, token.index))
      opening = token.index + 2
    } else {
      if (opening === -1) return { ok: false, error: 'علامت پایان جای خالی، شروع ندارد.' }
      const blank = text.slice(opening, token.index)
      if (!blank.trim()) return { ok: false, error: 'عبارت داخل جای خالی نباید خالی باشد.' }
      blanks.push(blank)
      cursor = token.index + 2
      opening = -1
    }
  }
  if (opening !== -1) return { ok: false, error: 'جای خالی بسته نشده است.' }
  if (!blanks.length) return { ok: false, error: 'حداقل یک عبارت را داخل [[...]] بنویسید.' }
  parts.push(text.slice(cursor))
  return { ok: true, value: { parts, blanks } }
}

export function renderCloze(parsed: ClozeText, hiddenIndex?: number): string {
  return parsed.parts.map((part, index) => part + (index < parsed.blanks.length
    ? index === hiddenIndex ? '[…]' : parsed.blanks[index]
    : '')).join('')
}

export function validClozeGroups(cards: readonly Flashcard[]): boolean {
  const groups = new Map<string, Flashcard[]>()
  for (const card of cards) {
    if (card.cloze) groups.set(card.cloze.noteId, [...(groups.get(card.cloze.noteId) ?? []), card])
  }
  for (const group of groups.values()) {
    const first = group[0]
    if (!first?.cloze) return false
    const parsed = parseCloze(first.cloze.text)
    if (!parsed.ok || group.length !== parsed.value.blanks.length) return false
    const indices = new Set<number>()
    for (const card of group) {
      const meta = card.cloze
      if (!meta || meta.text !== first.cloze.text || card.deckId !== first.deckId
        || meta.blankIndex >= group.length || indices.has(meta.blankIndex)
        || card.question !== renderCloze(parsed.value, meta.blankIndex)
        || card.answer !== renderCloze(parsed.value)) return false
      indices.add(meta.blankIndex)
    }
  }
  return true
}
