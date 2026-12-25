import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useKhataStore } from '../../../store/useKhataStore';
import { updateApprovalStatusInCloud } from '../../../lib/supabase';
import type { ApprovalStatus } from '../../../types/khata';

const TABS: { id: ApprovalStatus; label: string }[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const formatINR = (n: number) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const formatTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export default function ApprovalsModal() {
  const [tab, setTab] = useState<ApprovalStatus>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const approvals = useKhataStore((s) => s.approvals);
  const wsStatus = useKhataStore((s) => s.approvalsWsStatus);
  const upsertApproval = useKhataStore((s) => s.upsertApproval);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 };
    for (const a of approvals) {
      if (a.status in c) c[a.status] += 1;
    }
    return c;
  }, [approvals]);

  const filtered = useMemo(
    () => approvals.filter((a) => a.status === tab),
    [approvals, tab]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const modal = document.getElementById('approvals-modal');
      if (modal && !modal.classList.contains('hidden')) {
        (window as any).closeModal?.('approvals-modal');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleAction = async (id: string, nextStatus: ApprovalStatus) => {
    const current = approvals.find((a) => a.id === id);
    if (!current || busyId) return;
    setBusyId(id);
    const updated = { ...current, status: nextStatus, updated_at: new Date().toISOString() };
    upsertApproval(updated);
    try {
      await updateApprovalStatusInCloud(id, nextStatus);
      window.dispatchEvent(new CustomEvent('denapawna:approval-updated', { detail: { item: updated } }));
      toast.success(nextStatus === 'approved' ? 'Request approved' : 'Request rejected');
    } catch (err: any) {
      upsertApproval(current);
      toast.error(String(err?.message || 'Could not update approval'));
    } finally {
      setBusyId(null);
    }
  };

  const wsBadge =
    wsStatus === 'connected'
      ? { dot: 'bg-emerald-300', text: 'Live' }
      : wsStatus === 'connecting'
        ? { dot: 'bg-amber-300 animate-pulse', text: 'Connecting' }
        : { dot: 'bg-slate-300', text: 'Offline' };

  return (
    <div
      id="approvals-modal"
      data-onclick="if (event.target === this) closeModal('approvals-modal')"
      className="fixed inset-0 z-[60] hidden items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm sm:max-w-lg lg:max-w-2xl max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* HEADER */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold leading-tight">Approvals</h3>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold shrink-0">
                <span className={`w-1.5 h-1.5 rounded-full ${wsBadge.dot}`} />
                {wsBadge.text}
              </span>
            </div>
            <p className="text-[11px] text-emerald-100 mt-0.5">Real-time pending requests</p>
          </div>
          <button
            type="button"
            data-onclick="closeModal('approvals-modal')"
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xl leading-none transition cursor-pointer shrink-0"
          >
            &times;
          </button>
        </div>

        {/* TABS */}
        <div className="p-4 pb-2 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                      t.id === 'pending' && counts.pending > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {counts[t.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* LIST */}
        <div className="px-4 pb-5 pt-2 space-y-2.5 overflow-y-auto flex-1 min-h-0">
          {filtered.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 text-slate-400 flex items-center justify-center shadow-sm">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No {tab} approvals
              </p>
              <p className="text-xs text-slate-400">
                {tab === 'pending'
                  ? 'New approval requests will appear here live via WebSocket.'
                  : `No ${tab} requests recorded yet.`}
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-extrabold break-words">{item.title}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                          item.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : item.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.description}</p>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1">
                      {item.requested_by ? `From ${item.requested_by} • ` : ''}
                      {formatTime(item.created_at)}
                    </p>
                  </div>
                  {item.amount != null && Number(item.amount) > 0 && (
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                      {formatINR(Number(item.amount))}
                    </p>
                  )}
                </div>

                {item.status === 'pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item.id, 'rejected')}
                      className="flex-1 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item.id, 'approved')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
                    >
                      Approve
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
