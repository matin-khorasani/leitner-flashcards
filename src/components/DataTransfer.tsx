import { useEffect, useRef, useState } from 'react'
import type { AppState, CardCollection } from '../domain/models'
import type { ApplyMutation } from '../domain/operations'
import { exportCollection, prepareImport, replaceCollection } from '../domain/transfer'
import { downloadJson } from '../storage/downloadJson'

export function DataTransfer({ state, apply }: { state: AppState; apply: ApplyMutation }) {
  const [preview, setPreview] = useState<{ name: string; collection: CardCollection } | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const requestId = useRef(0)
  useEffect(() => () => { requestId.current++ }, [])

  async function readFile(file: File) {
    const request = ++requestId.current
    setPreview(null); setError(''); setMessage(''); setReading(true)
    try {
      const text = await file.text()
      if (request !== requestId.current) return
      const result = prepareImport(text)
      if (!result.ok) { setError(result.error); return }
      setPreview({ name: file.name, collection: result.value })
    } catch {
      if (request === requestId.current) setError('خواندن فایل ممکن نشد. دوباره فایل را انتخاب کنید.')
    } finally {
      if (request === requestId.current) setReading(false)
    }
  }

  return (
    <section aria-labelledby="transfer-title">
      <h1 id="transfer-title">ورود و خروج اطلاعات</h1>
      <p className="description">مجموعه‌ها و کارت‌ها را در یک فایل نگه دارید یا از فایل دوباره وارد کنید.</p>
      <section className="editor" aria-labelledby="export-title">
        <h2 id="export-title">خروجی گرفتن</h2>
        <p>{state.decks.length.toLocaleString('fa-IR')} مجموعه و {state.cards.length.toLocaleString('fa-IR')} کارت، همراه با جعبه و زمان مرورشان، در فایل قرار می‌گیرند.</p>
        <p className="settings-hint">تنظیمات و جلسات مطالعه در فایل خروجی نیستند. خروجی شامل همهٔ کارت‌هاست و به جست‌وجو و فیلتر وابسته نیست.</p>
        <button type="button" className="primary" onClick={() => {
          setError(''); setMessage('')
          const result = exportCollection(state)
          if (!result.ok) { setError(result.error); return }
          try { downloadJson(result.value); setMessage('درخواست دانلود فایل ارسال شد.') }
          catch { setError('آماده‌سازی دانلود ممکن نشد. دوباره تلاش کنید.') }
        }}>دریافت فایل JSON</button>
      </section>
      <section className="editor" aria-labelledby="import-title" aria-busy={reading}>
        <h2 id="import-title">ورود از فایل</h2>
        <p>پس از بررسی فایل و تأیید شما، مجموعه‌ها و کارت‌های فایل جایگزین تمام مجموعه‌ها و کارت‌های فعلی می‌شوند. جلسهٔ نیمه‌تمام و نتیجهٔ قبلی پاک می‌شوند؛ تنظیمات مرور حفظ می‌شوند.</p>
        <label htmlFor="import-file">انتخاب فایل JSON</label>
        <input id="import-file" type="file" accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void readFile(file)
        }} />
        {reading && <p role="status">در حال خواندن و بررسی فایل…</p>}
        {preview && <div className="import-preview">
          <h3>بررسی پیش از ورود</h3>
          <p>فایل: <bdi>{preview.name}</bdi></p>
          <p>{preview.collection.decks.length.toLocaleString('fa-IR')} مجموعه و {preview.collection.cards.length.toLocaleString('fa-IR')} کارت جایگزین {state.decks.length.toLocaleString('fa-IR')} مجموعه و {state.cards.length.toLocaleString('fa-IR')} کارت فعلی می‌شوند.</p>
          {preview.collection.decks.length === 0 && <p>این فایل مجموعه‌ای ندارد؛ با تأیید، همهٔ مجموعه‌ها و کارت‌های فعلی حذف می‌شوند.</p>}
          {state.activeSession && <p>جلسهٔ نیمه‌تمام فعلی نیز حذف خواهد شد.</p>}
          <div className="tile-actions">
            <button type="button" className="primary" onClick={() => {
              const result = apply(current => replaceCollection(current, preview.collection))
              if (!result.ok) { setError(result.error); setMessage(''); return }
              setPreview(null); setError(''); setMessage('مجموعه‌ها و کارت‌های فایل وارد و ذخیره شدند.')
            }}>تأیید و جایگزینی اطلاعات</button>
            <button type="button" onClick={() => { requestId.current++; setPreview(null); setError(''); setMessage('ورود فایل لغو شد؛ اطلاعات تغییر نکردند.') }}>انصراف</button>
          </div>
        </div>}
      </section>
      {error && <p role="alert" className="form-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
