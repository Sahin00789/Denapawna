export default function PrivacyPage() {
  return (
    <section className="flex-1 px-6 py-14 bg-white">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Privacy</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">Privacy Policy</h1>
          <p className="text-sm text-slate-500">Last updated: December 23, 2026</p>
          <p className="text-slate-600 leading-7">
            This Privacy Policy explains how Denapawna handles information when you use the app.
          </p>
        </div>

        <div className="space-y-6 text-sm leading-7 text-slate-600">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">1. Information you provide</h2>
            <p>
              When you use Denapawna, you may enter business records such as customer names, balances, transactions, notes, and inventory details. You control the information you add to the app.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">2. Account information</h2>
            <p>
              If you sign in with Google, we receive basic account information needed for authentication (such as your name, email address, and profile image) through our authentication provider.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">3. How information is used</h2>
            <p>
              We use information to provide the app&apos;s core features, authenticate your account, sync your data across devices, and keep the service reliable and secure.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">4. Storage and security</h2>
            <p>
              Denapawna uses Supabase and Google sign-in to support authentication and cloud sync. We take reasonable measures to protect your data, but no method of storage or transmission is completely secure.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">5. Data sharing</h2>
            <p>
              We do not sell your personal information. Data is shared only with service providers required to operate the app (such as authentication and database services) or when required by law.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">6. Your choices</h2>
            <p>
              You can access and update your business records within the app. If you need help with your account or data, contact the Denapawna team through the available support channel.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">7. Changes to this policy</h2>
            <p>
              We may update this policy as the product evolves. When we do, we will update the &quot;Last updated&quot; date on this page.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
