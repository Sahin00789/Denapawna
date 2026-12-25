import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isSupabaseConfigured, supabase } from '../../../lib/supabase';
import { queryKeys } from '../../../lib/queryKeys';
import { formatINR } from '../../../lib/bills';
import { formatPackSummary, normalizeProduct } from '../../../lib/products';
import QrScanner from '../../../components/QrScanner';

const STORAGE_KEY = 'denapawna_state_v2';

interface PublicListing {
  id: string;
  storeName: string;
  storePhone: string;
  storeAddress: string;
  storeCity: string;
  storePincode: string;
  storeMapUrl: string;
  productName: string;
  sku: string;
  barcode: string;
  category: string;
  sourceType: 'company' | 'local';
  manufacturer: string;
  packagingType: 'loose' | 'packaged';
  packSummary: string;
  unit: string;
  sellingRate: number;
  mrp: number;
  qty: number;
  reorderLevel: number;
}

type SortKey = 'nearest' | 'price-asc' | 'stock-desc' | 'name-asc';

function readLocalState(): any {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function normalizeMapUrl(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value || !/^https?:\/\//i.test(value)) return '';
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

/** Returns 2 for exact 6-digit pincode match, 1 for nearby prefix match (first 3+ digits), 0 otherwise. */
function pincodeMatchScore(storePin: string, queryPin: string): number {
  const q = queryPin.replace(/\D/g, '');
  if (!q) return 0;
  const s = String(storePin || '').replace(/\D/g, '');
  if (!s) return 0;
  if (s === q) return 2;
  if (q.length >= 3 && s.slice(0, 3) === q.slice(0, 3)) return 1;
  if (q.length < 3 && s.startsWith(q)) return 1;
  return 0;
}

function mapStateToListings(rawState: any): PublicListing[] {
  if (!rawState || typeof rawState !== 'object') return [];
  const biz = rawState.business || {};
  if (biz.publicListed === false) return [];
  const products: any[] = Array.isArray(rawState.products) ? rawState.products : [];
  const storeName = String(biz.name || 'Denapawna Store').trim();
  const storePhone = String(biz.phone || '').trim();
  const storeAddress = String(biz.address || '').trim();
  const storeCity = String(biz.city || '').trim();
  const storePincode = String(biz.pincode || '').replace(/\D/g, '').slice(0, 6);
  const storeMapUrl = normalizeMapUrl(biz.mapUrl);

  return products
    .filter((raw) => raw?.isActive !== false)
    .map((raw) => {
      const p = normalizeProduct(raw);
      return {
        id: `local_${p.id}`,
        storeName,
        storePhone,
        storeAddress,
        storeCity,
        storePincode,
        storeMapUrl,
        productName: p.name,
        sku: p.sku,
        barcode: p.barcode,
        category: p.category,
        sourceType: p.sourceType,
        manufacturer: p.manufacturer,
        packagingType: p.packagingType,
        packSummary: formatPackSummary(p),
        unit: p.unit,
        sellingRate: Number(p.sellingRate ?? p.price ?? 0),
        mrp: Number(p.mrp || 0),
        qty: Number(p.qty || 0),
        reorderLevel: Number(p.reorderLevel ?? 5),
      };
    });
}

function mapRemoteRowToListing(row: any): PublicListing {
  const packagingType: 'loose' | 'packaged' = row?.packaging_type === 'packaged' ? 'packaged' : 'loose';
  const sourceType: 'company' | 'local' = row?.source_type === 'company' ? 'company' : 'local';
  const baseUnit = String(row?.base_unit || row?.unit || 'pcs');
  const packSize = Number(row?.pack_size) || 1;
  const packUnit = row?.pack_unit ? String(row.pack_unit) : null;
  const unit = packagingType === 'packaged' && packUnit ? packUnit : baseUnit;
  const packSummary = packagingType === 'packaged'
    ? `${packSize} ${baseUnit} ${packUnit || 'packet'}`
    : `Loose • ${baseUnit}`;
  return {
    id: String(row.id),
    storeName: String(row.store_name || 'Store'),
    storePhone: String(row.store_phone || ''),
    storeAddress: String(row.store_address || ''),
    storeCity: String(row.store_city || ''),
    storePincode: String(row.store_pincode || '').replace(/\D/g, '').slice(0, 6),
    storeMapUrl: normalizeMapUrl(row.store_map_url),
    productName: String(row.product_name || 'Product'),
    sku: String(row.sku || ''),
    barcode: String(row.barcode || ''),
    category: String(row.category || 'General'),
    sourceType,
    manufacturer: String(row.manufacturer || ''),
    packagingType,
    packSummary,
    unit,
    sellingRate: Number(row.selling_rate || 0),
    mrp: Number(row.mrp || 0),
    qty: Number(row.qty || 0),
    reorderLevel: Number(row.reorder_level ?? 5),
  };
}

export default function ProductsPortalPage() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [query, setQuery] = useState(() => params.get('q') || '');
  const [pincode, setPincode] = useState(() => (params.get('pincode') || '').replace(/\D/g, '').slice(0, 6));
  const [category, setCategory] = useState('All');
  const [storeFilter, setStoreFilter] = useState(() => params.get('store') || 'All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'company' | 'local'>('all');
  const [packagingFilter, setPackagingFilter] = useState<'all' | 'loose' | 'packaged'>('all');
  const [inStockOnly, setInStockOnly] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('nearest');
  const [scannerOpen, setScannerOpen] = useState(false);

  // React Query cache is invalidated automatically by Supabase Realtime on public.store_listings changes.
  const { data, isPending: loading } = useQuery({
    queryKey: queryKeys.publicListings,
    queryFn: async (): Promise<{ items: PublicListing[]; source: 'multi' | 'local'; error: boolean }> => {
      // Prefer public normalized `public.store_listings` (never fetch private khata_states unauthenticated).
      if (isSupabaseConfigured() && supabase) {
        try {
          const { data: rows, error } = await supabase
            .from('store_listings')
            .select('*')
            .eq('public_listed', true)
            .limit(500);
          if (!error && Array.isArray(rows)) {
            return { items: rows.map(mapRemoteRowToListing), source: 'multi', error: false };
          }
          return { items: mapStateToListings(readLocalState()), source: 'local', error: Boolean(error) };
        } catch {
          return { items: mapStateToListings(readLocalState()), source: 'local', error: true };
        }
      }
      // Fallback strictly to same-device localStorage cache (offline/local mode).
      return { items: mapStateToListings(readLocalState()), source: 'local', error: false };
    },
  });
  const listings = useMemo(() => data?.items ?? [], [data]);
  const source = data?.source ?? 'local';
  const networkError = data?.error ?? false;

  const categories = useMemo(() => {
    const set = new Set<string>();
    listings.forEach((l) => { if (l.category) set.add(l.category); });
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [listings]);

  const stores = useMemo(() => {
    const set = new Set<string>();
    listings.forEach((l) => { if (l.storeName) set.add(l.storeName); });
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [listings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pin = pincode.replace(/\D/g, '');
    const list = listings
      .filter((l) => (!inStockOnly || l.qty > 0))
      .filter((l) => category === 'All' || l.category === category)
      .filter((l) => storeFilter === 'All' || l.storeName === storeFilter)
      .filter((l) => sourceFilter === 'all' || l.sourceType === sourceFilter)
      .filter((l) => packagingFilter === 'all' || l.packagingType === packagingFilter)
      .filter((l) => {
        if (!q) return true;
        return `${l.productName} ${l.manufacturer} ${l.category} ${l.sku} ${l.barcode} ${l.packSummary} ${l.storeName} ${l.storeCity} ${l.storeAddress}`
          .toLowerCase()
          .includes(q);
      })
      .map((l) => ({ item: l, pinScore: pincodeMatchScore(l.storePincode, pin) }))
      .filter(({ pinScore }) => (!pin || pin.length < 3 || pinScore > 0));

    list.sort((a, b) => {
      if (sortBy === 'nearest') {
        if (b.pinScore !== a.pinScore) return b.pinScore - a.pinScore;
        if (a.item.sellingRate !== b.item.sellingRate) return a.item.sellingRate - b.item.sellingRate;
        return b.item.qty - a.item.qty;
      }
      if (sortBy === 'price-asc') return a.item.sellingRate - b.item.sellingRate;
      if (sortBy === 'stock-desc') return b.item.qty - a.item.qty;
      return a.item.productName.localeCompare(b.item.productName);
    });
    return list;
  }, [listings, query, pincode, category, storeFilter, sourceFilter, packagingFilter, inStockOnly, sortBy]);

  return (
    <section className="flex-1 bg-slate-50 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* HERO */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-600 p-5 sm:p-7 text-white shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <circle cx="12" cy="11" r="3" />
                </svg>
                Nearby Store &amp; Price Finder
              </p>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Find products in stock near you
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-emerald-100">
                Search by product name, company, barcode, or pincode to see live stock and selling prices. No sign-in required.
              </p>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold shrink-0">
              {source === 'multi' ? 'Live' : 'Local preview'}
            </span>
          </div>

          {/* SEARCH + PINCODE BAR */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-2.5">
            <div className="flex items-stretch gap-2 rounded-2xl bg-white p-1.5 text-slate-900 shadow-sm">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search product, company, SKU, or barcode..."
                aria-label="Search products"
                className="flex-1 min-w-0 px-3 py-2 text-sm font-medium bg-transparent focus:outline-none placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                title="Scan barcode"
                aria-label="Scan barcode"
                className="px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <circle cx="12" cy="13" r="3" />
                </svg>
              </button>
            </div>
            <div className="flex items-center rounded-2xl bg-white p-1.5 text-slate-900 shadow-sm">
              <svg className="h-4 w-4 text-emerald-600 ml-2 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <circle cx="12" cy="11" r="3" />
              </svg>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Pincode"
                aria-label="Filter by pincode"
                className="flex-1 min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-transparent focus:outline-none placeholder:font-sans placeholder:font-medium placeholder:text-slate-400"
              />
              {pincode && (
                <button
                  type="button"
                  onClick={() => setPincode('')}
                  aria-label="Clear pincode"
                  className="px-2 text-slate-400 hover:text-slate-700 text-base leading-none cursor-pointer"
                >
                  &times;
                </button>
              )}
            </div>
          </div>
        </div>

        {/* FILTERS */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {stores.length > 2 && (
              <select
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                aria-label="Filter by store"
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {stores.map((s) => (
                  <option key={s} value={s}>{s === 'All' ? 'All Stores' : s}</option>
                ))}
              </select>
            )}
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'company' | 'local')}
              aria-label="Filter by source"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Company &amp; Local</option>
              <option value="company">Company Only</option>
              <option value="local">Local Only</option>
            </select>
            <select
              value={packagingFilter}
              onChange={(e) => setPackagingFilter(e.target.value as 'all' | 'loose' | 'packaged')}
              aria-label="Filter by packaging"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Loose &amp; Packaged</option>
              <option value="loose">Loose Only</option>
              <option value="packaged">Packaged Only</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort results"
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="nearest">Nearest &amp; Best Price</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="stock-desc">Highest Stock</option>
              <option value="name-asc">Name A–Z</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-emerald-600"
              />
              In stock only
            </label>
            <span className="ml-auto text-[11px] font-bold text-slate-500">
              {filtered.length} {filtered.length === 1 ? 'listing' : 'listings'}
            </span>
          </div>
        </div>

        {/* RESULTS */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            <div className="relative mx-auto mb-3 h-10 w-10 flex items-center justify-center">
              <div className="absolute inset-0 rounded-xl border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
              <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-lg object-contain" />
            </div>
            Loading store inventory...
          </div>
        ) : networkError && filtered.length === 0 ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-2">
            <p className="text-sm font-extrabold text-rose-800">Could not load store inventory</p>
            <p className="text-xs text-rose-700 max-w-md mx-auto">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-1 inline-flex items-center px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
            <p className="text-sm font-extrabold text-slate-700">No matching products found</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {pincode
                ? `No stores matched pincode "${pincode}" with these filters. Try clearing the pincode or unchecking "In stock only".`
                : 'Add products in your Dashboard Stock section and make sure your Business Profile is set up with a pincode.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(({ item: l, pinScore }) => {
              const inStock = l.qty > 0;
              const isLow = inStock && l.qty <= l.reorderLevel;
              const stockBadge = !inStock
                ? { cls: 'bg-rose-100 text-rose-700', text: 'Out of Stock' }
                : isLow
                  ? { cls: 'bg-amber-100 text-amber-700', text: `Low Stock • ${l.qty} ${l.unit}` }
                  : { cls: 'bg-emerald-100 text-emerald-700', text: `In Stock • ${l.qty} ${l.unit}` };
              return (
                <article
                  key={l.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3 hover:border-emerald-300 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{l.category}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700">{l.packSummary}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${l.sourceType === 'company' ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-700'}`}>
                          {l.sourceType === 'company' ? (l.manufacturer || 'Company') : 'Local'}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${stockBadge.cls}`}>
                        {stockBadge.text}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base font-extrabold text-slate-900 leading-snug">{l.productName}</h2>
                      {(l.sku || l.barcode) && (
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5 break-words">
                          {l.sku}{l.barcode ? ` • ${l.barcode}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-extrabold text-emerald-700">{formatINR(l.sellingRate)}</span>
                      <span className="text-xs font-semibold text-slate-400">/{l.unit}</span>
                      {l.mrp > l.sellingRate && (
                        <span className="text-xs font-semibold text-slate-400 line-through">MRP {formatINR(l.mrp)}</span>
                      )}
                    </div>
                  </div>

                  {/* STORE LOCATION */}
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-800 break-words">{l.storeName}</p>
                        <p className="text-[11px] text-slate-500 break-words">
                          {[l.storeAddress, l.storeCity].filter(Boolean).join(', ') || 'Location not set'}
                        </p>
                      </div>
                      {l.storePincode && (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                          pinScore === 2
                            ? 'bg-emerald-600 text-white'
                            : pinScore === 1
                              ? 'bg-teal-100 text-teal-800'
                              : 'bg-slate-200 text-slate-700'
                        }`}>
                          {pinScore === 2 ? `✓ ${l.storePincode}` : pinScore === 1 ? `Near ${l.storePincode}` : l.storePincode}
                        </span>
                      )}
                    </div>
                    {(l.storePhone || l.storeMapUrl) && (
                      <div className="flex gap-2">
                        {l.storePhone && (
                          <a
                            href={`tel:${String(l.storePhone || '').replace(/[^\d+\-\s()]/g, '')}`}
                            className="flex-1 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-slate-200 text-[11px] font-bold text-emerald-700 text-center transition"
                          >
                            Call Store
                          </a>
                        )}
                        {l.storeMapUrl && (
                          <a
                            href={l.storeMapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold text-center transition"
                          >
                            Directions
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {scannerOpen && (
        <QrScanner
          mode="barcode"
          title="Scan Product Barcode"
          subtitle="Scan a product label to find nearby stores with stock"
          ariaLabel="Scan product barcode"
          onClose={() => setScannerOpen(false)}
          onScan={(raw) => {
            setScannerOpen(false);
            setQuery(raw.trim());
          }}
        />
      )}
    </section>
  );
}
