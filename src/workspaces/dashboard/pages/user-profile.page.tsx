import SecondaryPageLayout from './secondary-page-layout';

export default function UserProfilePage() {
  return (
    <>
      <SecondaryPageLayout
        id="view-profile"
        title="User Profile"
        subtitle="Account details"
        backView="ledger"
      >
        <div id="user-profile-full" className="space-y-4"></div>
      </SecondaryPageLayout>

      {/* Edit Personal Profile Modal */}
      <div id="edit-profile-modal" className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold leading-tight">Edit Profile</h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">Name, mobile &amp; WhatsApp</p>
            </div>
            <button type="button" data-onclick="closeModal('edit-profile-modal')" aria-label="Close" className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl leading-none cursor-pointer">&times;</button>
          </div>
          <form data-onsubmit="submitUserProfileEdit(event)" className="p-5 space-y-3.5">
            <div>
              <label htmlFor="up-edit-name" className="block text-xs font-semibold text-slate-500 mb-1">Full Name</label>
              <input id="up-edit-name" type="text" required placeholder="Your name" className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label htmlFor="up-edit-phone" className="block text-xs font-semibold text-slate-500 mb-1">Mobile Number</label>
              <input id="up-edit-phone" type="tel" inputMode="tel" placeholder="e.g. 9876543210" className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="up-edit-whatsapp" className="block text-xs font-semibold text-slate-500">WhatsApp Number</label>
                <button type="button" data-onclick="copyMobileToWhatsapp()" className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">Same as mobile</button>
              </div>
              <input id="up-edit-whatsapp" type="tel" inputMode="tel" placeholder="e.g. 9876543210" className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div className="pt-1 flex gap-2">
              <button type="button" data-onclick="closeModal('edit-profile-modal')" className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Save Profile</button>
            </div>
          </form>
        </div>
      </div>

      {/* Personal Udhaar Enable Modal */}
      <div id="personal-udhaar-modal" className="pm-backdrop fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4">
        <div className="pm-shell bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
          <div className="pm-header px-5 py-4 bg-gradient-to-r from-violet-600 to-purple-600 text-white flex items-center justify-between">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/75">Preference</p>
              <h3 className="text-base font-extrabold leading-tight mt-0.5">Personal Udhaar</h3>
            </div>
            <button type="button" data-onclick="closeModal('personal-udhaar-modal')" aria-label="Close" className="pm-glass-btn w-8 h-8 rounded-xl flex items-center justify-center text-xl leading-none cursor-pointer">&times;</button>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Record personal loans, repayments, pay &amp; collect, advances and refunds with an amount only — no products or services needed.
            </p>
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 cursor-pointer select-none">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">Enable Personal Udhaar</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Shows Udhaar in Input/Output modals and ledger filters</p>
              </div>
              <input id="pu-enable" type="checkbox" data-onchange="setUserDirectTxEnabled(this.checked)" className="w-5 h-5 rounded accent-violet-600 shrink-0 cursor-pointer" />
            </label>
            <button type="button" data-onclick="closeModal('personal-udhaar-modal')" className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Done</button>
          </div>
        </div>
      </div>
    </>
  );
}
