import { useState } from 'react';
import { AnimatePresence, domAnimation, LazyMotion, m } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import HomePage from './pages/home.page';
import AboutPage from './pages/about.page';
import TermsPage from './pages/terms.page';
import PrivacyPage from './pages/privacy.page';
import ProductsPortalPage from './pages/products.page';

const CURRENT_YEAR = new Date().getFullYear();

const navLinks = [
  { href: '/', label: 'Home', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { href: '/products', label: 'Find Products', icon: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z' },
  { href: '/bill', label: 'Verify Bill', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
  { href: '/about', label: 'About', icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { href: '/terms', label: 'Terms', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  { href: '/privacy', label: 'Privacy', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
];

function resolvePublicPage(pathname: string) {
  if (pathname.startsWith('/products') || pathname.startsWith('/stores')) return 'products';
  if (pathname === '/about') return 'about';
  if (pathname === '/terms') return 'terms';
  if (pathname === '/privacy') return 'privacy';
  return 'home';
}

export default function PublicWorkspace() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();
  const page = resolvePublicPage(window.location.pathname);

  return (
    <LazyMotion features={domAnimation} strict>
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="/" className="flex items-center">
            <img src="/logo-banner.webp" alt="Denapawna" className="h-9 w-auto object-contain" />
          </a>

          <nav className="hidden items-center gap-1.5 md:flex">
            {navLinks.map((link) => {
              const active = resolvePublicPage(link.href) === page;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition hover:bg-emerald-50 hover:text-emerald-700 ${active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600'}`}
                >
                  <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d={link.icon} />
                  </svg>
                  <span>{link.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <a href={user ? '/dashboard' : '/auth'} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700 shadow-sm">
              <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d={user ? 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' : 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1'} />
              </svg>
              <span>{user ? 'Dashboard' : 'Sign in'}</span>
            </a>
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="public-mobile-nav"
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
              id="public-mobile-nav"
              key="public-mobile-nav"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden border-t border-slate-200 bg-white md:hidden"
            >
              <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
                <div className="mb-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2.5">
                  <img src="/logo-banner.webp" alt="Denapawna" className="w-full max-h-12 object-contain" />
                </div>
                {navLinks.map((link) => {
                  const active = resolvePublicPage(link.href) === page;
                  return (
                    <a
                      key={link.href}
                      href={link.href}
                      className={`inline-flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-emerald-50 hover:text-emerald-700 ${active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-700'}`}
                      onClick={() => setMenuOpen(false)}
                    >
                      <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d={link.icon} />
                      </svg>
                      <span>{link.label}</span>
                    </a>
                  );
                })}
                <a
                  href={user ? '/dashboard' : '/auth'}
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
                  onClick={() => setMenuOpen(false)}
                >
                  <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d={user ? 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' : 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1'} />
                  </svg>
                  <span>{user ? 'Dashboard' : 'Sign in'}</span>
                </a>
              </div>
            </m.nav>
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence mode="wait">
        <m.main
          key={page}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="flex-1 flex flex-col"
        >
          {page === 'home' && <HomePage />}
          {page === 'products' && <ProductsPortalPage />}
          {page === 'about' && <AboutPage />}
          {page === 'terms' && <TermsPage />}
          {page === 'privacy' && <PrivacyPage />}
        </m.main>
      </AnimatePresence>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">© {CURRENT_YEAR} Denapawna. Simple digital khata &amp; inventory.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {navLinks.filter((l) => l.href !== '/').map((link) => (
              <a key={link.href} href={link.href} className="text-xs text-slate-500 transition hover:text-emerald-700">
                {link.label}
              </a>
            ))}
            <a href={user ? '/dashboard' : '/auth'} className="text-xs text-slate-500 transition hover:text-emerald-700">{user ? 'Dashboard' : 'Sign in'}</a>
          </div>
        </div>
      </footer>
    </div>
    </LazyMotion>
  );
}
