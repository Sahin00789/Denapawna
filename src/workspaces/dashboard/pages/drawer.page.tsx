export default function DrawerPage() {
  return (
    <>
      {/* ================= HAMBURGER DRAWER ================= */}
        <div id="nav-drawer" className="fixed inset-0 z-50 hidden lg:hidden">
          <div data-onclick="closeDrawer()" className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"></div>
          <aside className="relative w-full h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col justify-between">
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto min-h-0 flex-1">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0 flex items-center justify-center py-1 dark:rounded-xl dark:bg-white/95 dark:px-3 dark:py-1.5">
                    <img src="/logo-banner.webp" alt="Denapawna" width={1200} height={293} className="h-auto w-auto max-h-10 max-w-full object-contain" />
                  </div>
                  <button type="button" data-onclick="closeDrawer()" aria-label="Close menu" className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg leading-none shrink-0">&times;</button>
                </div>

                <button type="button" data-view="business" data-onclick="switchView('business'); closeDrawer();" className="w-full text-left p-3 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-900/20 dark:hover:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-900/40 flex items-center gap-2.5 transition cursor-pointer">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-xs font-extrabold shrink-0">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p data-drawer-business-name className="text-xs font-extrabold break-words">Denapawna</p>
                    <p data-drawer-business-meta className="text-[10px] text-slate-500 dark:text-slate-400 break-words">Business Profile</p>
                  </div>
                  <span data-drawer-business-status className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 shrink-0">Active</span>
                </button>
              </div>
      
              <nav className="space-y-1.5">
                <button data-view="stock" data-onclick="openStockViewFromDrawer()" className="drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <span className="flex items-center gap-3 min-w-0">
                    <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                    <span className="break-words">Stock &amp; Inventory</span>
                  </span>
                  <span id="drawer-stock-lock" className="hidden px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 shrink-0">Locked</span>
                </button>

                <button type="button" data-view="services" data-onclick="switchView('services'); closeDrawer();" className="drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <span className="flex items-center gap-3 min-w-0">
                    <svg className="w-5 h-5 text-sky-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" /></svg>
                    <span className="break-words">Services</span>
                  </span>
                </button>
      
                <button type="button" data-view="analytics" data-onclick="switchView('analytics'); closeDrawer();" className="drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <span className="flex items-center gap-3 min-w-0">
                    <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                    <span className="break-words">Analytics</span>
                  </span>
                  <span data-drawer-analytics-lock className="hidden px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 shrink-0">Locked</span>
                </button>
      
                <div className="my-2 border-t border-slate-100 dark:border-slate-800"></div>

                <p className="px-3 pt-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">People</p>

                <button type="button" data-view="customers" data-onclick="switchView('customers'); closeDrawer();" className="drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <span className="flex items-center gap-3 min-w-0">
                    <svg className="w-5 h-5 text-emerald-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path strokeLinecap="round" strokeLinejoin="round" d="M16 11l2 2 4-4" /></svg>
                    <span className="break-words">Customers</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span data-drawer-customers-lock className="hidden px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 shrink-0">Locked</span>
                    <span data-customers-count className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">0</span>
                  </span>
                </button>

                <button type="button" data-view="suppliers" data-onclick="switchView('suppliers'); closeDrawer();" className="drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <span className="flex items-center gap-3 min-w-0">
                    <svg className="w-5 h-5 text-rose-500 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M1 3h15v13H1z" /><path strokeLinecap="round" strokeLinejoin="round" d="M16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>
                    <span className="break-words">Suppliers</span>
                  </span>
                  <span data-suppliers-count className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">0</span>
                </button>
      
                <div className="my-2 border-t border-slate-100 dark:border-slate-800"></div>

                <button type="button" data-view="observers" data-onclick="switchView('observers'); closeDrawer();" className="drawer-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer">
                  <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  <span>My Observers</span>
                </button>
      
                <div className="my-2 border-t border-slate-100 dark:border-slate-800"></div>
      
                <div className="px-3 pt-1 pb-1 flex items-center justify-between gap-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Monitored Khatas</p>
                  <span data-monitored-count className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">0</span>
                </div>
      
                <div data-monitored-nav-list className="space-y-1"></div>
      
              </nav>
            </div>
      
            <div className="p-4 sm:p-6 space-y-3 border-t border-slate-100 dark:border-slate-800">
              <button type="button" data-view="profile" data-onclick="switchView('profile'); closeDrawer();" className="w-full text-left flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 transition cursor-pointer">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-extrabold shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                </div>
                <div className="min-w-0 flex-1">
                  <p data-drawer-user-name className="text-xs font-bold break-words">User</p>
                  <p id="drawer-user-email" data-drawer-user-email className="text-[10px] text-slate-500 dark:text-slate-400 break-words">—</p>
                </div>
              </button>
              <div data-pwa-action-row className="flex gap-2">
                <button type="button" data-onclick="logoutUser()" className="flex-1 py-2.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                  Logout
                </button>
                <button type="button" data-install-app-btn data-onclick="window.installPwaApp && window.installPwaApp(); closeDrawer();" className="hidden flex-1 py-2.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer">
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" /></svg>
                  Install
                </button>
              </div>
            </div>
          </aside>
        </div>
    </>
  );
}

