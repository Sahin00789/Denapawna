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

type AnalyticsTab = 'daily' | 'monthly' | 'yearly' | 'overall';
type SectionTab = 'overview' | 'breakdown' | 'reports';

const PERIOD_TABS: { id: AnalyticsTab; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'overall', label: 'Overall' },
];

const SECTION_TABS: { id: SectionTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'breakdown', label: 'Parties & Items' },
  { id: 'reports', label: 'Reports' },
];

const REPORT_PERIOD_TABS: { id: ReportPeriod; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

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

  const [tab, setTab] = useState<AnalyticsTab>('monthly');
  const [section, setSection] = useState<SectionTab>('overview');
  const [reportView, setReportView] = useState<ReportPeriod>('monthly');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const khataState = useKhataStore((s) => s.khataState);

  const yearOptions = useMemo(() => {
    const transactions: any[] = Array.isArray(khataState?.transactions) ? khataState.transactions : [];
    const years = new Set<number>();
    const curY = Number(currentYear);
    for (let y = curY - 4; y <= curY; y++) years.add(y);
    for (const t of transactions) {
      const y = Number(String(t.date || '').slice(0, 4));
      if (y >= 1970 && y <= curY) years.add(y);
    }
    if (Number(selectedYear) <= curY) years.add(Number(selectedYear));
    return Array.from(years).sort((a, b) => a - b).map(String);
  }, [khataState, currentYear, selectedYear]);

  const canGoNext =
    (tab === 'daily' && selectedDate < today) ||
    (tab === 'monthly' && selectedMonth < currentMonth) ||
    (tab === 'yearly' && Number(selectedYear) < Number(currentYear));

  const businessName = String(
    khataState?.business?.name || khataState?.businessName || (khataState?.hasBusiness === false ? 'Personal Khata' : 'Denapawna'),
  ).trim() || 'Denapawna';

  const summary = useMemo(() => {
    const transactions: any[] = Array.isArray(khataState?.transactions) ? khataState.transactions : [];
    const products: any[] = (Array.isArray(khataState?.products) ? khataState.products : [])
      .filter((p) => p?.isActive !== false);
    const taxCfg = khataState?.tax || { enabled: false, label: 'GST', rate: 0, mode: 'exclusive', number: '' };

    const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    let periodLabel = selectedDate === today ? `Today • ${selectedDate}` : selectedDate;
    let fileTag = selectedDate;
    if (tab === 'monthly') {
      periodLabel = monthLabel;
      fileTag = selectedMonth;
    } else if (tab === 'yearly') {
      periodLabel = `Year ${selectedYear}`;
      fileTag = selectedYear;
    } else if (tab === 'overall') {
      periodLabel = 'All Time';
      fileTag = 'overall';
    }

    const filtered = transactions.filter((t) =>
      matchesPeriod(t.date, tab, selectedDate, selectedMonth, selectedYear),
    );
    const periodStats = aggregateTransactions(filtered, taxCfg, fileTag, periodLabel);

    const totalFlow = periodStats.moneyIn + periodStats.moneyOut;
    const inPct = totalFlow > 0 ? Math.round((periodStats.moneyIn / totalFlow) * 100) : 0;
    const outPct = totalFlow > 0 ? 100 - inPct : 0;
    const avgEntry = periodStats.count > 0 ? totalFlow / periodStats.count : 0;

    // Dedicated Daily / Monthly / Yearly report summaries + breakdowns
    const dailyLabel = selectedDate === today ? `Today (${selectedDate})` : selectedDate;
    const dailyTxs = transactions.filter((t) => String(t.date || '') === selectedDate);
    const monthlyTxs = transactions.filter((t) => String(t.date || '').startsWith(selectedMonth));
    const yearlyTxs = transactions.filter((t) => String(t.date || '').startsWith(selectedYear));

    const dailyReport = aggregateTransactions(dailyTxs, taxCfg, selectedDate, dailyLabel);
    const monthlyReport = aggregateTransactions(monthlyTxs, taxCfg, selectedMonth, monthLabel);
    const yearlyReport = aggregateTransactions(yearlyTxs, taxCfg, selectedYear, `Year ${selectedYear}`);

    const dailyBreakdown = buildDailyBreakdown(transactions, taxCfg, selectedMonth, today);
    const dailyBreakdownTotal = sumPeriodRows(dailyBreakdown, selectedMonth, monthLabel);

    const monthlyBreakdown = buildMonthlyBreakdown(transactions, taxCfg, selectedYear, today);
    const monthlyBreakdownTotal = sumPeriodRows(monthlyBreakdown, selectedYear, `Year ${selectedYear}`);

    const yearlyBreakdown = buildYearlyBreakdown(transactions, taxCfg, yearOptions, today);
    const yearlyBreakdownTotal = sumPeriodRows(yearlyBreakdown, 'all-years', 'All Years');

    // Parties & products for selected period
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

    // All-time open dues
    const openDuesMap = new Map<string, { key: string; name: string; email: string; kind: 'Collect' | 'Pay'; amount: number; entries: number; oldest: string }>();
    let allOpenCollect = 0;
    let allOpenPay = 0;
    for (const t of transactions) {
      const pending = getPendingDue(t);
      if (pending <= 0.004) continue;
      const isCollect = t.type === 'out';
      if (isCollect) allOpenCollect += pending;
      else allOpenPay += pending;
      const pKey = String(t.partyEmail || t.party || 'unknown').trim().toLowerCase();
      const mapKey = `${isCollect ? 'c' : 'p'}:${pKey}`;
      const d = String(t.date || '');
      const prev = openDuesMap.get(mapKey) || {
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
      openDuesMap.set(mapKey, prev);
    }
    const openDuesList = Array.from(openDuesMap.values()).sort((a, b) => b.amount - a.amount);

    // Trend chart buckets
    const trend: Array<{ label: string; sell: number; purchase: number }> = [];
    if (tab === 'daily') {
      for (let i = -6; i <= 0; i++) {
        const d = shiftDate(selectedDate, i);
        const dayTxs = transactions.filter((t) => !t.isDueSettlement && t.date === d);
        trend.push({
          label: d.slice(8, 10),
          sell: dayTxs.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount || 0), 0),
          purchase: dayTxs.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount || 0), 0),
        });
      }
    } else if (tab === 'monthly') {
      const [yr, mo] = selectedMonth.split('-').map(Number);
      const maxDay = selectedMonth === currentMonth
        ? Number(today.slice(8, 10))
        : (yr && mo ? new Date(yr, mo, 0).getDate() : 30);
      for (let day = 1; day <= maxDay; day++) {
        const iso = `${selectedMonth}-${String(day).padStart(2, '0')}`;
        const dayTxs = transactions.filter((t) => !t.isDueSettlement && t.date === iso);
        trend.push({
          label: String(day).padStart(2, '0'),
          sell: dayTxs.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount || 0), 0),
          purchase: dayTxs.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount || 0), 0),
        });
      }
    } else if (tab === 'yearly') {
      for (const r of monthlyBreakdown) {
        trend.push({
          label: r.label.split(' ')[0] || r.label,
          sell: r.sellTotal,
          purchase: r.purchaseTotal,
        });
      }
    } else {
      for (const r of yearlyBreakdown) {
        trend.push({
          label: r.label,
          sell: r.sellTotal,
          purchase: r.purchaseTotal,
        });
      }
    }
    const maxTrend = Math.max(1, ...trend.map((b) => Math.max(b.sell, b.purchase)));

    // Payment modes attributed by actual payment date (excluding unsettled Credit)
    const modeMap = new Map<string, { amount: number; count: number }>();
    for (const t of transactions) {
      const payments = Array.isArray(t.payments) ? t.payments.filter((p: any) => Number(p.amount) > 0) : [];
      if (payments.length > 0) {
        for (const p of payments) {
          const pDate = String(p.date || t.date || '');
          if (!matchesPeriod(pDate, tab, selectedDate, selectedMonth, selectedYear)) continue;
          const mode = String(p.mode || 'Other').trim() || 'Other';
          if (mode.toLowerCase() === 'credit') continue;
          const prev = modeMap.get(mode) || { amount: 0, count: 0 };
          modeMap.set(mode, { amount: prev.amount + Number(p.amount || 0), count: prev.count + 1 });
        }
      } else if (matchesPeriod(t.date, tab, selectedDate, selectedMonth, selectedYear)) {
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

    // Inventory health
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
      monthLabel,
      fileTag,
      filtered,
      products,
      taxCfg,
      ...periodStats,
      balance: periodStats.netCashflow,
      inPct,
      outPct,
      avgEntry,
      dailyReport,
      monthlyReport,
      yearlyReport,
      dailyBreakdown,
      dailyBreakdownTotal,
      monthlyBreakdown,
      monthlyBreakdownTotal,
      yearlyBreakdown,
      yearlyBreakdownTotal,
      allOpenCollect,
      allOpenPay,
      openDuesList,
      trend,
      maxTrend,
      modes,
      topCustomers: Array.from(customerMap.values()).sort((a, b) => b.total - a.total).slice(0, 6),
      topSuppliers: Array.from(supplierMap.values()).sort((a, b) => b.total - a.total).slice(0, 6),
      topSellProducts: Array.from(sellProdMap.values()).sort((a, b) => b.value - a.value).slice(0, 6),
      topBuyProducts: Array.from(buyProdMap.values()).sort((a, b) => b.value - a.value).slice(0, 6),
      stockCostValue,
      stockSaleValue,
      potentialMargin: stockSaleValue - stockCostValue,
      activeBatches,
      expiringSoon,
      lowStockItems,
      productCount: products.length,
    };
  }, [khataState, tab, today, currentMonth, selectedDate, selectedMonth, selectedYear, yearOptions]);

  const exportTransactionsCsv = () => {
    downloadCsv(
      `denapawna-transactions-${summary.fileTag}.csv`,
      ['Date', 'Type', 'Party', 'Email', 'Items', 'Subtotal', 'Discount', 'Amount', 'Paid', 'Pending Due', 'Modes', 'Notes'],
      summary.filtered.map((t: any) => {
        const typeLabel = t.isDueSettlement
          ? (ledgerSign(t) > 0 ? 'Due Collected' : 'Due Paid')
          : (t.type === 'out' ? 'Sell' : 'Purchase');
        const itemsStr = Array.isArray(t.items) ? t.items.map((i: any) => `${i.itemName} (${i.qty})`).join('; ') : '';
        return [
          t.date || '',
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
      summary.openDuesList.map((d) => [d.kind, d.name, d.email, d.amount, d.entries, d.oldest]),
    );
  };

  const exportStockCsv = () => {
    downloadCsv(
      `denapawna-stock-${today}.csv`,
      ['Name', 'SKU', 'Barcode', 'Category', 'Source', 'Manufacturer', 'Qty', 'Unit', 'Avg Buy Rate', 'Sell Rate', 'MRP', 'Stock Value', 'Reorder Level', 'Status'],
      summary.products.map((p: any) => {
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

  const exportPnlCsv = () => {
    downloadCsv(
      `denapawna-pnl-${summary.fileTag}.csv`,
      ['Metric', 'Value'],
      [
        ['Period', summary.periodLabel],
        ['Total Sell', summary.sellTotal],
        ['Total Purchase', summary.purchaseTotal],
        ['COGS (Batch Cost)', summary.cogs],
        ['Sell Discounts', summary.sellDiscounts],
        ['Gross Profit', summary.grossProfit],
        ['Profit Margin (%)', summary.profitMargin],
        ['Due Collected', summary.dueCollected],
        ['Due Paid', summary.duePaid],
        ['Pending Collect (Period)', summary.pendingCollect],
        ['Pending Pay (Period)', summary.pendingPay],
        ['Net Cashflow', summary.balance],
      ],
    );
  };

  const exportTaxCsv = () => {
    downloadCsv(
      `denapawna-tax-${summary.fileTag}.csv`,
      ['Metric', 'Value'],
      [
        ['Period', summary.periodLabel],
        ['Tax Label', summary.taxCfg.label || 'GST'],
        ['GSTIN', summary.taxCfg.number || ''],
        ['Mode', summary.taxCfg.mode || 'exclusive'],
        ['Rate (%)', summary.taxCfg.rate || 0],
        ['Tax on Sell', Math.round(summary.taxSell * 100) / 100],
        ['Tax on Purchase', Math.round(summary.taxPurchase * 100) / 100],
        ['Net Tax Payable', Math.round((summary.taxSell - summary.taxPurchase) * 100) / 100],
      ],
    );
  };

  const activeReportMeta = reportView === 'daily'
    ? {
        title: `Daily Report • ${summary.monthLabel}`,
        filename: `denapawna-daily-report-${selectedMonth}.csv`,
        rows: summary.dailyBreakdown,
        total: summary.dailyBreakdownTotal,
        emptyText: `No entries recorded in ${summary.monthLabel}.`,
      }
    : reportView === 'monthly'
      ? {
          title: `Monthly Report • ${selectedYear}`,
          filename: `denapawna-monthly-report-${selectedYear}.csv`,
          rows: summary.monthlyBreakdown,
          total: summary.monthlyBreakdownTotal,
          emptyText: `No months available for ${selectedYear}.`,
        }
      : {
          title: 'Yearly Report • All Years',
          filename: `denapawna-yearly-report-${today}.csv`,
          rows: summary.yearlyBreakdown,
          total: summary.yearlyBreakdownTotal,
          emptyText: 'No yearly records yet.',
        };

  const exportBreakdownCsv = () => {
    const dataRows = activeReportMeta.rows.map(periodRowToCsv);
    if (dataRows.length > 0) {
      dataRows.push(periodRowToCsv({ ...activeReportMeta.total, label: 'TOTAL' }));
    }
    downloadCsv(activeReportMeta.filename, BREAKDOWN_CSV_HEADERS, dataRows);
  };

  const printBreakdownReport = () => {
    printPeriodReport({
      businessName,
      title: activeReportMeta.title,
      periodLabel: activeReportMeta.total.label,
      summary: activeReportMeta.total,
      breakdownTitle: `${reportView === 'daily' ? 'Day-by-Day' : reportView === 'monthly' ? 'Month-by-Month' : 'Year-by-Year'} Breakdown`,
      rows: activeReportMeta.rows,
      taxLabel: summary.taxCfg.label || 'GST',
    });
  };

  const handleBreakdownRowTap = (row: PeriodReportRow) => {
    if (reportView === 'daily') {
      setSelectedDate(row.key);
      setSelectedMonth(row.key.slice(0, 7));
      setSelectedYear(row.key.slice(0, 4));
      setTab('daily');
    } else if (reportView === 'monthly') {
      setSelectedMonth(row.key);
      setSelectedYear(row.key.slice(0, 4));
      setTab('monthly');
    } else {
      setSelectedYear(row.key);
      setTab('yearly');
    }
  };

  const quickReportCards: Array<{
    id: ReportPeriod;
    badge: string;
    row: PeriodReportRow;
    csvName: string;
    printTitle: string;
    breakdown?: PeriodReportRow[];
    breakdownTitle?: string;
  }> = [
    {
      id: 'daily',
      badge: 'Daily',
      row: summary.dailyReport,
      csvName: `denapawna-daily-${selectedDate}.csv`,
      printTitle: 'Daily Report',
    },
    {
      id: 'monthly',
      badge: 'Monthly',
      row: summary.monthlyReport,
      csvName: `denapawna-monthly-${selectedMonth}.csv`,
      printTitle: 'Monthly Report',
      breakdown: summary.dailyBreakdown,
      breakdownTitle: 'Day-by-Day Breakdown',
    },
    {
      id: 'yearly',
      badge: 'Yearly',
      row: summary.yearlyReport,
      csvName: `denapawna-yearly-${selectedYear}.csv`,
      printTitle: 'Yearly Report',
      breakdown: summary.monthlyBreakdown,
      breakdownTitle: 'Month-by-Month Breakdown',
    },
  ];

  return (
    <SecondaryPageLayout
      id="view-analytics"
      title="Analytics & Reports"
      subtitle="Daily, monthly, yearly reports & CSV"
      backView="ledger"
      actions={
        <button
          type="button"
          onClick={exportTransactionsCsv}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-sm transition cursor-pointer shrink-0"
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
          </svg>
          <span>CSV</span>
        </button>
      }
    >
      {/* PERIOD TABS */}
      <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800/80">
        {PERIOD_TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                if (t.id !== 'overall') setReportView(t.id);
              }}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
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

      {/* PERIOD SELECTOR (future disabled) */}
      {tab !== 'overall' && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous period"
            onClick={() => {
              if (tab === 'daily') setSelectedDate((d) => { const n = shiftDate(d, -1); setSelectedMonth(n.slice(0, 7)); setSelectedYear(n.slice(0, 4)); return n; });
              else if (tab === 'monthly') setSelectedMonth((m) => { const n = shiftMonth(m, -1); setSelectedYear(n.slice(0, 4)); return n; });
              else if (tab === 'yearly') setSelectedYear((y) => String(Number(y) - 1));
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 shadow-sm transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {tab === 'daily' && (
            <input
              type="date"
              max={today}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value && e.target.value <= today) {
                  setSelectedDate(e.target.value);
                  setSelectedMonth(e.target.value.slice(0, 7));
                  setSelectedYear(e.target.value.slice(0, 4));
                }
              }}
              className="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
            />
          )}

          {tab === 'monthly' && (
            <input
              type="month"
              max={currentMonth}
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value && e.target.value <= currentMonth) {
                  setSelectedMonth(e.target.value);
                  setSelectedYear(e.target.value.slice(0, 4));
                }
              }}
              className="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
            />
          )}

          {tab === 'yearly' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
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
              if (tab === 'daily') setSelectedDate((d) => { const n = shiftDate(d, 1); const c = n <= today ? n : today; setSelectedMonth(c.slice(0, 7)); setSelectedYear(c.slice(0, 4)); return c; });
              else if (tab === 'monthly') setSelectedMonth((m) => { const n = shiftMonth(m, 1); const c = n <= currentMonth ? n : currentMonth; setSelectedYear(c.slice(0, 4)); return c; });
              else if (tab === 'yearly') setSelectedYear((y) => String(Math.min(Number(currentYear), Number(y) + 1)));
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
                if (tab === 'daily') { setSelectedDate(today); setSelectedMonth(currentMonth); setSelectedYear(currentYear); }
                else if (tab === 'monthly') { setSelectedMonth(currentMonth); setSelectedYear(currentYear); }
                else if (tab === 'yearly') setSelectedYear(currentYear);
              }}
              className="h-8 sm:h-9 px-2.5 rounded-lg sm:rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0 transition cursor-pointer"
            >
              {tab === 'daily' ? 'Today' : 'Now'}
            </button>
          )}
        </div>
      )}

      {/* SECTION TABS */}
      <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        {SECTION_TABS.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* ================= OVERVIEW SECTION ================= */}
      {section === 'overview' && (
        <div className="space-y-2 sm:space-y-3">
          {/* NET CASHFLOW HERO */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Net Cashflow • {summary.periodLabel}
                </p>
                <p className={`text-xl sm:text-3xl font-extrabold tracking-tight mt-0.5 break-words ${summary.balance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {summary.balance > 0 ? '+' : ''}{formatINR(summary.balance)}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                {summary.count} {summary.count === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <div className="px-2 py-1.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/40">
                <p className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400">Purchase ({summary.purchaseCount})</p>
                <p className="text-xs sm:text-base font-extrabold text-rose-700 dark:text-rose-300 break-words">{formatINR(summary.purchaseTotal)}</p>
              </div>
              <div className="px-2 py-1.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40">
                <p className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Sell ({summary.sellCount})</p>
                <p className="text-xs sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 break-words">{formatINR(summary.sellTotal)}</p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                {summary.inPct > 0 && <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${summary.inPct}%` }} />}
                {summary.outPct > 0 && <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${summary.outPct}%` }} />}
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold">
                <span className="text-emerald-600 dark:text-emerald-400">In {summary.inPct}% • {formatINR(summary.moneyIn)}</span>
                <span className="text-rose-600 dark:text-rose-400">Out {summary.outPct}% • {formatINR(summary.moneyOut)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-400">Collect</span>
                <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">{formatINR(summary.pendingCollect)}</span>
              </div>
              <div className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-400">Pay</span>
                <span className="text-[11px] font-extrabold text-rose-700 dark:text-rose-400">{formatINR(summary.pendingPay)}</span>
              </div>
            </div>
          </div>

          {/* KEY METRICS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Gross Profit</p>
              <p className={`text-sm sm:text-lg font-extrabold mt-0.5 break-words ${summary.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {formatINR(summary.grossProfit)}
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Margin</p>
              <p className={`text-sm sm:text-lg font-extrabold mt-0.5 ${summary.profitMargin >= 0 ? 'text-teal-600 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {summary.profitMargin}%
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Discounts</p>
              <p className="text-sm sm:text-lg font-extrabold mt-0.5 text-amber-600 dark:text-amber-400 break-words">
                {formatINR(summary.totalDiscounts)}
              </p>
            </div>
            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">Avg Entry</p>
              <p className="text-sm sm:text-lg font-extrabold mt-0.5 break-words">{formatINR(summary.avgEntry)}</p>
            </div>
          </div>

          {/* TREND BAR CHART */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {tab === 'daily' ? '7-Day Trend' : tab === 'monthly' ? 'Daily Trend' : tab === 'yearly' ? 'Monthly Trend' : 'Yearly Trend'}
              </h3>
              <div className="flex items-center gap-2 text-[9px] font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2 h-2 rounded-sm bg-emerald-500" />Sell</span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="w-2 h-2 rounded-sm bg-rose-500" />Purchase</span>
              </div>
            </div>
            <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar pt-2 pb-1">
              {summary.trend.map((b) => {
                const sellH = b.sell > 0 ? Math.max(4, Math.round((b.sell / summary.maxTrend) * 68)) : 2;
                const purH = b.purchase > 0 ? Math.max(4, Math.round((b.purchase / summary.maxTrend) * 68)) : 2;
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
              <span>Peak: {formatCompactINR(summary.maxTrend)}</span>
              <span>Swipe to scroll</span>
            </div>
          </div>

          {/* PAYMENT MODES */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Payment Modes</h3>
              {(summary.dueCollected > 0 || summary.duePaid > 0) && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  {summary.dueCollected > 0 ? `Collected ${formatINR(summary.dueCollected)}` : ''}
                  {summary.dueCollected > 0 && summary.duePaid > 0 ? ' • ' : ''}
                  {summary.duePaid > 0 ? `Paid ${formatINR(summary.duePaid)}` : ''}
                </span>
              )}
            </div>
            {summary.modes.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">No settled payments in this period.</p>
            ) : (
              <div className="space-y-2">
                {summary.modes.map((m) => (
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
              <span className="text-[10px] font-semibold text-slate-400">{summary.productCount} items • {summary.activeBatches} batches</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Stock Cost</p>
                <p className="text-sm font-extrabold mt-0.5 text-emerald-600 dark:text-emerald-400 break-words">{formatINR(summary.stockCostValue)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Sale Value</p>
                <p className="text-sm font-extrabold mt-0.5 text-indigo-600 dark:text-indigo-400 break-words">{formatINR(summary.stockSaleValue)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Est. Margin</p>
                <p className={`text-sm font-extrabold mt-0.5 break-words ${summary.potentialMargin >= 0 ? 'text-teal-600 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(summary.potentialMargin)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[9px] font-bold uppercase text-slate-400">Alerts</p>
                <p className={`text-xs font-extrabold mt-1 ${summary.lowStockItems.length > 0 || summary.expiringSoon > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {summary.lowStockItems.length} low{summary.expiringSoon > 0 ? ` • ${summary.expiringSoon} exp` : ''}
                </p>
              </div>
            </div>
            {summary.lowStockItems.length > 0 && (
              <p className="text-[10px] text-amber-700 dark:text-amber-400 px-1 break-words">
                Low: {summary.lowStockItems.slice(0, 6).join(', ')}{summary.lowStockItems.length > 6 ? ` +${summary.lowStockItems.length - 6}` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ================= PARTIES & ITEMS SECTION ================= */}
      {section === 'breakdown' && (
        <div className="space-y-2 sm:space-y-3">
          {/* OPEN DUES SUMMARY */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">All Open Dues</h3>
              <button type="button" onClick={exportDuesCsv} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer">CSV</button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="px-2 py-1.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40">
                <p className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-400">To Collect</p>
                <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 break-words">{formatINR(summary.allOpenCollect)}</p>
              </div>
              <div className="px-2 py-1.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/40">
                <p className="text-[9px] font-bold uppercase text-rose-700 dark:text-rose-400">To Pay</p>
                <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300 break-words">{formatINR(summary.allOpenPay)}</p>
              </div>
            </div>
            {summary.openDuesList.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">All dues are cleared.</p>
            ) : (
              <div className="space-y-1.5">
                {summary.openDuesList.slice(0, 10).map((d) => (
                  <div key={d.key} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold break-words">{d.name}</p>
                      <p className="text-[10px] text-slate-400">{d.entries} {d.entries === 1 ? 'due' : 'dues'}{d.oldest ? ` • Oldest ${d.oldest}` : ''}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`font-extrabold ${d.kind === 'Collect' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(d.amount)}</p>
                      <p className="text-[9px] font-bold uppercase text-slate-400">{d.kind}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* TOP CUSTOMERS & SUPPLIERS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3">
            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Top Customers (Sell)</h3>
              {summary.topCustomers.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">No customer sales in this period.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.topCustomers.map((p) => (
                    <div key={p.email || p.name} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold break-words">{p.name}</p>
                        <p className="text-[10px] text-slate-400">{p.count} {p.count === 1 ? 'bill' : 'bills'}{p.due > 0 ? ` • Due ${formatINR(p.due)}` : ''}</p>
                      </div>
                      <p className="font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">{formatINR(p.total)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">Top Suppliers (Purchase)</h3>
              {summary.topSuppliers.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">No supplier purchases in this period.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.topSuppliers.map((p) => (
                    <div key={p.email || p.name} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold break-words">{p.name}</p>
                        <p className="text-[10px] text-slate-400">{p.count} {p.count === 1 ? 'bill' : 'bills'}{p.due > 0 ? ` • Due ${formatINR(p.due)}` : ''}</p>
                      </div>
                      <p className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0">{formatINR(p.total)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* SPLIT PRODUCT PERFORMANCE */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3">
            <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Top Selling Items</h3>
              {summary.topSellProducts.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">No items sold in this period.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.topSellProducts.map((p) => (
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
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">Top Purchased Items</h3>
              {summary.topBuyProducts.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">No items purchased in this period.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.topBuyProducts.map((p) => (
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
        </div>
      )}

      {/* ================= REPORTS SECTION ================= */}
      {section === 'reports' && (
        <div className="space-y-2 sm:space-y-3">
          {/* DAILY / MONTHLY / YEARLY QUICK REPORT CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {quickReportCards.map((card) => {
              const r = card.row;
              const isSelected = reportView === card.id;
              return (
                <div
                  key={card.id}
                  className={`p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-2 transition ${
                    isSelected
                      ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReportView(card.id);
                        setTab(card.id);
                      }}
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold uppercase tracking-wider">
                        {card.badge} Report
                      </span>
                      <p className="text-xs font-extrabold mt-1 break-words">{r.label}</p>
                      <p className="text-[10px] text-slate-400">{r.count} {r.count === 1 ? 'entry' : 'entries'}</p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          printPeriodReport({
                            businessName,
                            title: card.printTitle,
                            periodLabel: r.label,
                            summary: r,
                            breakdownTitle: card.breakdownTitle,
                            rows: card.breakdown,
                            taxLabel: summary.taxCfg.label || 'GST',
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-bold cursor-pointer"
                      >
                        Print
                      </button>
                      <button
                        type="button"
                        onClick={() => exportPeriodSummaryCsv(card.csvName, r)}
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        CSV
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="px-2 py-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25">
                      <p className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Sell</p>
                      <p className="font-extrabold text-emerald-700 dark:text-emerald-300 break-words">+{formatINR(r.sellTotal)}</p>
                    </div>
                    <div className="px-2 py-1 rounded-lg bg-rose-50/70 dark:bg-rose-950/25">
                      <p className="text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400">Purchase</p>
                      <p className="font-extrabold text-rose-700 dark:text-rose-300 break-words">-{formatINR(r.purchaseTotal)}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500 font-semibold">Profit ({r.profitMargin}%)</span>
                    <span className={`font-extrabold ${r.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {formatINR(r.grossProfit)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 font-semibold">Net Cash</span>
                    <span className={`font-extrabold ${r.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {r.netCashflow > 0 ? '+' : ''}{formatINR(r.netCashflow)}
                    </span>
                  </div>
                  {(r.pendingCollect > 0 || r.pendingPay > 0 || r.dueCollected > 0 || r.duePaid > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 pt-1 border-t border-dashed border-slate-200 dark:border-slate-800">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        Collect {formatINR(r.pendingCollect)}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400 font-bold">
                        Pay {formatINR(r.pendingPay)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* DETAILED DAILY / MONTHLY / YEARLY BREAKDOWN TABLE */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500 break-words">
                  {activeReportMeta.title}
                </h3>
                <p className="text-[10px] text-slate-400">Tap any row to inspect that period</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={printBreakdownReport}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-bold cursor-pointer"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={exportBreakdownCsv}
                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                >
                  CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              {REPORT_PERIOD_TABS.map((rt) => {
                const active = reportView === rt.id;
                return (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setReportView(rt.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {rt.label}
                  </button>
                );
              })}
            </div>

            {activeReportMeta.rows.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">{activeReportMeta.emptyText}</p>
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
                    {activeReportMeta.rows.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => handleBreakdownRowTap(row)}
                        className="hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition cursor-pointer"
                      >
                        <td className="py-2 pr-2 align-top">
                          <p className="font-bold text-slate-800 dark:text-slate-100 break-words">{row.label}</p>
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
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 font-extrabold">
                      <td className="py-2 pr-2">
                        <p>Total</p>
                        <p className="text-[9px] text-slate-500 font-semibold">
                          {activeReportMeta.total.count} entries • {activeReportMeta.total.profitMargin}% margin
                        </p>
                      </td>
                      <td className="py-2 px-1 text-right text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        +{formatINR(activeReportMeta.total.sellTotal)}
                      </td>
                      <td className="py-2 px-1 text-right text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        -{formatINR(activeReportMeta.total.purchaseTotal)}
                      </td>
                      <td className={`py-2 pl-1 text-right whitespace-nowrap ${activeReportMeta.total.netCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {activeReportMeta.total.netCashflow > 0 ? '+' : ''}{formatINR(activeReportMeta.total.netCashflow)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* ON-SCREEN P&L SUMMARY */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Profit &amp; Loss • {summary.periodLabel}</h3>
              <button type="button" onClick={exportPnlCsv} className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer">CSV</button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Total Sell</span><span className="font-extrabold text-emerald-600 dark:text-emerald-400">{formatINR(summary.sellTotal)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Total Purchase</span><span className="font-extrabold text-rose-600 dark:text-rose-400">{formatINR(summary.purchaseTotal)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Cost of Goods Sold (COGS)</span><span className="font-bold">{formatINR(summary.cogs)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Sell Discounts</span><span className="font-bold text-amber-600 dark:text-amber-400">-{formatINR(summary.sellDiscounts)}</span></div>
              <div className="flex justify-between py-2 text-sm"><span className="font-extrabold">Gross Profit ({summary.profitMargin}%)</span><span className={`font-extrabold ${summary.grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{formatINR(summary.grossProfit)}</span></div>
            </div>
          </div>

          {/* TAX / GST SUMMARY */}
          <div className="p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500">Tax Summary ({summary.taxCfg.label || 'GST'})</h3>
              <button type="button" onClick={exportTaxCsv} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer">CSV</button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Tax on Sell</span><span className="font-bold">{formatINR(summary.taxSell)}</span></div>
              <div className="flex justify-between py-1.5"><span className="text-slate-500">Tax on Purchase</span><span className="font-bold">{formatINR(summary.taxPurchase)}</span></div>
              <div className="flex justify-between py-2 text-sm"><span className="font-extrabold">Net Tax Payable</span><span className="font-extrabold text-indigo-600 dark:text-indigo-400">{formatINR(summary.taxSell - summary.taxPurchase)}</span></div>
            </div>
          </div>

          {/* EXPORTABLE REPORTS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { title: 'Transactions', desc: `${summary.count} entries in ${summary.periodLabel}`, action: exportTransactionsCsv },
              { title: 'Open Dues', desc: `${summary.openDuesList.length} pending party dues`, action: exportDuesCsv },
              { title: 'Stock Valuation', desc: `${summary.productCount} active products`, action: exportStockCsv },
              { title: 'Profit & Loss', desc: `Summary for ${summary.periodLabel}`, action: exportPnlCsv },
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
