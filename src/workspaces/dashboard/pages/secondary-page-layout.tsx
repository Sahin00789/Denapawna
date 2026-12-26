import type { ReactNode } from 'react';

interface SecondaryPageLayoutProps {
  id: string;
  title: string;
  subtitle?: string;
  backView?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export default function SecondaryPageLayout({
  id,
  title,
  subtitle,
  backView = 'ledger',
  actions,
  children,
}: SecondaryPageLayoutProps) {
  return (
    <section id={id} data-secondary-view="" className="view-section hidden">
      <header className="sticky top-0 z-30 min-h-[48px] sm:h-[57px] py-1 sm:py-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-onclick={`switchView('${backView}')`}
            aria-label="Go back"
            className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <svg className="w-5 h-5 text-slate-700 dark:text-slate-200" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight break-words leading-tight">{title}</h2>
            {subtitle && (
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 break-words leading-tight">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
      </header>

      <div className="p-2.5 sm:p-5 space-y-2.5 sm:space-y-4 w-full">{children}</div>
    </section>
  );
}
