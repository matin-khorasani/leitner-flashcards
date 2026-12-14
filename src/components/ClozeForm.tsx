import { useState } from 'react'
import type { Flashcard } from '../domain/models'
import type { ApplyMutation } from '../domain/operations'
import { saveCloze } from '../domain/cloze'
import { parseCloze, renderCloze } from '../domain/clozeText'

export function ClozeForm({ card, deckId, apply, onDone }: {
  card: Flashcard | null; deckId: string; apply: ApplyMutation; onDone: () => void
}) {
  const [text, setText] = useState(card?.cloze?.text ?? '')
  const [error, setError] = useState('')
  const preview = parseCloze(text)
  return <form className="editor card-editor" noValidate onSubmit={event => {
    event.preventDefault()
    const result = apply(state => saveCloze(state, {
      deckId, noteId: card?.cloze?.noteId ?? crypto.randomUUID(), text, editing: Boolean(card),
    }, Date.now(), () => crypto.randomUUID()))
    if (!result.ok) { setError(result.error); return }
    setText(''); setError(''); onDone()
  }}>
    <h2>{card ? 'ویرایش متن جای خالی' : 'متن جای خالی جدید'}</h2>
    <label htmlFor="cloze-text">متن اصلی<textarea id="cloze-text" dir="auto" rows={4} required
      value={text} onChange={event => setText(event.target.value)} autoFocus={Boolean(card)}
      aria-describedby={`cloze-help${error ? ' cloze-error' : ''}`} /></label>
    <p id="cloze-help">عبارت‌ها را مانند «پایتخت [[ایران]]، [[تهران]] است.» مشخص کنید. هر جای خالی یک کارت مستقل دارد. سابقهٔ عبارت‌های بدون تغییر حفظ می‌شود؛ عبارت‌های تکراری به ترتیب وقوع تطبیق می‌یابند.</p>
    {preview.ok && <div className="cloze-preview">
      <h3>پیش‌نمایش {preview.value.blanks.length.toLocaleString('fa-IR')} کارت</h3>
      <ol>{preview.value.blanks.map((_, index) => <li key={index} dir="auto">{renderCloze(preview.value, index)}</li>)}</ol>
    </div>}
    {error && <p id="cloze-error" role="alert" className="form-error">{error}</p>}
    <div className="tile-actions">
      <button className="primary" type="submit">{card ? 'ذخیرهٔ متن و کارت‌ها' : 'ساخت کارت‌های جای خالی'}</button>
      {card && <button type="button" onClick={onDone}>انصراف</button>}
    </div>
  </form>
}
