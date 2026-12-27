import { useMemo, useState } from 'react';
import { useKhataStore } from '../../../store/useKhataStore';
import {
  BREAKDOWN_CSV_HEADERS,
  aggregateTransactions,
  buildDailyBreakdown,
  buildMonthlyBreakdown,
  buildYearlyBreakdown,
  downloadCsv,
  exportPeriodSummaryCsv,
  formatCompactINR,
  formatINR,
  getPendingDue,
  getTodayISO,
  ledgerSign,
  periodRowToCsv,
  printPeriodReport,
  shiftDate,
  shiftMonth,
  sumPeriodRows,
  type PeriodReportRow,
  type ReportPeriod,
} from '../../../lib/reports';
import SecondaryPageLayout from './secondary-page-layout';

type AnalyticsPeriod = 'daily' | 'monthly' | 'yearly' | 'overall';
type SectionTab = 'overview' | 'breakdown' | 'reports';
type BreakdownSubTab = 'parties' | 'items' | 'dues';

const SECTION_TABS: { id: SectionTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'breakdown', label: 'Parties & Items' },
  { id: 'reports', label: 'Reports' },
];

const PERIOD_OPTIONS: { id: AnalyticsPeriod; label: string }[] = [
  { id: 'daily', label: 'Day' },
  { id: 'monthly', label: 'Month' },
  { id: 'yearly', label: 'Year' },
  { id: 'overall', label: 'All' },
];

const REPORT_MODE_OPTIONS: { id: ReportPeriod; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

const BREAKDOWN_SUB_TABS: { id: BreakdownSubTab; label: string }[] = [
  { id: 'parties', label: 'Parties' },
  { id: 'items', label: 'Items' },
  { id: 'dues', label: 'Open Dues' },
];

interface PeriodState {
  period: AnalyticsPeriod;
  date: string;
  month: string;
  year: string;
}

const matchesPeriod = (dateStr: string, p: PeriodState): boolean => {
  if (p.period === 'overall') return true;
  const d = String(dateStr || '');
  if (!d) return false;
  if (p.period === 'daily') return d === p.date;
  if (p.period === 'monthly') return d.startsWith(p.month);
  return d.startsWith(p.year);
};

const getPeriodLabel = (p: PeriodState, today: string): { label: string; fileTag: string } => {
  if (p.period === 'daily') {
    return {
      label: p.date === today ? `Today • ${p.date}` : p.date,
      fileTag: p.date,
    };
  }
  if (p.period === 'monthly') {
    return {
      label: new Date(`${p.month}-01T00:00:00`).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      }),
      fileTag: p.month,
    };
  }
  if (p.period === 'yearly') {
    return { label: `Year ${p.year}`, fileTag: p.year };
  }
  return { label: 'All Time', fileTag: 'overall' };
};

function PeriodPicker({
  mode,
  date,
  month,
  year,
  today,
  yearOptions,
  onChangeDate,
  onChangeMonth,
  onChangeYear,
}: {
  mode: ReportPeriod;
  date: string;
  month: string;
  year: string;
  today: string;
  yearOptions: string[];
  onChangeDate: (v: string) => void;
  onChangeMonth: (v: string) => void;
  onChangeYear: (v: string) => void;
}) {
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const canGoNext =
    (mode === 'daily' && date < today) ||
    (mode === 'monthly' && month < currentMonth) ||
    (mode === 'yearly' && Number(year) < Number(currentYear));

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label="Previous period"
        onClick={() => {
          if (mode === 'daily') {
            const n = shiftDate(date, -1);
            onChangeDate(n);
          } else if (mode === 'monthly') {
            onChangeMonth(shiftMonth(month, -1));
          } else {
            onChangeYear(String(Number(year) - 1));
          }
        }}
        className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
      >
        <svg className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      {mode === 'daily' && (
        <input
          type="date"
          max={today}
          value={date}
          onChange={(e) => {
            if (e.target.value && e.target.value <= today) onChangeDate(e.target.value);
          }}
          className="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      )}

      {mode === 'monthly' && (
        <input
          type="month"
          max={currentMonth}
          value={month}
          onChange={(e) => {
            if (e.target.value && e.target.value <= currentMonth) onChangeMonth(e.target.value);
          }}
          className="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      )}

      {mode === 'yearly' && (
        <select
          value={year}
          onChange={(e) => onChangeYear(e.target.value)}
          className="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}

      <button
        type="button"
        disabled={!canGoNext}
        aria-label="Next period"
        onClick={() => {
          if (!canGoNext) return;
          if (mode === 'daily') {
            const n = shiftDate(date, 1);
            onChangeDate(n <= today ? n : today);
          } else if (mode === 'monthly') {
            const n = shiftMonth(month, 1);
            onChangeMonth(n <= currentMonth ? n : currentMonth);
          } else {
            onChangeYear(String(Math.min(Number(currentYear), Number(year) + 1)));
          }
        }}
        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 transition ${
          canGoNext
            ? 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 shadow-sm cursor-pointer'
            : 'bg-slate-100 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 opacity-45 cursor-not-allowed'
        }`}
      >
        <svg className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {canGoNext && (
        <button
          type="button"
          onClick={() => {
            if (mode === 'daily') onChangeDate(today);
            else if (mode === 'monthly') onChangeMonth(currentMonth);
            else onChangeYear(currentYear);
          }}
          className="h-8 sm:h-9 px-2.5 rounded-lg sm:rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0 transition cursor-pointer"
        >
          {mode === 'daily' ? 'Today' : 'Now'}
        </button>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  const today = getTodayISO();
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  // Primary section tab
  const [section, setSection] = useState<SectionTab>('overview');

  // Independent state for Overview
  const [ov, setOv] = useState<PeriodState>({
    period: 'monthly',
    date: today,
    month: currentMonth,
    year: currentYear,
  });

  // Independent state for Parties & Items
  const [piSubTab, setPiSubTab] = useState<BreakdownSubTab>('parties');
  const [pi, setPi] = useState<PeriodState>({
    period: 'monthly',
    date: today,
    month: currentMonth,
    year: currentYear,
  });

  // Independent state for Reports
  const [rpMode, setRpMode] = useState<ReportPeriod>('monthly');
  const [rpDate, setRpDate] = useState<string>(today);
  const [rpMonth, setRpMonth] = useState<string>(currentMonth);
  const [rpYear, setRpYear] = useState<string>(currentYear);

  const khataState = useKhataStore((s) => s.khataState);
  const transactions: any[] = useMemo(
    () => (Array.isArray(khataState?.transactions) ? khataState.transactions : []),
    [khataState],
  );
  const products: any[] = useMemo(
    () => (Array.isArray(khataState?.products) ? khataState.products : []).filter((p) => p?.isActive !== false),
    [khataState],
  );
  const taxCfg = useMemo(
    () => khataState?.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' },
    [khataState],
  );

  const businessName = String(
    khataState?.business?.name || khataState?.businessName || (khataState?.hasBusiness === false ? 'Personal Khata' : 'Denapawna'),
  ).trim() || 'Denapawna';

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    const curY = Number(currentYear);
    for (let y = curY - 4; y <= curY; y++) years.add(y);
    for (const t of transactions) {
      const y = Number(String(t.date || '').slice(0, 4));
      if (y >= 1970 && y <= curY) years.add(y);
    }
    return Array.from(years).sort((a, b) => a - b).map(String);
  }, [transactions, currentYear]);

  // ---------------- OVERVIEW DATA (independent) ----------------
  const overview = useMemo(() => {
    const { label: periodLabel, fileTag } = getPeriodLabel(ov, today);
    const filtered = transactions.filter((t) => matchesPeriod(t.date, ov));
    const stats = aggregateTransactions(filtered, taxCfg, fileTag, periodLabel);

    const totalFlow = stats.moneyIn + stats.moneyOut;
    const inPct = totalFlow > 0 ? Math.round((stats.moneyIn / totalFlow) * 100) : 0;
    const outPct = totalFlow > 0 ? 100 - inPct : 0;
    const avgEntry = stats.count > 0 ? totalFlow / stats.count : 0;

    const trend: Array<{ label: string; sell: number; purchase: number }> = [];
    if (ov.period === 'daily') {
      for (let i = -6; i <= 0; i++) {
        const d = shiftDate(ov.date, i);
        const dayTxs = transactions.filter((t) => !t.isDueSettlement && t.date === d);
        trend.push({
          label: d.slice(8, 10),
          sell: dayTxs.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount || 0), 0),
          purchase: dayTxs.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount || 0), 0),
        });
      }
    } else if (ov.period === 'monthly') {
      const [yr, mo] = ov.month.split('-').map(Number);
      const maxDay = ov.month === currentMonth
        ? Number(today.slice(8, 10))
        : (yr && mo ? new Date(yr, mo, 0).getDate() : 30);
      for (let day = 1; day <= maxDay; day++) {
        const iso = `${ov.month}-${String(day).padStart(2, '0')}`;
        const dayTxs = transactions.filter((t) => !t.isDueSettlement && t.date === iso);
        trend.push({
          label: String(day).padStart(2, '0'),
          sell: dayTxs.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount || 0), 0),
          purchase: dayTxs.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount || 0), 0),
        });
      }
    } else if (ov.period === 'yearly') {
      for (const r of buildMonthlyBreakdown(transactions, taxCfg, ov.year, today)) {
        trend.push({ label: r.label.split(' ')[0] || r.label, sell: r.sellTotal, purchase: r.purchaseTotal });
      }
    } else {
      for (const r of buildYearlyBreakdown(transactions, taxCfg, yearOptions, today)) {
        trend.push({ label: r.label, sell: r.sellTotal, purchase: r.purchaseTotal });
      }
    }
    const maxTrend = Math.max(1, ...trend.map((b) => Math.max(b.sell, b.purchase)));

    const modeMap = new Map<string, { amount: number; count: number }>();
    for (const t of transactions) {
      const payments = Array.isArray(t.payments) ? t.payments.filter((p: any) => Number(p.amount) > 0) : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const pDate = String(p.date || t.date || '');
          if (!matchesPeriod(pDate, ov)) continue;
          const mode = String(p.mode || 'Other').trim() || 'Other';
          if (mode.toLowerCase() === 'credit') continue;
          const prev = modeMap.get(mode) || { amount: 0, count: 0 };
          modeMap.set(mode, { amount: prev.amount + Number(p.amount || 0), count: prev.count + 1 });
        }
      } else if (matchesPeriod(t.date, ov)) {
        const mode = String(t.mode || 'Other').trim() || 'Other';
        if (mode.toLowerCase() === 'credit') continue;
        const prev = modeMap.get(mode) || { amount: 0, count: 0 };
        modeMap.set(mode, { amount: prev.amount + Number(t.amount || 0), count: prev.count + 1 });
      }
    }
    const modeTotal = Array.from(modeMap.values()).reduce((s, m) => s + m.amount, 0);
    const modes = Array.from(modeMap.entries())
      .map(([mode, info]) => ({
        mode,
        amount: info.amount,
        count: info.count,
        pct: modeTotal > 0 ? Math.round((info.amount / modeTotal) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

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
      stockCostValue += p.stockValue !== undefined && Number(p.stockValue) > 0 ? Number(p.stockValue) : qty * buyCost;
      stockSaleValue += qty * sellRate;
      const reorder = p.reorderLevel !== undefined ? Number(p.reorderLevel) : 5;
      if (qty <= reorder) lowStockItems.push(String(p.name || 'Item'));
      const batches = Array.isArray(p.batches) ? p.batches : [];
      for (const b of batches) {
        if (b?.status === 'active' && Number(b.remainingQty) > 0.0005) {
          activeBatches += 1;
          if (b.expiryDate && String(b.expiryDate) <= in30Days) expiringSoon += 1;
        }
      }
    }

    return {
      periodLabel,
      fileTag,
      filtered,
      ...stats,
      inPct,
      outPct,
      avgEntry,
      trend,
      maxTrend,
      modes,
      stockCostValue,
      stockSaleValue,
      potentialMargin: stockSaleValue - stockCostValue,
      activeBatches,
      expiringSoon,
      lowStockItems,
      productCount: products.length,
    };
  }, [transactions, products, taxCfg, ov, today, currentMonth, yearOptions]);

  // ---------------- PARTIES & ITEMS DATA (independent) ----------------
  const breakdown = useMemo(() => {
    const { label: periodLabel, fileTag } = getPeriodLabel(pi, today);
    const filtered = transactions.filter((t) => matchesPeriod(t.date, pi));

    const customerMap = new Map<string, { name: string; email: string; total: number; count: number; due: number }>();
    const supplierMap = new Map<string, { name: string; email: string; total: number; count: number; due: number }>();
    const sellProdMap = new Map<string, { name: string; unit: string; qty: number; value: number; profit: number }>();
    const buyProdMap = new Map<string, { name: string; unit: string; qty: number; value: number }>();

    for (const t of filtered) {
      if (t.isDueSettlement) continue;
      const amt = Number(t.amount || 0);
      const pending = getPendingDue(t);
      const pKey = String(t.partyEmail || t.party || 'unknown').trim().toLowerCase();
      const pName = String(t.party || t.partyEmail || 'Unknown').trim();
      const pEmail = String(t.partyEmail || '').trim();

      if (t.type === 'out') {
        const prev = customerMap.get(pKey) || { name: pName, email: pEmail, total: 0, count: 0, due: 0 };
        prev.total += amt;
        prev.count += 1;
        prev.due += pending;
        customerMap.set(pKey, prev);
      } else {
        const prev = supplierMap.get(pKey) || { name: pName, email: pEmail, total: 0, count: 0, due: 0 };
        prev.total += amt;
        prev.count += 1;
        prev.due += pending;
        supplierMap.set(pKey, prev);
      }

      const items = Array.isArray(t.items) ? t.items : [];
      for (const it of items) {
        const iQty = Number(it?.qty || 0);
        const iVal = iQty * Number(it?.price || 0);
        const iKey = String(it?.itemId || it?.itemName || '').trim().toLowerCase();
        if (!iKey) continue;
        if (t.type === 'out') {
          const prev = sellProdMap.get(iKey) || { name: String(it?.itemName || 'Item'), unit: String(it?.unit || 'pcs'), qty: 0, value: 0, profit: 0 };
          prev.qty = Math.round((prev.qty + iQty) * 1000) / 1000;
          prev.value += iVal;
          prev.profit += Number(it?.profit || 0);
          sellProdMap.set(iKey, prev);
        } else {
          const prev = buyProdMap.get(iKey) || { name: String(it?.itemName || 'Item'), unit: String(it?.unit || 'pcs'), qty: 0, value: 0 };
          prev.qty = Math.round((prev.qty + iQty) * 1000) / 1000;
          prev.value += iVal;
          buyProdMap.set(iKey, prev);
        }
      }
    }

    return {
      periodLabel,
      fileTag,
      topCustomers: Array.from(customerMap.values()).sort((a, b) => b.total - a.total).slice(0, 10),
      topSuppliers: Array.from(supplierMap.values()).sort((a, b) => b.total - a.total).slice(0, 10),
      topSellProducts: Array.from(sellProdMap.values()).sort((a, b) => b.value - a.value).slice(0, 10),
      topBuyProducts: Array.from(buyProdMap.values()).sort((a, b) => b.value - a.value).slice(0, 10),
    };
  }, [transactions, pi, today]);

  // All-time Open Dues (always independent of period pickers)
  const openDues = useMemo(() => {
    const map = new Map<string, { key: string; name: string; email: string; kind: 'Collect' | 'Pay'; amount: number; entries: number; oldest: string }>();
    let totalCollect = 0;
    let totalPay = 0;
    for (const t of transactions) {
      const pending = getPendingDue(t);
      if (pending <= 0.004) continue;
      const isCollect = t.type === 'out';
      if (isCollect) totalCollect += pending;
      else totalPay += pending;
      const pKey = String(t.partyEmail || t.party || 'unknown').trim().toLowerCase();
      const mapKey = `${isCollect ? 'c' : 'p'}:${pKey}`;
      const d = String(t.date || '');
      const prev = map.get(mapKey) || {
        key: mapKey,
        name: String(t.party || t.partyEmail || 'Unknown').trim(),
        email: String(t.partyEmail || '').trim(),
        kind: isCollect ? 'Collect' : 'Pay',
        amount: 0,
        entries: 0,
        oldest: d,
      };
      prev.amount = Math.round((prev.amount + pending) * 100) / 100;
      prev.entries += 1;
      if (d && (!prev.oldest || d < prev.oldest)) prev.oldest = d;
      map.set(mapKey, prev);
    }
    return {
      totalCollect: Math.round(totalCollect * 100) / 100,
      totalPay: Math.round(totalPay * 100) / 100,
      list: Array.from(map.values()).sort((a, b) => b.amount - a.amount),
    };
  }, [transactions]);

  // ---------------- REPORTS DATA (independent) ----------------
  const reportData = useMemo(() => {
    const rpMonthLabel = new Date(`${rpMonth}-01T00:00:00`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    if (rpMode === 'daily') {
      const dayLabel = rpDate === today ? `Today • ${rpDate}` : rpDate;
      const dayTxs = transactions.filter((t) => String(t.date || '') === rpDate);
      const active = aggregateTransactions(dayTxs, taxCfg, rpDate, dayLabel);
      const monthKey = rpDate.slice(0, 7);
      const monthLabel = new Date(`${monthKey}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      const rows = buildDailyBreakdown(transactions, taxCfg, monthKey, today);
      const total = sumPeriodRows(rows, monthKey, monthLabel);
      return {
        title: 'Daily Report',
        periodLabel: dayLabel,
        fileTag: rpDate,
        active,
        activeTxs: dayTxs,
        breakdownTitle: `Day-by-Day • ${monthLabel}`,
        breakdownFile: `denapawna-daily-report-${monthKey}.csv`,
        rows,
        total,
        emptyText: `No entries recorded in ${monthLabel}.`,
      };
    }

    if (rpMode === 'monthly') {
      const mTxs = transactions.filter((t) => String(t.date || '').startsWith(rpMonth));
      const active = aggregateTransactions(mTxs, taxCfg, rpMonth, rpMonthLabel);
      const yrKey = rpMonth.slice(0, 4);
      const rows = buildMonthlyBreakdown(transactions, taxCfg, yrKey, today);
      const total = sumPeriodRows(rows, yrKey, `Year ${yrKey}`);
      return {
        title: 'Monthly Report',
        periodLabel: rpMonthLabel,
        fileTag: rpMonth,
        active,
        activeTxs: mTxs,
        breakdownTitle: `Month-by-Month • ${yrKey}`,
        breakdownFile: `denapawna-monthly-report-${yrKey}.csv`,
        rows,
        total,
        emptyText: `No months available for ${yrKey}.`,
      };
    }

    const yTxs = transactions.filter((t) => String(t.date || '').startsWith(rpYear));
    const active = aggregateTransactions(yTxs, taxCfg, rpYear, `Year ${rpYear}`);
    const rows = buildYearlyBreakdown(transactions, taxCfg, yearOptions, today);
    const total = sumPeriodRows(rows, 'all-years', 'All Years');
    return {
      title: 'Yearly Report',
      periodLabel: `Year ${rpYear}`,
      fileTag: rpYear,
      active,
      activeTxs: yTxs,
      breakdownTitle: 'Year-by-Year • All Years',
      breakdownFile: `denapawna-yearly-report-${today}.csv`,
      rows,
      total,
      emptyText: 'No yearly records yet.',
    };
  }, [transactions, taxCfg, rpMode, rpDate, rpMonth, rpYear, today, yearOptions]);

  // ---------------- EXPORT HELPERS ----------------
  const exportTxListCsv = (txs: any[], tag: string) => {
    downloadCsv(
      `denapawna-transactions-${tag}.csv`,
      ['Date', 'Time', 'Type', 'Party', 'Email', 'Items', 'Subtotal', 'Discount', 'Amount', 'Paid', 'Pending Due', 'Modes', 'Notes'],
      txs.map((t: any) => {
        const typeLabel = t.isDueSettlement
          ? (ledgerSign(t) > 0 ? 'Due Collected' : 'Due Paid')
          : (t.type === 'out' ? 'Sell' : 'Purchase');
        const itemsStr = Array.isArray(t.items) ? t.items.map((i: any) => `${i.itemName} (${i.qty})`).join('; ') : '';
        return [
          t.date || '',
          t.time || '',
          typeLabel,
          t.party || '',
          t.partyEmail || '',
          itemsStr,
          t.subtotal ?? t.amount ?? 0,
          t.discount?.amount ?? 0,
          t.amount ?? 0,
          t.paidAmount ?? t.amount ?? 0,
          getPendingDue(t),
          t.mode || '',
          t.notes || '',
        ];
      }),
    );
  };

  const exportDuesCsv = () => {
    downloadCsv(
      `denapawna-dues-${today}.csv`,
      ['Type', 'Party', 'Email', 'Pending Amount', 'Entries', 'Oldest Date'],
      openDues.list.map((d) => [d.kind, d.name, d.email, d.amount, d.entries, d.oldest]),
    );
  };

  const exportStockCsv = () => {
    downloadCsv(
      `denapawna-stock-${today}.csv`,
      ['Name', 'SKU', 'Barcode', 'Category', 'Source', 'Manufacturer', 'Qty', 'Unit', 'Avg Buy Rate', 'Sell Rate', 'MRP', 'Stock Value', 'Reorder Level', 'Status'],
      products.map((p: any) => {
        const qty = Number(p.qty || 0);
        const reorder = Number(p.reorderLevel ?? 5);
        return [
          p.name || '',
          p.sku || '',
          p.barcode || '',
          p.category || '',
          p.sourceType || 'local',
          p.manufacturer || '',
          qty,
          p.unit || 'pcs',
          p.avgPurchaseRate ?? p.purchaseRate ?? 0,
          p.sellingRate ?? p.price ?? 0,
          p.mrp ?? 0,
          p.stockValue ?? 0,
          reorder,
          qty <= 0 ? 'Out of Stock' : qty <= reorder ? 'Low Stock' : 'In Stock',
        ];
      }),
    );
  };

  const exportBreakdownCsv = () => {
    const dataRows = reportData.rows.map(periodRowToCsv);
    if (dataRows.length > 0) {
      dataRows.push(periodRowToCsv({ ...reportData.total, label: 'TOTAL' }));
    }
    downloadCsv(reportData.breakdownFile, BREAKDOWN_CSV_HEADERS, dataRows);
  };

  const exportTaxCsv = () => {
    const r = reportData.active;
    downloadCsv(
      `denapawna-tax-${reportData.fileTag}.csv`,
      ['Metric', 'Value'],
      [
        ['Period', r.label],
        ['Tax Label', taxCfg.label || 'GST'],
        ['GSTIN', taxCfg.number || ''],
        ['Mode', taxCfg.mode || 'exclusive'],
        ['Rate (%)', taxCfg.rate || 0],
        ['Tax on Sell', r.taxSell],
        ['Tax on Purchase', r.taxPurchase],
        ['Net Tax Payable', Math.round((r.taxSell - r.taxPurchase) * 100) / 100],
      ],
    );
  };

  const handleHeaderCsv = () => {
    if (section === 'overview') exportTxListCsv(overview.filtered, overview.fileTag);
    else if (section === 'breakdown') {
      if (piSubTab === 'dues') exportDuesCsv();
      else if (piSubTab === 'parties') {
        downloadCsv(
          `denapawna-parties-${breakdown.fileTag}.csv`,
          ['Role', 'Name', 'Email', 'Bills', 'Total', 'Pending Due'],
          [
            ...breakdown.topCustomers.map((p) => ['Customer', p.name, p.email, p.count, p.total, p.due]),
            ...breakdown.topSuppliers.map((p) => ['Supplier', p.name, p.email, p.count, p.total, p.due]),
          ],
        );
      } else {
        downloadCsv(
          `denapawna-items-${breakdown.fileTag}.csv`,
          ['Side', 'Item', 'Unit', 'Qty', 'Value', 'Profit'],
          [
            ...breakdown.topSellProducts.map((p) => ['Sell', p.name, p.unit, p.qty, p.value, p.profit]),
            ...breakdown.topBuyProducts.map((p) => ['Purchase', p.name, p.unit, p.qty, p.value, '']),
          ],
        );
      }
    } else {
      exportPeriodSummaryCsv(`denapawna-${rpMode}-${reportData.fileTag}.csv`, reportData.active);
    }
  };

  const handleBreakdownRowTap = (row: PeriodReportRow) => {
    if (rpMode === 'daily') setRpDate(row.key);
    else if (rpMode === 'monthly') setRpMonth(row.key);
    else setRpYear(row.key);
  };

  const handlePrintActiveReport = () => {
    printPeriodReport({
      businessName,
      title: reportData.title,
      periodLabel: reportData.periodLabel,
      summary: reportData.active,
      breakdownTitle: reportData.breakdownTitle,
      rows: reportData.rows,
      taxLabel: taxCfg.label || 'GST',
    });
  };

  return (
    <SecondaryPageLayout
      id="view-analytics"
      title="Analytics & Reports"
      subtitle="Charts & reports"
      backView="ledger"
      actions={
        <button
          type="button"
          onClick={handleHeaderCsv}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-sm transition cursor-pointer shrink-0"
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
          </svg>
          <span>CSV</span>
        </button>
      }
    >
      {/* PRIMARY SECTION TABS — each section manages its own independent period */}
      <div className="grid grid-cols-3 gap-0.5 p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80">
        {SECTION_TABS.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`py-2 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* ================= 1. OVERVIEW (independent period) ================= */}
      {section === 'overview' && (
        <div className="space-y-2.5 sm:space-y-3">
          {/* Overview Period Controls */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              {PERIOD_OPTIONS.map((t) => {
                const active = ov.period === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOv((prev) => ({ ...prev, period: t.id }))}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            {ov.period !== 'overall' && (
              <PeriodPicker
                mode={ov.period}
                date={ov.date}
                month={ov.month}
                year={ov.year}
                today={today}
                yearOptions={yearOptions}
                onChangeDate={(v) => setOv((p) => ({ ...p, date: v }))}
                onChangeMonth={(v) => setOv((p) => ({ ...p, month: v }))}
                onChangeYear={(v) => setOv((p) => ({ ...p, year: v }))}
              />
            )}
          </div>

          {/* NET CASHFLOW HERO */}
          <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Net Cashflow • {overview.periodLabel}
                </p>
                <p className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5 break-words ${overview.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {overview.netCashflow > 0 ? '+' : ''}{formatINR(overview.netCashflow)}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                {overview.count} {overview.count === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <div className="px-2.5 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40">
                <p className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Sell ({overview.sellCount})</p>
                <p className="text-xs sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 break-words">+{formatINR(overview.sellTotal)}</p>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/40">
                <p className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400">Purchase ({overview.purchaseCount})</p>
                <p className="text-xs sm:text-base font-extrabold text-rose-700 dark:text-rose-300 break-words">-{formatINR(overview.purchaseTotal)}</p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                {overview.inPct > 0 && <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${overview.inPct}%` }} />}
                {overview.outPct > 0 && <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${overview.outPct}%` }} />}
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold">
                <span className="text-emerald-600 dark:text-emerald-400">In {overview.inPct}% • {formatINR(overview.moneyIn)}</span>
                <span className="text-rose-600 dark:text-rose-400">Out {overview.outPct}% • {formatINR(overview.moneyOut)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-400">Collect</span>
                <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">{formatINR(overview.pendingCollect)}</span>
              </div>
              <div className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-400">Pay</span>
                <span className="text-[11px] font-extrabold text-rose-700 dark:text-rose-400">{formatINR(overview.pendingPay)}</span>
              </div>
            </div>
          </div>

          {/* KEY METRICS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Gross Profit</p>
              <p className={`text-sm sm:text-lg font-extrabold mt-0.5 break-words ${overview.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {formatINR(overview.grossProfit)}
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Margin</p>
              <p className={`text-sm sm:text-lg font-extrabold mt-0.5 ${overview.profitMargin >= 0 ? 'text-teal-600 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {overview.profitMargin}%
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Discounts</p>
              <p className="text-sm sm:text-lg font-extrabold mt-0.5 text-amber-600 dark:text-amber-400 break-words">
                {formatINR(overview.totalDiscounts)}
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Avg Entry</p>
              <p className="text-sm sm:text-lg font-extrabold mt-0.5 break-words">{formatINR(overview.avgEntry)}</p>
            </div>
          </div>

          {/* TREND BAR CHART */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {ov.period === 'daily' ? '7-Day Trend' : ov.period === 'monthly' ? 'Daily Trend' : ov.period === 'yearly' ? 'Monthly Trend' : 'Yearly Trend'}
              </h3>
              <div className="flex items-center gap-2 text-[9px] font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2 h-2 rounded-sm bg-emerald-500" />Sell</span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="w-2 h-2 rounded-sm bg-rose-500" />Purchase</span>
              </div>
            </div>
            <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar pt-2 pb-1">
              {overview.trend.map((b) => {
                const sellH = b.sell > 0 ? Math.max(4, Math.round((b.sell / overview.maxTrend) * 68)) : 2;
                const purH = b.purchase > 0 ? Math.max(4, Math.round((b.purchase / overview.maxTrend) * 68)) : 2;
                return (
                  <div key={b.label} className="flex flex-col items-center gap-1 shrink-0 min-w-[26px]" title={`${b.label}: Sell ${formatINR(b.sell)} / Purchase ${formatINR(b.purchase)}`}>
                    <div className="h-[72px] flex items-end gap-0.5">
                      <div className={`w-2 rounded-t-sm transition-all ${b.sell > 0 ? 'bg-emerald-500' : 'bg-slate-100 dark:bg-slate-800'}`} style={{ height: `${sellH}px` }} />
                      <div className={`w-2 rounded-t-sm transition-all ${b.purchase > 0 ? 'bg-rose-500' : 'bg-slate-100 dark:bg-slate-800'}`} style={{ height: `${purH}px` }} />
                    </div>
                    <span className="text-[9px] font-bold text-slate-400 leading-none">{b.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[9px] text-slate-400 px-0.5">
              <span>Peak: {formatCompactINR(overview.maxTrend)}</span>
              <span>Swipe to scroll</span>
            </div>
          </div>

          {/* PAYMENT MODES */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Payment Modes</h3>
              {(overview.dueCollected > 0 || overview.duePaid > 0) && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  {overview.dueCollected > 0 ? `Collected ${formatINR(overview.dueCollected)}` : ''}
                  {overview.dueCollected > 0 && overview.duePaid > 0 ? ' • ' : ''}
                  {overview.duePaid > 0 ? `Paid ${formatINR(overview.duePaid)}` : ''}
                </span>
              )}
            </div>
            {overview.modes.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">No settled payments in this period.</p>
            ) : (
              <div className="space-y-2">
                {overview.modes.map((m) => (
                  <div key={m.mode} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-200">{m.mode} <span className="font-medium text-slate-400">({m.count})</span></span>
                      <span className="font-extrabold whitespace-nowrap">{formatINR(m.amount)} <span className="text-[10px] font-semibold text-slate-400">{m.pct}%</span></span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${m.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* INVENTORY HEALTH */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Inventory Health</h3>
              <span className="text-[10px] font-semibold text-slate-400">{overview.productCount} items • {overview.activeBatches} batches</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Stock Cost</p>
                <p className="text-sm font-extrabold mt-0.5 text-emerald-600 dark:text-emerald-400 break-words">{formatINR(overview.stockCostValue)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Sale Value</p>
                <p className="text-sm font-extrabold mt-0.5 text-indigo-600 dark:text-indigo-400 break-words">{formatINR(overview.stockSaleValue)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Est. Margin</p>
                <p className={`text-sm font-extrabold mt-0.5 break-words ${overview.potentialMargin >= 0 ? 'text-teal-600 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(overview.potentialMargin)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Alerts</p>
                <p className={`text-xs font-extrabold mt-1 ${overview.lowStockItems.length > 0 || overview.expiringSoon > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {overview.lowStockItems.length} low{overview.expiringSoon > 0 ? ` • ${overview.expiringSoon} exp` : ''}
                </p>
              </div>
            </div>
            {overview.lowStockItems.length > 0 && (
              <p className="text-[10px] text-amber-700 dark:text-amber-400 px-1 break-words">
                Low: {overview.lowStockItems.slice(0, 6).join(', ')}{overview.lowStockItems.length > 6 ? ` +${overview.lowStockItems.length - 6}` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ================= 2. PARTIES & ITEMS (independent period) ================= */}
      {section === 'breakdown' && (
        <div className="space-y-2.5 sm:space-y-3">
          {/* Sub-section switch */}
          <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            {BREAKDOWN_SUB_TABS.map((b) => {
              const active = piSubTab === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setPiSubTab(b.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>

          {/* Independent Period Picker (hidden for All-Time Open Dues) */}
          {piSubTab !== 'dues' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {PERIOD_OPTIONS.map((t) => {
                  const active = pi.period === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPi((prev) => ({ ...prev, period: t.id }))}
                      className={`py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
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
              {pi.period !== 'overall' && (
                <PeriodPicker
                  mode={pi.period}
                  date={pi.date}
                  month={pi.month}
                  year={pi.year}
                  today={today}
                  yearOptions={yearOptions}
                  onChangeDate={(v) => setPi((p) => ({ ...p, date: v }))}
                  onChangeMonth={(v) => setPi((p) => ({ ...p, month: v }))}
                  onChangeYear={(v) => setPi((p) => ({ ...p, year: v }))}
                />
              )}
            </div>
          )}

          {/* PARTIES */}
          {piSubTab === 'parties' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3">
              <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Top Customers (Sell)</h3>
                  <span className="text-[10px] font-semibold text-slate-400">{breakdown.periodLabel}</span>
                </div>
                {breakdown.topCustomers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2 text-center">No customer sales in this period.</p>
                ) : (
                  <div className="space-y-1.5">
                    {breakdown.topCustomers.map((p) => (
                      <div key={p.email || p.name} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold break-words">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{p.count} {p.count === 1 ? 'bill' : 'bills'}{p.due > 0 ? ` • Due ${formatINR(p.due)}` : ''}</p>
                        </div>
                        <p className="font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">+{formatINR(p.total)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">Top Suppliers (Purchase)</h3>
                  <span className="text-[10px] font-semibold text-slate-400">{breakdown.periodLabel}</span>
                </div>
                {breakdown.topSuppliers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2 text-center">No supplier purchases in this period.</p>
                ) : (
                  <div className="space-y-1.5">
                    {breakdown.topSuppliers.map((p) => (
                      <div key={p.email || p.name} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold break-words">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{p.count} {p.count === 1 ? 'bill' : 'bills'}{p.due > 0 ? ` • Due ${formatINR(p.due)}` : ''}</p>
                        </div>
                        <p className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0">-{formatINR(p.total)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ITEMS */}
          {piSubTab === 'items' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3">
              <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Top Selling Items</h3>
                  <span className="text-[10px] font-semibold text-slate-400">{breakdown.periodLabel}</span>
                </div>
                {breakdown.topSellProducts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2 text-center">No items sold in this period.</p>
                ) : (
                  <div className="space-y-1.5">
                    {breakdown.topSellProducts.map((p) => (
                      <div key={p.name + p.unit} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold break-words">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{p.qty} {p.unit} sold</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-extrabold">{formatINR(p.value)}</p>
                          <p className={`text-[10px] font-bold ${p.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>Profit {formatINR(p.profit)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">Top Purchased Items</h3>
                  <span className="text-[10px] font-semibold text-slate-400">{breakdown.periodLabel}</span>
                </div>
                {breakdown.topBuyProducts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2 text-center">No items purchased in this period.</p>
                ) : (
                  <div className="space-y-1.5">
                    {breakdown.topBuyProducts.map((p) => (
                      <div key={p.name + p.unit} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold break-words">{p.name}</p>
                          <p className="text-[10px] text-slate-400">{p.qty} {p.unit} bought</p>
                        </div>
                        <p className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0">{formatINR(p.value)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ALL-TIME OPEN DUES */}
          {piSubTab === 'dues' && (
            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">All Open Dues</h3>
                  <p className="text-[10px] text-slate-400">All unpaid balances</p>
                </div>
                <button type="button" onClick={exportDuesCsv} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer shrink-0">CSV</button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="px-2.5 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40">
                  <p className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-400">To Collect</p>
                  <p className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 break-words">{formatINR(openDues.totalCollect)}</p>
                </div>
                <div className="px-2.5 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/40">
                  <p className="text-[9px] font-bold uppercase text-rose-700 dark:text-rose-400">To Pay</p>
                  <p className="text-sm sm:text-base font-extrabold text-rose-700 dark:text-rose-300 break-words">{formatINR(openDues.totalPay)}</p>
                </div>
              </div>
              {openDues.list.length === 0 ? (
                <p className="text-xs text-slate-400 py-2 text-center">All dues are cleared.</p>
              ) : (
                <div className="space-y-1.5">
                  {openDues.list.map((d) => {
                    const msg = d.kind === 'Collect'
                      ? `Namaste ${d.name},\nReminder from *${businessName}*: your pending due balance is *${formatINR(d.amount)}*.\nKindly settle when convenient. Thank you!`
                      : `Namaste ${d.name},\nNote from *${businessName}*: pending payable balance is *${formatINR(d.amount)}*. Thank you!`;
                    const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
                    return (
                      <div key={d.key} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold break-words">{d.name}</p>
                          <p className="text-[10px] text-slate-400">{d.entries} {d.entries === 1 ? 'due' : 'dues'}{d.oldest ? ` • Oldest ${d.oldest}` : ''}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p className={`font-extrabold ${d.kind === 'Collect' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(d.amount)}</p>
                            <p className="text-[9px] font-bold uppercase text-slate-400">{d.kind}</p>
                          </div>
                          {d.kind === 'Collect' && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold transition shrink-0"
                            >
                              Remind
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= 3. REPORTS (single independent control bar) ================= */}
      {section === 'reports' && (
        <div className="space-y-2.5 sm:space-y-3">
          {/* ONE clean mode bar + ONE matching picker */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              {REPORT_MODE_OPTIONS.map((rt) => {
                const active = rpMode === rt.id;
                return (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setRpMode(rt.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {rt.label}
                  </button>
                );
              })}
            </div>
            <PeriodPicker
              mode={rpMode}
              date={rpDate}
              month={rpMonth}
              year={rpYear}
              today={today}
              yearOptions={yearOptions}
              onChangeDate={setRpDate}
              onChangeMonth={setRpMonth}
              onChangeYear={setRpYear}
            />
          </div>

          {/* ACTIVE REPORT SUMMARY CARD */}
          <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold uppercase tracking-wider">
                  {reportData.title}
                </span>
                <p className="text-sm sm:text-base font-extrabold mt-1 break-words">{reportData.periodLabel}</p>
                <p className="text-[10px] text-slate-400">{reportData.active.count} {reportData.active.count === 1 ? 'entry' : 'entries'}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintActiveReport}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => exportPeriodSummaryCsv(`denapawna-${rpMode}-${reportData.fileTag}.csv`, reportData.active)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <div className="px-2.5 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25">
                <p className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Sell ({reportData.active.sellCount})</p>
                <p className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-300 break-words">+{formatINR(reportData.active.sellTotal)}</p>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/25">
                <p className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400">Purchase ({reportData.active.purchaseCount})</p>
                <p className="text-xs sm:text-sm font-extrabold text-rose-700 dark:text-rose-300 break-words">-{formatINR(reportData.active.purchaseTotal)}</p>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <p className="text-[9px] font-bold uppercase text-slate-400">Profit ({reportData.active.profitMargin}%)</p>
                <p className={`text-xs sm:text-sm font-extrabold break-words ${reportData.active.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {formatINR(reportData.active.grossProfit)}
                </p>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <p className="text-[9px] font-bold uppercase text-slate-400">Net Cash</p>
                <p className={`text-xs sm:text-sm font-extrabold break-words ${reportData.active.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {reportData.active.netCashflow > 0 ? '+' : ''}{formatINR(reportData.active.netCashflow)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
              <div className="px-2 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                <span className="text-slate-500">Collected</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatINR(reportData.active.dueCollected)}</span>
              </div>
              <div className="px-2 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                <span className="text-slate-500">Paid</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">{formatINR(reportData.active.duePaid)}</span>
              </div>
              <div className="px-2 py-1.5 rounded-lg border border-amber-200/60 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between gap-1">
                <span className="text-amber-700 dark:text-amber-400">Due Collect</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatINR(reportData.active.pendingCollect)}</span>
              </div>
              <div className="px-2 py-1.5 rounded-lg border border-amber-200/60 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between gap-1">
                <span className="text-amber-700 dark:text-amber-400">Due Pay</span>
                <span className="font-bold text-rose-700 dark:text-rose-400">{formatINR(reportData.active.pendingPay)}</span>
              </div>
            </div>
          </div>

          {/* PERIOD BREAKDOWN TABLE */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500 break-words">
                  {reportData.breakdownTitle}
                </h3>
                <p className="text-[10px] text-slate-400">Tap row to inspect</p>
              </div>
              <button
                type="button"
                onClick={exportBreakdownCsv}
                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer shrink-0"
              >
                Table CSV
              </button>
            </div>

            {reportData.rows.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">{reportData.emptyText}</p>
            ) : (
              <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
                <table className="w-full text-[11px] border-collapse min-w-[300px]">
                  <thead>
                    <tr className="text-[9px] uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-1.5 pr-2 text-left font-bold">Period</th>
                      <th className="py-1.5 px-1 text-right font-bold">Sell</th>
                      <th className="py-1.5 px-1 text-right font-bold">Purchase</th>
                      <th className="py-1.5 pl-1 text-right font-bold">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportData.rows.map((row) => {
                      const isActive = row.key === reportData.fileTag;
                      return (
                        <tr
                          key={row.key}
                          onClick={() => handleBreakdownRowTap(row)}
                          className={`transition cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/35'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-2 pr-2 align-top">
                            <p className={`font-bold break-words ${isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-800 dark:text-slate-100'}`}>
                              {row.label}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {row.count} {row.count === 1 ? 'entry' : 'entries'} • Profit{' '}
                              <span className={row.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                                {formatCompactINR(row.grossProfit)}
                              </span>
                            </p>
                          </td>
                          <td className="py-2 px-1 text-right align-top font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {row.sellTotal > 0 ? `+${formatINR(row.sellTotal)}` : '—'}
                          </td>
                          <td className="py-2 px-1 text-right align-top font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            {row.purchaseTotal > 0 ? `-${formatINR(row.purchaseTotal)}` : '—'}
                          </td>
                          <td className={`py-2 pl-1 text-right align-top font-extrabold whitespace-nowrap ${row.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {row.netCashflow === 0 ? '₹0' : `${row.netCashflow > 0 ? '+' : ''}${formatINR(row.netCashflow)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 font-extrabold">
                      <td className="py-2 pr-2">
                        <p>Total</p>
                        <p className="text-[9px] text-slate-500 font-semibold">
                          {reportData.total.count} entries • {reportData.total.profitMargin}% margin
                        </p>
                      </td>
                      <td className="py-2 px-1 text-right text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        +{formatINR(reportData.total.sellTotal)}
                      </td>
                      <td className="py-2 px-1 text-right text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        -{formatINR(reportData.total.purchaseTotal)}
                      </td>
                      <td className={`py-2 pl-1 text-right whitespace-nowrap ${reportData.total.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {reportData.total.netCashflow > 0 ? '+' : ''}{formatINR(reportData.total.netCashflow)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* P&L + TAX (strictly scoped to Reports selection) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Profit &amp; Loss</h3>
                <button type="button" onClick={() => exportPeriodSummaryCsv(`denapawna-pnl-${reportData.fileTag}.csv`, reportData.active)} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer">CSV</button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="flex justify-between py-1.5"><span className="text-slate-500">Total Sell</span><span className="font-extrabold text-emerald-600 dark:text-emerald-400">+{formatINR(reportData.active.sellTotal)}</span></div>
                <div className="flex justify-between py-1.5"><span className="text-slate-500">Total Purchase</span><span className="font-extrabold text-rose-600 dark:text-rose-400">-{formatINR(reportData.active.purchaseTotal)}</span></div>
                <div className="flex justify-between py-1.5"><span className="text-slate-500">COGS</span><span className="font-bold">{formatINR(reportData.active.cogs)}</span></div>
                <div className="flex justify-between py-1.5"><span className="text-slate-500">Sell Discounts</span><span className="font-bold text-amber-600 dark:text-amber-400">-{formatINR(reportData.active.sellDiscounts)}</span></div>
                <div className="flex justify-between py-2 text-sm"><span className="font-extrabold">Gross Profit ({reportData.active.profitMargin}%)</span><span className={`font-extrabold ${reportData.active.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(reportData.active.grossProfit)}</span></div>
              </div>
            </div>

            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Tax ({taxCfg.label || 'GST'})</h3>
                <button type="button" onClick={exportTaxCsv} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer">CSV</button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="flex justify-between py-1.5"><span className="text-slate-500">Tax on Sell</span><span className="font-bold">{formatINR(reportData.active.taxSell)}</span></div>
                <div className="flex justify-between py-1.5"><span className="text-slate-500">Tax on Purchase</span><span className="font-bold">{formatINR(reportData.active.taxPurchase)}</span></div>
                <div className="flex justify-between py-2 text-sm"><span className="font-extrabold">Net Tax Payable</span><span className="font-extrabold text-indigo-600 dark:text-indigo-400">{formatINR(reportData.active.taxSell - reportData.active.taxPurchase)}</span></div>
              </div>
            </div>
          </div>

          {/* EXPORT CENTER */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { title: 'Transactions', desc: `${reportData.activeTxs.length} entries (${reportData.periodLabel})`, action: () => exportTxListCsv(reportData.activeTxs, reportData.fileTag) },
              { title: 'Open Dues', desc: `${openDues.list.length} unpaid party dues`, action: exportDuesCsv },
              { title: 'Stock Valuation', desc: `${products.length} active products`, action: exportStockCsv },
            ].map((r) => (
              <button
                key={r.title}
                type="button"
                onClick={r.action}
                className="p-3 rounded-2xl bg-white hover:bg-emerald-50/60 dark:bg-slate-900 dark:hover:bg-emerald-950/25 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-2 text-left transition cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold">{r.title}</p>
                  <p className="text-[10px] text-slate-500 break-words">{r.desc}</p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold shrink-0">CSV</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </SecondaryPageLayout>
  );
}
