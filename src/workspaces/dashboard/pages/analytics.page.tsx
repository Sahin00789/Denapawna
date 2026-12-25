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

const getTodayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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

const matchesPeriod = (
  dateStr: string,
  tab: AnalyticsTab,
  selectedDate: string,
  selectedMonth: string,
  selectedYear: string,
): boolean => {
  if (tab === 'overall') return true;
  const d = String(dateStr || '');
  if (!d) return false;
  if (tab === 'daily') return d === selectedDate;
  if (tab === 'monthly') return d.startsWith(selectedMonth);
  return d.startsWith(selectedYear);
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
    const products: any[] = (Array.isArray(khataState?.products) ? khataState.products : [])
      .filter((p) => p?.isActive !== false);

    const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    let periodLabel = selectedDate === today ? `Today • ${selectedDate}` : selectedDate;
    if (tab === 'monthly') periodLabel = monthLabel;
    else if (tab === 'yearly') periodLabel = `Year ${selectedYear}`;
    else if (tab === 'overall') periodLabel = 'All time';

    const filtered = transactions.filter((t) =>
      matchesPeriod(t.date, tab, selectedDate, selectedMonth, selectedYear)
    );

    const ledgerSign = (t: any): 1 | -1 => {
      if (t?.isDueSettlement) {
        if (t.settlementKind === 'collect') return 1;
        if (t.settlementKind === 'pay') return -1;
        return t.type === 'in' ? 1 : -1;
      }
      return t?.type === 'in' ? -1 : 1;
    };
    const totalIn = filtered
      .filter((t) => ledgerSign(t) > 0)
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalOut = filtered
      .filter((t) => ledgerSign(t) < 0)
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const balance = totalIn - totalOut;
    const totalFlow = totalIn + totalOut;
    const inPct = totalFlow > 0 ? Math.round((totalIn / totalFlow) * 100) : 0;
    const outPct = totalFlow > 0 ? 100 - inPct : 0;
    const avgEntry = filtered.length > 0 ? totalFlow / filtered.length : 0;

    // Business metrics (non-overlapping with hero card)
    let grossProfit = 0;
    let totalDiscounts = 0;
    let totalCredit = 0;
    let dueCollected = 0;
    let duePaid = 0;

    const partyMap = new Map<string, { name: string; email: string; amount: number; count: number; net: number }>();
    const productMap = new Map<string, { name: string; unit: string; qty: number; value: number; profit: number }>();

    for (const t of filtered) {
      const amt = Number(t.amount || 0);
      const discAmt = Number(t.discount?.amount || 0);
      totalDiscounts += discAmt;
      if (!t.isDueSettlement && t.type === 'out') grossProfit -= discAmt;
      if (t.creditAmount) {
        totalCredit += Number(t.creditAmount || 0);
      } else if (Array.isArray(t.payments)) {
        for (const p of t.payments) {
          if (String(p?.mode || '').toLowerCase() === 'credit') {
            totalCredit += Number(p.amount || 0);
          }
        }
      }
      if (t.isDueSettlement) {
        if (ledgerSign(t) > 0) dueCollected += amt;
        else duePaid += amt;
      }

      const pKey = String(t.partyEmail || t.party || 'unknown').trim().toLowerCase();
      const prevParty = partyMap.get(pKey) || {
        name: String(t.party || t.partyEmail || 'Unknown').trim(),
        email: String(t.partyEmail || '').trim(),
        amount: 0,
        count: 0,
        net: 0,
      };
      prevParty.amount += amt;
      prevParty.count += 1;
      prevParty.net += ledgerSign(t) * amt;
      partyMap.set(pKey, prevParty);

      const items = Array.isArray(t.items) ? t.items : [];
      for (const it of items) {
        const iQty = Number(it?.qty || 0);
        const iRate = Number(it?.price || 0);
        const iVal = iQty * iRate;
        const iProfit = t.type === 'out' ? Number(it?.profit || 0) : 0;
        if (t.type === 'out') grossProfit += iProfit;
        const iKey = String(it?.itemId || it?.itemName || '').trim().toLowerCase();
        if (!iKey) continue;
        const prevProd = productMap.get(iKey) || {
          name: String(it?.itemName || 'Item'),
          unit: String(it?.unit || 'pcs'),
          qty: 0,
          value: 0,
          profit: 0,
        };
        prevProd.qty = Math.round((prevProd.qty + iQty) * 1000) / 1000;
        prevProd.value += iVal;
        prevProd.profit += iProfit;
        productMap.set(iKey, prevProd);
      }
    }

    // Payment modes attributed by actual payment date (no miscounted multi-date payments)
    const modeMap = new Map<string, { amount: number; count: number }>();
    for (const t of transactions) {
      const payments = Array.isArray(t.payments) ? t.payments.filter((p: any) => Number(p.amount) > 0) : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const pDate = String(p.date || t.date || '');
          if (!matchesPeriod(pDate, tab, selectedDate, selectedMonth, selectedYear)) continue;
          const mode = String(p.mode || 'Other').trim() || 'Other';
          const prev = modeMap.get(mode) || { amount: 0, count: 0 };
          modeMap.set(mode, { amount: prev.amount + Number(p.amount || 0), count: prev.count + 1 });
        }
      } else if (matchesPeriod(t.date, tab, selectedDate, selectedMonth, selectedYear)) {
        const mode = String(t.mode || 'Other').trim() || 'Other';
        const prev = modeMap.get(mode) || { amount: 0, count: 0 };
        modeMap.set(mode, { amount: prev.amount + Number(t.amount || 0), count: prev.count + 1 });
      }
    }
    // Exclude unsettled Credit from actual payment mode totals.
    const modeTotal = Array.from(modeMap.entries())
      .filter(([mode]) => mode.toLowerCase() !== 'credit')
      .reduce((s, [, m]) => s + m.amount, 0);
    const modes = Array.from(modeMap.entries())
      .filter(([mode]) => mode.toLowerCase() !== 'credit')
      .map(([mode, info]) => ({
        mode,
        amount: info.amount,
        count: info.count,
        pct: modeTotal > 0 ? Math.round((info.amount / modeTotal) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const topParties = Array.from(partyMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // Current inventory health (real batch cost vs retail value, custom reorderLevel, expiry alerts)
    let stockCostValue = 0;
    let stockSaleValue = 0;
    let activeBatches = 0;
    let expiringSoon = 0;
    const lowStockItems: string[] = [];
    const in30Days = shiftDate(today, 30);

    for (const p of products) {
      const qty = Number(p.qty || 0);
      const buyCost = Number(p.avgPurchaseRate || p.purchaseRate || 0);
      const sellRate = Number(p.sellingRate ?? p.price ?? 0);
      stockCostValue += p.stockValue !== undefined && Number(p.stockValue) > 0
        ? Number(p.stockValue)
        : qty * buyCost;
      stockSaleValue += qty * sellRate;
      const reorder = p.reorderLevel !== undefined ? Number(p.reorderLevel) : 5;
      if (qty <= reorder) lowStockItems.push(String(p.name || 'Item'));
      const batches = Array.isArray(p.batches) ? p.batches : [];
      for (const b of batches) {
        if (b?.status === 'active' && Number(b.remainingQty) > 0.0005) {
          activeBatches += 1;
          if (b.expiryDate && String(b.expiryDate) <= in30Days) {
            expiringSoon += 1;
          }
        }
      }
    }

    return {
      periodLabel,
      count: filtered.length,
      totalIn,
      totalOut,
      balance,
      inPct,
      outPct,
      avgEntry,
      grossProfit,
      totalDiscounts,
      totalCredit,
      dueCollected,
      duePaid,
      dueCollectedOrPaid: dueCollected + duePaid,
      modes,
      topParties,
      topProducts,
      stockCostValue,
      stockSaleValue,
      potentialMargin: stockSaleValue - stockCostValue,
      activeBatches,
      expiringSoon,
      lowStockItems,
      productCount: products.length,
    };
  }, [khataState, tab, today, selectedDate, selectedMonth, selectedYear]);

  return (
    <SecondaryPageLayout
      id="view-analytics"
      title="Analytics"
      subtitle="Cashflow, profit, parties & stock health"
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

      {/* NET CASHFLOW HERO CARD (Single source of In / Out / Entry Count) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Net Cashflow • {summary.periodLabel}
            </p>
            <p
              className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 break-words ${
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
              Money In {summary.inPct}% • {formatINR(summary.totalIn)}
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              Money Out {summary.outPct}% • {formatINR(summary.totalOut)}
            </span>
          </div>
        </div>
      </div>

      {/* PERIOD INSIGHTS (Unique metrics — no duplicates from hero) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Gross Profit</p>
          <p className={`text-lg font-extrabold mt-1 break-words ${summary.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {formatINR(summary.grossProfit)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Discounts</p>
          <p className="text-lg font-extrabold mt-1 text-amber-600 dark:text-amber-400 break-words">
            {formatINR(summary.totalDiscounts)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Auto Credit</p>
          <p className="text-lg font-extrabold mt-1 text-indigo-600 dark:text-indigo-400 break-words">
            {formatINR(summary.totalCredit)}
          </p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Avg Entry</p>
          <p className="text-lg font-extrabold mt-1 break-words">{formatINR(summary.avgEntry)}</p>
        </div>
      </div>

      {/* PAYMENT MODES (Attributed by actual payment date) */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Payment Modes
          </h3>
          {(summary.dueCollected > 0 || summary.duePaid > 0) && (
            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
              {summary.dueCollected > 0 ? `Collected: ${formatINR(summary.dueCollected)}` : ''}
              {summary.dueCollected > 0 && summary.duePaid > 0 ? ' • ' : ''}
              {summary.duePaid > 0 ? `Paid: ${formatINR(summary.duePaid)}` : ''}
            </span>
          )}
        </div>
        {summary.modes.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">No payments recorded in this period.</p>
        ) : (
          <div className="space-y-3">
            {summary.modes.map((m) => (
              <div key={m.mode} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 break-words">
                    {m.mode}{' '}
                    <span className="font-medium text-slate-400">
                      ({m.count} {m.count === 1 ? 'payment' : 'payments'})
                    </span>
                  </span>
                  <span className="font-extrabold whitespace-nowrap">
                    {formatINR(m.amount)}{' '}
                    <span className="text-[11px] font-semibold text-slate-400">{m.pct}%</span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${m.mode.toLowerCase() === 'credit' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TOP PARTIES & TOP PRODUCTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Top Parties
          </h3>
          {summary.topParties.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No parties in this period.</p>
          ) : (
            <div className="space-y-2">
              {summary.topParties.map((p) => (
                <div key={p.email || p.name} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold break-words">{p.name}</p>
                    <p className="text-[10px] text-slate-400 break-words">
                      {p.count} {p.count === 1 ? 'entry' : 'entries'}{p.email ? ` • ${p.email}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold">{formatINR(p.amount)}</p>
                    <p className={`text-[10px] font-bold ${p.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      Net {p.net >= 0 ? '+' : ''}{formatINR(p.net)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Top Products
          </h3>
          {summary.topProducts.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No item entries in this period.</p>
          ) : (
            <div className="space-y-2">
              {summary.topProducts.map((p) => (
                <div key={p.name + p.unit} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold break-words">{p.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {p.qty} {p.unit} moved
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold">{formatINR(p.value)}</p>
                    {p.profit !== 0 && (
                      <p className={`text-[10px] font-bold ${p.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        Profit {formatINR(p.profit)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* INVENTORY HEALTH (Current snapshot, real batch cost vs retail value) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Inventory Health
          </h3>
          <span className="text-[10px] font-semibold text-slate-400">
            {summary.productCount} products • {summary.activeBatches} active batches
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Stock Cost</p>
            <p className="text-lg font-extrabold mt-1 text-emerald-600 dark:text-emerald-400 break-words">
              {formatINR(summary.stockCostValue)}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sale Value</p>
            <p className="text-lg font-extrabold mt-1 text-indigo-600 dark:text-indigo-400 break-words">
              {formatINR(summary.stockSaleValue)}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Est. Margin</p>
            <p className={`text-lg font-extrabold mt-1 break-words ${summary.potentialMargin >= 0 ? 'text-teal-600 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {formatINR(summary.potentialMargin)}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Alerts</p>
            <p className={`text-sm font-extrabold mt-1.5 leading-snug ${summary.lowStockItems.length > 0 || summary.expiringSoon > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {summary.lowStockItems.length} low{summary.expiringSoon > 0 ? ` • ${summary.expiringSoon} exp` : ''}
            </p>
          </div>
        </div>
        {summary.lowStockItems.length > 0 && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400 px-1 break-words">
            Low stock: {summary.lowStockItems.slice(0, 5).join(', ')}{summary.lowStockItems.length > 5 ? ` +${summary.lowStockItems.length - 5} more` : ''}
          </p>
        )}
      </div>
    </SecondaryPageLayout>
  );
}
