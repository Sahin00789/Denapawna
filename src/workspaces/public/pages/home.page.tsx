import { motion } from 'framer-motion';

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

export default function HomePage() {
  return (
    <section className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6 sm:py-20 bg-gradient-to-b from-emerald-50/70 via-white to-slate-50">
      <motion.div
        className="max-w-3xl w-full text-center space-y-4 sm:space-y-6"
        initial="hidden"
        animate="show"
        transition={{ staggerChildren: 0.08 }}
      >
        <motion.div
          variants={fadeUp}
          className="mx-auto w-full max-w-[240px] sm:max-w-sm"
        >
          <img src="/logo-banner.webp" alt="Denapawna" className="mx-auto h-auto w-full object-contain" />
        </motion.div>
        <motion.p
          variants={fadeUp}
          className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] sm:text-xs font-semibold text-emerald-700"
        >
          Digital khata for everyday business
        </motion.p>
        <motion.h1
          variants={fadeUp}
          className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900"
        >
          Track udhaar, stock, and cash in one place
        </motion.h1>
        <motion.p
          variants={fadeUp}
          className="text-slate-600 text-sm sm:text-lg max-w-2xl mx-auto leading-6 sm:leading-7"
        >
          Denapawna helps shop owners and small businesses manage customer ledgers, inventory, and daily records with a simple, fast workflow.
        </motion.p>
        <motion.div
          variants={fadeUp}
          className="grid grid-cols-2 gap-2 max-w-sm mx-auto pt-1 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-3 sm:max-w-none sm:pt-2"
        >
          <a href="/auth" className="px-3.5 py-2.5 sm:px-5 sm:py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors text-center">
            Get Started
          </a>
          <a href="/dashboard" className="px-3.5 py-2.5 sm:px-5 sm:py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 shadow-sm transition-colors text-center">
            Open Dashboard
          </a>
          <a href="/products" className="px-3.5 py-2.5 sm:px-5 sm:py-3 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs sm:text-sm font-bold text-teal-700 shadow-sm transition-colors text-center">
            Find Products
          </a>
          <a href="/bill" className="px-3.5 py-2.5 sm:px-5 sm:py-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs sm:text-sm font-bold text-emerald-700 shadow-sm transition-colors text-center">
            Verify a Bill
          </a>
        </motion.div>
        <motion.div variants={fadeUp} className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-5 sm:pt-8 text-left">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 14h6"/><path d="M9 10h6"/></svg>
            </div>
            <p className="text-sm font-semibold text-slate-900">Customer khata</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">Record dena/pawna entries and see balances clearly.</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
            </div>
            <p className="text-sm font-semibold text-slate-900">Inventory tracking</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">Keep stock levels and item details up to date.</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
            </div>
            <p className="text-sm font-semibold text-slate-900">Cloud sync</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">Sign in to sync your data securely across devices.</p>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
