export default function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <span className="brand-mark" aria-hidden="true">ل</span>
        <span>جعبهٔ لایتنر</span>
      </header>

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
      </section>
    </main>
  )
}
