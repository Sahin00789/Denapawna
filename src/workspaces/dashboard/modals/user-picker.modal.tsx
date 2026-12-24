export default function UserPickerModal() {
  return (
    <>
      {/* ================= MODAL: SELECT REGISTERED / NON-REGISTERED USER ================= */}
      <div id="user-picker-modal" className="fixed inset-0 z-[70] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md sm:max-w-lg max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0">
            <div>
              <h3 id="user-picker-title" className="text-base font-bold leading-tight">Select User</h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">Registered &amp; not-registered users</p>
            </div>
            <button type="button" data-onclick="closeModal('user-picker-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer">&times;</button>
          </div>

          <div className="p-4 space-y-3 overflow-y-auto">
            <div className="relative">
              <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" /></svg>
              <input
                id="user-picker-search"
                type="text"
                autoComplete="off"
                data-oninput="renderUserPicker()"
                placeholder="Search name or Gmail..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Registered Users</p>
                <span id="user-picker-registered-count" className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">0</span>
              </div>
              <div id="user-picker-registered" className="space-y-1"></div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">Not Registered</p>
                <span id="user-picker-unregistered-count" className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">0</span>
              </div>
              <div id="user-picker-unregistered" className="space-y-1"></div>
            </div>

            <form data-onsubmit="addNonRegisteredUserFromPicker(event)" className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold">Add Non-Registered User</p>
                <span className="text-[10px] font-semibold text-slate-400">Linked on registration</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label htmlFor="user-picker-new-name" className="block text-[10px] font-bold text-slate-500 mb-1">Name (optional)</label>
                  <input
                    id="user-picker-new-name"
                    type="text"
                    autoComplete="off"
                    placeholder="e.g. Sattar"
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label htmlFor="user-picker-new-email" className="block text-[10px] font-bold text-slate-500 mb-1">Gmail username</label>
                  <input
                    id="user-picker-new-email"
                    type="text"
                    autoComplete="off"
                    inputMode="email"
                    required
                    placeholder="sattar0101"
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">Entries recorded for this Gmail will appear in their "My Ledger" once they register &amp; sign in.</p>
              <button type="submit" className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition cursor-pointer">Add &amp; Select</button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
