import { useState } from 'react';
import { AnimatePresence, domAnimation, LazyMotion, m } from 'framer-motion';
import { useAuth } from '../../../context/AuthContext';

const CURRENT_YEAR = new Date().getFullYear();

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/terms', label: 'Terms' },
  { href: '/privacy', label: 'Privacy' },
];

const features = [
  {
    title: 'Clear Daily Ledger',
    desc: 'Track Purchase, Sell & running balance effortlessly.',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  },
  {
    title: 'Smart Stock & Bills',
    desc: 'Manage inventory, rates & GST-ready receipts.',
    icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  },
  {
    title: 'Observers & Cloud Sync',
    desc: 'Share read-only access safely across devices.',
    icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
  },
];

const ease = [0.16, 1, 0.3, 1] as const;

export default function AuthPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const { signInWithGoogle } = useAuth();

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      // In case OAuth redirect is blocked/fails, re-enable button.
      setTimeout(() => setSigningIn(false), 1200);
    }
  };

  return (
    <LazyMotion features={domAnimation} strict>
    <div
      id="auth-screen"
      className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-white lg:grid lg:grid-cols-12 lg:overflow-hidden"
    >
      {/* ================= LEFT BRAND PANEL (SEPARATE DARK EMERALD BG) ================= */}
      <aside className="relative hidden overflow-hidden bg-slate-950 text-white lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        {/* Ambient layered glows + grid texture */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -top-32 -left-24 h-[460px] w-[460px] rounded-full bg-emerald-500/30 blur-3xl" />
          <div className="absolute right-0 bottom-0 h-[420px] w-[420px] rounded-full bg-teal-500/25 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.16) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/60 via-transparent to-slate-950/90" />
        </div>

        {/* Top logo */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <a href="/" className="inline-flex items-center rounded-2xl bg-white/95 px-3.5 py-2 shadow-lg transition hover:bg-white">
            <img src="/logo-banner.webp" alt="Denapawna" className="h-7 w-auto object-contain" />
          </a>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Digital Khata &amp; Inventory
          </span>
        </div>

        {/* Center hero content */}
        <m.div
          className="relative z-10 my-auto max-w-xl space-y-7 py-8"
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease }}
        >
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white xl:text-5xl">
              Every rupee, item &amp; bill{' '}
              <span className="bg-gradient-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent">
                organized.
              </span>
            </h1>
            <p className="max-w-lg text-sm leading-6 text-slate-300 xl:text-base xl:leading-7">
              Track daily transactions with running balance, manage stock &amp; GST receipts, and share read-only access with observers — synced in real time.
            </p>
          </div>

          {/* Glass snapshot preview card */}
          <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-extrabold text-white">Today&apos;s Snapshot</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Preview
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300">Purchase</p>
                <p className="mt-1 text-sm font-extrabold text-white">₹12,450</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Sell</p>
                <p className="mt-1 text-sm font-extrabold text-white">₹4,200</p>
              </div>
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Balance</p>
                <p className="mt-1 text-sm font-extrabold text-emerald-300">+₹8,250</p>
              </div>
            </div>
          </div>

          {/* Feature rows */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {features.map((f, i) => (
              <m.div
                key={f.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease, delay: 0.12 + i * 0.06 }}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-sm"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d={f.icon} />
                  </svg>
                </span>
                <p className="mt-2.5 text-xs font-extrabold text-white">{f.title}</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-400">{f.desc}</p>
              </m.div>
            ))}
          </div>
        </m.div>

        {/* Bottom footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <p>&copy; {CURRENT_YEAR} Denapawna</p>
          <p>Simple Digital Khata</p>
        </div>
      </aside>

      {/* ================= RIGHT SIGN-IN PANEL (CLEAN WHITE BG) ================= */}
      <section className="flex flex-1 flex-col bg-white lg:col-span-5 lg:h-full lg:overflow-y-auto">
        {/* Top bar */}
        <header className="w-full border-b border-slate-100 bg-white px-4 py-3 sm:px-6 lg:border-b-0 lg:px-8 lg:pt-6">
          <div className="flex items-center justify-between">
            <a href="/" className="flex items-center lg:hidden">
              <img src="/logo-banner.webp" alt="Denapawna" className="h-8 w-auto object-contain" />
            </a>

            <nav className="hidden items-center gap-1 lg:ml-auto lg:flex">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <button
              type="button"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 lg:hidden cursor-pointer"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="auth-mobile-nav"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              ) : (
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 6h16" />
                  <path d="M4 12h16" />
                  <path d="M4 18h16" />
                </svg>
              )}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {menuOpen && (
              <m.nav
                id="auth-mobile-nav"
                key="auth-mobile-nav"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease }}
                className="overflow-hidden lg:hidden"
              >
                <div className="mt-3 flex flex-col gap-1 border-t border-slate-100 pt-3">
                  {navLinks.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-700"
                      onClick={() => setMenuOpen(false)}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              </m.nav>
            )}
          </AnimatePresence>
        </header>

        {/* Centered sign-in form */}
        <main className="flex flex-1 items-center justify-center px-6 py-10 sm:px-10">
          <m.div
            className="w-full max-w-sm space-y-7"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease, delay: 0.05 }}
          >
            {/* Mobile-only compact hero banner */}
            <div className="rounded-2xl bg-slate-950 p-4 text-white shadow-md lg:hidden">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Digital Khata
                </span>
                <span className="text-[10px] font-semibold text-slate-400">Live Sync</span>
              </div>
              <p className="mt-2.5 text-sm font-extrabold leading-snug">
                Every rupee, item &amp; bill organized.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/25">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
                Welcome back
              </h2>
              <p className="text-sm text-slate-500">
                Sign in to access your khata, bills &amp; stock.
              </p>
            </div>

            <div className="space-y-4">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="group flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-900/10 disabled:opacity-60 disabled:pointer-events-none cursor-pointer"
              >
                {signingIn ? (
                  <span className="h-5 w-5 rounded-md border-2 border-emerald-200 border-t-emerald-600 animate-spin shrink-0" />
                ) : (
                  <svg className="h-5 w-5 shrink-0 transition group-hover:scale-110" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                )}
                <span>{signingIn ? 'Redirecting to Google...' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-center justify-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-100">
                <span className="inline-flex items-center gap-1">
                  <svg className="h-3.5 w-3.5 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Private
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <svg className="h-3.5 w-3.5 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
                  </svg>
                  Cloud Sync
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <svg className="h-3.5 w-3.5 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  OAuth 2.0
                </span>
              </div>
            </div>

            <p className="border-t border-slate-100 pt-5 text-center text-[11px] leading-5 text-slate-400">
              By continuing, you agree to our{' '}
              <a href="/terms" className="font-semibold text-slate-600 underline underline-offset-2 transition hover:text-emerald-700">
                Terms
              </a>{' '}
              and{' '}
              <a href="/privacy" className="font-semibold text-slate-600 underline underline-offset-2 transition hover:text-emerald-700">
                Privacy Policy
              </a>.
            </p>
          </m.div>
        </main>
      </section>
    </div>
    </LazyMotion>
  );
}
