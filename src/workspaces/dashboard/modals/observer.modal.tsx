export default function ObserverModal() {
  return (
    <>
      {/* ================= MODAL: ADD OBSERVER ================= */}
      <div id="observer-modal" className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md lg:max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold leading-tight">Add Observer</h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">Read-only access</p>
            </div>
            <button type="button" data-onclick="closeModal('observer-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
          </div>
          <form data-onsubmit="submitObserver(event)" className="p-5 space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="obs-contact" className="block text-xs font-semibold text-slate-500">Observer Gmail / User</label>
              <input key="obs-name" id="obs-name" type="hidden" defaultValue="" />
              <input key="obs-registered" id="obs-registered" type="hidden" defaultValue="false" />
              <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:ring-2 focus-within:ring-emerald-500 overflow-hidden">
                <input
                  key="obs-contact"
                  id="obs-contact"
                  type="text"
                  autoComplete="off"
                  inputMode="email"
                  required
                  defaultValue=""
                  data-oninput="onObserverEmailInput()"
                  data-onblur="onObserverEmailBlur()"
                  placeholder="username"
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  data-onclick="openUserQrScanner('observer')"
                  title="Scan user profile QR"
                  aria-label="Scan user QR"
                  className="px-2.5 py-2 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 border-l border-slate-200 dark:border-slate-700 flex items-center gap-1 text-[11px] font-bold shrink-0 transition cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><rect x="7" y="7" width="4" height="4" rx="0.5" /><rect x="13" y="7" width="4" height="4" rx="0.5" /><rect x="7" y="13" width="4" height="4" rx="0.5" /><path d="M13 13h1v1h-1zM16 13v4M13 17h1" /></svg>
                  <span className="hidden sm:inline">Scan</span>
                </button>
                <span className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/70 border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0">@gmail.com</span>
              </div>
              <div id="obs-user-suggestions" className="hidden"></div>
              <div id="obs-user-status" className="hidden"></div>
            </div>

            <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-semibold text-slate-500">Role</span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Observer (View Only)</span>
            </div>

            <div className="pt-1 flex gap-2.5">
              <button type="button" data-onclick="closeModal('observer-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Add Observer</button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
