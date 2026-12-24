export default function AboutPage() {
  return (
    <section className="flex-1 px-6 py-14 bg-white">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">About</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">Built for the way local businesses actually work</h1>
          <p className="text-slate-600 leading-7">
            Denapawna is a simple digital khata and inventory app. It is designed for shop owners and small businesses who want a clear record of customer balances, stock, and daily transactions without complicated software.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
            <h2 className="text-base font-semibold text-slate-900">What we do</h2>
            <p className="text-sm leading-6 text-slate-600">
              We help you replace paper registers with a clean digital ledger. Track who owes what, record payments, manage inventory, and keep your business records organized.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
            <h2 className="text-base font-semibold text-slate-900">Why it matters</h2>
            <p className="text-sm leading-6 text-slate-600">
              When records are clear, decisions are easier. Denapawna focuses on speed, clarity, and reliability so you can spend less time on bookkeeping and more time running your business.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Our principles</h2>
          <ul className="space-y-2 text-sm leading-6 text-slate-600">
            <li><span className="font-medium text-slate-900">Simple first.</span> The app should feel easy from the first use.</li>
            <li><span className="font-medium text-slate-900">Your data matters.</span> Business records are sensitive, and we treat them with care.</li>
            <li><span className="font-medium text-slate-900">Built for daily use.</span> Fast entry, clear balances, and practical tools come before extras.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
