import { useAppState } from './useAppState'

export default function App() {
  const { snapshot, saveError, update, reload, recover } = useAppState()

  return (
    <main className="app-shell">
      <header className="app-header">
        <span className="brand-mark" aria-hidden="true">ل</span>
        <span>جعبهٔ لایتنر</span>
      </header>

      {(snapshot.status === 'blocked' || saveError) && (
        <section className="storage-notice" aria-label="وضعیت ذخیره‌سازی">
          <p role="alert">{saveError ?? (snapshot.status === 'blocked' ? snapshot.error : '')}</p>
          <div className="notice-actions">
            <button type="button" onClick={reload}>بارگذاری دوبارهٔ اطلاعات</button>
            {snapshot.status === 'blocked' && snapshot.recoverable && (
              <button type="button" onClick={() => {
                if (window.confirm('یک نسخه از اطلاعات قبلی نگه داشته شود و برنامه با اطلاعات خالی شروع کند؟')) recover()
              }}>نگهداری نسخهٔ قبلی و شروع دوباره</button>
            )}
          </div>
        </section>
      )}

      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">هر روز، کمی ماندگارتر</p>
        <h1 id="welcome-title">جایی برای مرور آموخته‌ها</h1>
        <p className="description">
          مطالب درسی را به فلش‌کارت تبدیل کنید و با مرور در زمان مناسب،
          آن‌ها را بهتر به خاطر بسپارید.
        </p>
        <p className="status-note">
          برنامه در حال ساخت است. امکان ایجاد مجموعه و مرور کارت‌ها در مراحل بعد اضافه می‌شود.
        </p>
        <section className="settings-panel" aria-labelledby="settings-title">
          <h2 id="settings-title">تنظیمات مرور</h2>
          <label className="setting-option">
            <input
              type="checkbox"
              checked={snapshot.state.settings.reviewUnit === 'minutes'}
              disabled={snapshot.status !== 'ready'}
              onChange={event => {
                const reviewUnit = event.target.checked ? 'minutes' : 'days'
                update(state => ({ ...state, settings: { ...state.settings, reviewUnit } }))
              }}
            />
            حالت آزمایشی: فاصلهٔ مرور بر حسب دقیقه
          </label>
          <p className="settings-hint">در حالت عادی فاصله‌ها بر حسب روز هستند. تغییر این گزینه، زمان مرور ثبت‌شدهٔ کارت‌های قبلی را تغییر نمی‌دهد.</p>
        </section>
      </section>
    </main>
  )
}
