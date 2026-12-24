import { useMemo, useState } from 'react';
import { useKhataStore } from '../../../store/useKhataStore';
import SecondaryPageLayout from './secondary-page-layout';

type AnalyticsTab = 'daily' | 'monthly' | 'yearly' | 'overall';

const TABS: { id: AnalyticsTab; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'overall', label: 'Overall' },
];

const formatINR = (n: number) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const getTodayISO = () => new Date().toISOString().slice(0, 10);

const shiftDate = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const shiftMonth = (ym: string, months: number) => {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function AnalyticsPage() {
  const today = getTodayISO();
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const [tab, setTab] = useState<AnalyticsTab>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const khataState = useKhataStore((s) => s.khataState);

  const yearOptions = useMemo(() => {
    const transactions: any[] = Array.isArray(khataState?.transactions) ? khataState.transactions : [];
    const years = new Set<number>();
    const curY = Number(currentYear);
    for (let y = curY - 4; y <= curY + 1; y++) years.add(y);
    for (const t of transactions) {
      const y = Number(String(t.date || '').slice(0, 4));
      if (y >= 1970 && y <= 2100) years.add(y);
    }
    years.add(Number(selectedYear));
    return Array.from(years).sort((a, b) => b - a).map(String);
  }, [khataState, currentYear, selectedYear]);

  const summary = useMemo(() => {
    const transactions: any[] = Array.isArray(khataState?.transactions) ? khataState.transactions : [];
    const products: any[] = Array.isArray(khataState?.products) ? khataState.products : [];

    const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    let periodLabel = selectedDate === today ? `Today • ${selectedDate}` : selectedDate;
    let filtered = transactions.filter((t) => t.date === selectedDate);

    if (tab === 'monthly') {
      periodLabel = monthLabel;
      filtered = transactions.filter((t) => String(t.date || '').startsWith(selectedMonth));
    } else if (tab === 'yearly') {
      periodLabel = `Year ${selectedYear}`;
      filtered = transactions.filter((t) => String(t.date || '').startsWith(selectedYear));
    } else if (tab === 'overall') {
      periodLabel = 'All time';
      filtered = transactions;
    }

    const totalIn = filtered
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalOut = filtered
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const balance = totalIn - totalOut;
    const totalFlow = totalIn + totalOut;
    const inPct = totalFlow > 0 ? Math.round((totalIn / totalFlow) * 100) : 0;
    const outPct = totalFlow > 0 ? 100 - inPct : 0;
    const avgEntry = filtered.length > 0 ? totalFlow / filtered.length : 0;

    const modeMap = new Map<string, { amount: number; count: number }>();
    for (const t of filtered) {
      const payments = Array.isArray(t.payments) ? t.payments.filter((p: any) => Number(p.amount) > 0) : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const mode = String(p.mode || 'Other').trim() || 'Other';
          const prev = modeMap.get(mode) || { amount: 0, count: 0 };
          modeMap.set(mode, { amount: prev.amount + Number(p.amount || 0), count: prev.count + 1 });
        }
      } else {
        const mode = String(t.mode || 'Other').trim() || 'Other';
        const prev = modeMap.get(mode) || { amount: 0, count: 0 };
        modeMap.set(mode, { amount: prev.amount + Number(t.amount || 0), count: prev.count + 1 });
      }
    }
    const modes = Array.from(modeMap.entries())
      .map(([mode, info]) => ({
        mode,
        amount: info.amount,
        count: info.count,
        pct: totalFlow > 0 ? Math.round((info.amount / totalFlow) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const inventoryValue = products.reduce(
      (s, p) => s + Number(p.qty || 0) * Number(p.price || 0),
      0
    );
    const lowStock = products.filter((p) => Number(p.qty || 0) <= 5).length;

    return {
      periodLabel,
      count: filtered.length,
      totalIn,
      totalOut,
      balance,
      inPct,
      outPct,
      avgEntry,
      modes,
      inventoryValue,
      lowStock,
      productCount: products.length,
    };
  }, [khataState, tab, today, selectedDate, selectedMonth, selectedYear]);

  return (
    <SecondaryPageLayout
      id="view-analytics"
      title="Analytics"
      subtitle="Cashflow & inventory summary"
      backView="ledger"
    >
      {/* PERIOD SUBTABS */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* PERIOD SELECTOR */}
      {tab !== 'overall' && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous period"
            onClick={() => {
              if (tab === 'daily') setSelectedDate((d) => shiftDate(d, -1));
              else if (tab === 'monthly') setSelectedMonth((m) => shiftMonth(m, -1));
              else if (tab === 'yearly') setSelectedYear((y) => String(Number(y) - 1));
            }}
            className="w-10 h-10 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
          >
            <svg className="w-4 h-4 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {tab === 'daily' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => { if (e.target.value) setSelectedDate(e.target.value); }}
              className="flex-1 min-w-0 h-10 px-3 text-sm font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
            />
          )}

          {tab === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => { if (e.target.value) setSelectedMonth(e.target.value); }}
              className="flex-1 min-w-0 h-10 px-3 text-sm font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
            />
          )}

          {tab === 'yearly' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="flex-1 min-w-0 h-10 px-3 text-sm font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            aria-label="Next period"
            onClick={() => {
              if (tab === 'daily') setSelectedDate((d) => shiftDate(d, 1));
              else if (tab === 'monthly') setSelectedMonth((m) => shiftMonth(m, 1));
              else if (tab === 'yearly') setSelectedYear((y) => String(Number(y) + 1));
            }}
            className="w-10 h-10 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
          >
            <svg className="w-4 h-4 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {((tab === 'daily' && selectedDate !== today) ||
            (tab === 'monthly' && selectedMonth !== currentMonth) ||
            (tab === 'yearly' && selectedYear !== currentYear)) && (
            <button
              type="button"
              onClick={() => {
                if (tab === 'daily') setSelectedDate(today);
                else if (tab === 'monthly') setSelectedMonth(currentMonth);
                else if (tab === 'yearly') setSelectedYear(currentYear);
              }}
              className="h-10 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0 transition cursor-pointer"
            >
              {tab === 'daily' ? 'Today' : tab === 'monthly' ? 'Current' : 'This Year'}
            </button>
          )}
        </div>
      )}

      {/* NET CASHFLOW HERO CARD */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Net Cashflow • {summary.periodLabel}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 truncate ${
                summary.balance >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.balance > 0 ? '+' : ''}
              {formatINR(summary.balance)}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
            {summary.count} {summary.count === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {/* IN vs OUT RATIO BAR */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            {summary.inPct > 0 && (
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${summary.inPct}%` }}
              />
            )}
            {summary.outPct > 0 && (
              <div
                className="h-full bg-rose-500 transition-all duration-300"
                style={{ width: `${summary.outPct}%` }}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-emerald-600 dark:text-emerald-400">
              In {summary.inPct}% ({formatINR(summary.totalIn)})
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              Out {summary.outPct}% ({formatINR(summary.totalOut)})
            </span>
          </div>
        </div>
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">In</p>
          <p className="text-xl font-extrabold mt-1 text-emerald-600 dark:text-emerald-400 truncate">
            {formatINR(summary.totalIn)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">Out</p>
          <p className="text-xl font-extrabold mt-1 text-rose-600 dark:text-rose-400 truncate">
            {formatINR(summary.totalOut)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">Avg Entry</p>
          <p className="text-xl font-extrabold mt-1 truncate">{formatINR(summary.avgEntry)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">Entries</p>
          <p className="text-xl font-extrabold mt-1">{summary.count}</p>
        </div>
      </div>

      {/* PAYMENT MODES BREAKDOWN */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Payment Modes
        </h3>
        {summary.modes.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">No transactions in this period yet.</p>
        ) : (
          <div className="space-y-3">
            {summary.modes.map((m) => (
              <div key={m.mode} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                    {m.mode}{' '}
                    <span className="font-medium text-slate-400">
                      ({m.count} {m.count === 1 ? 'entry' : 'entries'})
                    </span>
                  </span>
                  <span className="font-extrabold whitespace-nowrap">
                    {formatINR(m.amount)}{' '}
                    <span className="text-[11px] font-semibold text-slate-400">{m.pct}%</span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* INVENTORY SUMMARY */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">
          Inventory
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Inventory Value</p>
            <p className="text-xl font-extrabold mt-1 text-emerald-600 dark:text-emerald-400 truncate">
              {formatINR(summary.inventoryValue)}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Low Stock Items</p>
            <p
              className={`text-xl font-extrabold mt-1 ${
                summary.lowStock > 0 ? 'text-amber-600 dark:text-amber-400' : ''
              }`}
            >
              {summary.lowStock}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Products</p>
            <p className="text-xl font-extrabold mt-1">{summary.productCount}</p>
          </div>
        </div>
      </div>
    </SecondaryPageLayout>
  );
}
