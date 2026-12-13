import type { AppState } from '../domain/models'

export function SettingsPage({ state, update }: { state: AppState; update: (change: (state: AppState) => AppState) => boolean }) {
  return (
    <section aria-labelledby="settings-title">
      <h1 id="settings-title">تنظیمات</h1>
      <div className="editor">
        <h2>فاصلهٔ مرور کارت‌ها</h2>
        <label className="setting-option">
          <input type="checkbox" aria-describedby="review-unit-hint"
            checked={state.settings.reviewUnit === 'minutes'}
            onChange={event => {
              const reviewUnit = event.target.checked ? 'minutes' : 'days'
              update(current => ({ ...current, settings: { ...current.settings, reviewUnit } }))
            }} />
          حالت آزمایشی: فاصلهٔ مرور بر حسب دقیقه
        </label>
        <p id="review-unit-hint" className="settings-hint">در حالت عادی فاصله‌ها بر حسب روز هستند. تغییر این گزینه، زمان مرور ثبت‌شدهٔ کارت‌های قبلی را تغییر نمی‌دهد و برای پاسخ‌های بعدی اعمال می‌شود.</p>
        <p>واحد فعلی: <strong>{state.settings.reviewUnit === 'minutes' ? 'دقیقه' : 'روز'}</strong></p>
      </div>
    </section>
  )
}
