import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isSupabaseConfigured, supabase } from '../../../lib/supabase';
import { queryKeys } from '../../../lib/queryKeys';
import { formatINR } from '../../../lib/bills';
import { formatPackSummary, normalizeProduct } from '../../../lib/products';

const QrScanner = lazy(() => import('../../../components/QrScanner'));

const STORAGE_KEY = 'denapawna_state_v2';
const PINCODE_STORAGE_KEY = 'denapawna_search_pincode';
const PAGE_SIZE = 48;
const PUBLIC_LISTING_COLS_WITH_IMAGES =
  'id, store_name, store_phone, store_address, store_city, store_pincode, store_map_url, product_name, sku, barcode, category, source_type, manufacturer, packaging_type, base_unit, pack_size, pack_unit, selling_rate, mrp, qty, reorder_level, images';
const PUBLIC_LISTING_COLS_BASE =
  'id, store_name, store_phone, store_address, store_city, store_pincode, store_map_url, product_name, sku, barcode, category, source_type, manufacturer, packaging_type, base_unit, pack_size, pack_unit, selling_rate, mrp, qty, reorder_level';
let remoteListingsHasImages = true;

function readSavedPincode(): string {
  try {
    return (localStorage.getItem(PINCODE_STORAGE_KEY) || '').replace(/\D/g, '').slice(0, 6);
  } catch {
    return '';
  }
}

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
  sourceType: 'company' | 'local' | 'self_made' | 'service';
  manufacturer: string;
  packagingType: 'loose' | 'packaged';
  packSummary: string;
  unit: string;
  sellingRate: number;
  mrp: number;
  qty: number;
  reorderLevel: number;
  images: string[];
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
        images: Array.isArray(p.images) ? p.images.filter((u) => typeof u === 'string' && /^https:\/\//i.test(u)).slice(0, 9) : [],
      };
    });
}

function mapRemoteRowToListing(row: any): PublicListing {
  const packagingType: 'loose' | 'packaged' = row?.packaging_type === 'packaged' ? 'packaged' : 'loose';
  const sourceType: 'company' | 'local' | 'self_made' | 'service' =
    row?.source_type === 'company'
      ? 'company'
      : row?.source_type === 'self_made'
        ? 'self_made'
        : row?.source_type === 'service'
          ? 'service'
          : 'local';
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
    images: Array.isArray(row.images) ? row.images.filter((u: unknown) => typeof u === 'string' && /^https:\/\//i.test(u)).slice(0, 9) : [],
  };
}

function ProductImageSlider({
  images,
  alt,
  stockBadge,
}: {
  images: string[];
  alt: string;
  stockBadge: { cls: string; text: string };
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => images.filter((u) => !failed[u]), [images, failed]);
  if (visible.length === 0) {
    return (
      <div className="flex justify-end">
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap ${stockBadge.cls}`}>
          {stockBadge.text}
        </span>
      </div>
    );
  }

  const safeIdx = Math.min(activeIdx, visible.length - 1);

  const scrollTo = (idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(visible.length - 1, idx));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActiveIdx(clamped);
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    if (next !== activeIdx && next >= 0 && next < visible.length) {
      setActiveIdx(next);
    }
  };

  return (
    <div className="relative group -mx-2.5 -mt-2.5 sm:-mx-3.5 sm:-mt-3.5 overflow-hidden rounded-t-xl sm:rounded-t-2xl bg-slate-100">
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex w-full aspect-[16/10] sm:aspect-[4/3] overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
      >
        {visible.map((imgUrl, idx) => (
          <img
            key={imgUrl}
            src={imgUrl}
            alt={`${alt} ${idx + 1}`}
            loading="lazy"
            draggable={false}
            onError={() => setFailed((prev) => ({ ...prev, [imgUrl]: true }))}
            className="w-full h-full object-cover shrink-0 snap-center select-none"
          />
        ))}
      </div>

      {/* Stock badge overlay */}
      <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm whitespace-nowrap ${stockBadge.cls}`}>
        {stockBadge.text}
      </span>

      {/* Slide counter pill */}
      {visible.length > 1 && (
        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-slate-900/65 text-white text-[9px] font-bold tabular-nums">
          {safeIdx + 1}/{visible.length}
        </span>
      )}

      {/* Prev / Next arrows (desktop hover / tap) */}
      {visible.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            onClick={(e) => {
              e.stopPropagation();
              scrollTo(safeIdx === 0 ? visible.length - 1 : safeIdx - 1);
            }}
            className="hidden sm:flex absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/85 hover:bg-white text-slate-800 shadow items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={(e) => {
              e.stopPropagation();
              scrollTo(safeIdx === visible.length - 1 ? 0 : safeIdx + 1);
            }}
            className="hidden sm:flex absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/85 hover:bg-white text-slate-800 shadow items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </>
      )}

      {/* Pagination dots */}
      {visible.length > 1 && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 rounded-full bg-slate-900/45 backdrop-blur-xs">
          {visible.map((u, idx) => (
            <button
              key={u}
              type="button"
              aria-label={`View image ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                scrollTo(idx);
              }}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === safeIdx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProductsPortalPage({ mode = 'products' }: { mode?: 'products' | 'services' }) {
  const isServices = mode === 'services';
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [query, setQuery] = useState(() => params.get('q') || '');
  const [pincode, setPincode] = useState(() => {
    const fromUrl = (params.get('pincode') || '').replace(/\D/g, '').slice(0, 6);
    return fromUrl || readSavedPincode();
  });

  useEffect(() => {
    try {
      const clean = pincode.replace(/\D/g, '').slice(0, 6);
      if (clean) localStorage.setItem(PINCODE_STORAGE_KEY, clean);
      else localStorage.removeItem(PINCODE_STORAGE_KEY);
    } catch {
      // Ignore storage errors (private mode / quota)
    }
  }, [pincode]);

  const [category, setCategory] = useState('All');
  const [storeFilter, setStoreFilter] = useState(() => params.get('store') || 'All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'company' | 'local' | 'self_made'>('all');
  const [packagingFilter, setPackagingFilter] = useState<'all' | 'loose' | 'packaged'>('all');
  const [inStockOnly, setInStockOnly] = useState(!isServices);
  const [sortBy, setSortBy] = useState<SortKey>('nearest');
  const [pageLimit, setPageLimit] = useState(PAGE_SIZE);
  const [debouncedQuery, setDebouncedQuery] = useState(() => (params.get('q') || '').trim());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPageLimit(PAGE_SIZE);
    }, 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const pinPrefix = pincode.length >= 3 ? pincode.slice(0, 3) : '';
  const safeSearch = debouncedQuery.replace(/[,()%*\\]/g, ' ').trim();

  const activeFilterCount =
    (storeFilter !== 'All' ? 1 : 0) +
    (!isServices && sourceFilter !== 'all' ? 1 : 0) +
    (!isServices && packagingFilter !== 'all' ? 1 : 0) +
    (!isServices && !inStockOnly ? 1 : 0) +
    (sortBy !== 'nearest' ? 1 : 0);

  // Server-filtered, paginated query (cuts egress vs downloading 500 full rows).
  const { data, isPending: loading, isFetching } = useQuery({
    queryKey: [...queryKeys.publicListings, mode, pinPrefix, safeSearch, isServices ? false : inStockOnly, pageLimit],
    queryFn: async (): Promise<{ items: PublicListing[]; source: 'multi' | 'local'; error: boolean; hasMore: boolean }> => {
      const localItems = () =>
        mapStateToListings(readLocalState()).filter((l) =>
          isServices ? l.sourceType === 'service' : l.sourceType !== 'service',
        );
      if (isSupabaseConfigured() && supabase) {
        try {
          const runQuery = async (cols: string) => {
            let q = supabase!
              .from('store_listings')
              .select(cols)
              .eq('public_listed', true);
            if (isServices) q = q.eq('source_type', 'service');
            else q = q.neq('source_type', 'service');
            if (!isServices && inStockOnly) q = q.gt('qty', 0);
            if (pinPrefix) q = q.like('store_pincode', `${pinPrefix}%`);
            if (safeSearch) {
              const pat = `%${safeSearch}%`;
              q = q.or(
                `product_name.ilike.${pat},manufacturer.ilike.${pat},category.ilike.${pat},sku.ilike.${pat},barcode.ilike.${pat},store_name.ilike.${pat},store_city.ilike.${pat}`,
              );
            }
            return q.order('selling_rate', { ascending: true }).range(0, pageLimit);
          };

          let { data: rows, error } = await runQuery(
            remoteListingsHasImages ? PUBLIC_LISTING_COLS_WITH_IMAGES : PUBLIC_LISTING_COLS_BASE,
          );
          if (error && remoteListingsHasImages && /images/i.test(String(error.message || ''))) {
            remoteListingsHasImages = false;
            const retry = await runQuery(PUBLIC_LISTING_COLS_BASE);
            rows = retry.data;
            error = retry.error;
          }
          if (!error && Array.isArray(rows)) {
            const hasMore = rows.length > pageLimit;
            const sliced = hasMore ? rows.slice(0, pageLimit) : rows;
            return { items: sliced.map(mapRemoteRowToListing), source: 'multi', error: false, hasMore };
          }
          return { items: localItems(), source: 'local', error: Boolean(error), hasMore: false };
        } catch {
          return { items: localItems(), source: 'local', error: true, hasMore: false };
        }
      }
      return { items: localItems(), source: 'local', error: false, hasMore: false };
    },
  });
  const listings = useMemo(() => data?.items ?? [], [data]);
  const source = data?.source ?? 'local';
  const networkError = data?.error ?? false;
  const hasMore = data?.hasMore ?? false;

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
      .filter((l) => (isServices ? l.sourceType === 'service' : l.sourceType !== 'service'))
      .filter((l) => (isServices || !inStockOnly || l.qty > 0))
      .filter((l) => category === 'All' || l.category === category)
      .filter((l) => storeFilter === 'All' || l.storeName === storeFilter)
      .filter((l) => isServices || sourceFilter === 'all' || l.sourceType === sourceFilter)
      .filter((l) => isServices || packagingFilter === 'all' || l.packagingType === packagingFilter)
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
  }, [listings, isServices, query, pincode, category, storeFilter, sourceFilter, packagingFilter, inStockOnly, sortBy]);

  const resetFilters = () => {
    setStoreFilter('All');
    setSourceFilter('all');
    setPackagingFilter('all');
    setInStockOnly(!isServices);
    setSortBy('nearest');
  };

  return (
    <section className="flex-1 bg-slate-50 px-3 py-3 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-6xl space-y-2.5 sm:space-y-4">
        {/* COMPACT SEARCH HEADER */}
        <div className={`rounded-2xl bg-gradient-to-r ${isServices ? 'from-sky-600 to-cyan-600' : 'from-emerald-600 to-teal-600'} p-3 sm:p-5 text-white shadow-sm space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base sm:text-2xl font-extrabold tracking-tight leading-tight">
              {isServices ? 'Find Services Nearby' : 'Find Products Nearby'}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold shrink-0">
              <span className={`w-1.5 h-1.5 rounded-full ${source === 'multi' ? 'bg-emerald-200' : 'bg-amber-300'}`} />
              {source === 'multi' ? 'Live' : 'Local'}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_112px] sm:grid-cols-[1fr_160px] gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-white p-1 text-slate-900 shadow-sm min-w-0">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Product, brand or barcode"
                aria-label="Search products"
                className="flex-1 min-w-0 px-2 py-1.5 text-xs sm:text-sm font-medium bg-transparent focus:outline-none placeholder:text-slate-400"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="px-1.5 text-slate-400 hover:text-slate-700 text-base leading-none cursor-pointer shrink-0"
                >
                  &times;
                </button>
              )}
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                title="Scan barcode"
                aria-label="Scan barcode"
                className="w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                  <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                  <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                  <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                  <path d="M8 7v10" />
                  <path d="M12 7v10" />
                  <path d="M16 7v10" />
                </svg>
              </button>
            </div>

            <div className="flex items-center rounded-xl bg-white p-1 text-slate-900 shadow-sm min-w-0">
              <svg className="h-3.5 w-3.5 text-emerald-600 ml-1 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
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
                className="flex-1 min-w-0 px-1.5 py-1.5 text-xs sm:text-sm font-mono font-bold bg-transparent focus:outline-none placeholder:font-sans placeholder:font-medium placeholder:text-slate-400"
              />
              {pincode && (
                <button
                  type="button"
                  onClick={() => setPincode('')}
                  aria-label="Clear pincode"
                  className="px-1 text-slate-400 hover:text-slate-700 text-sm leading-none cursor-pointer shrink-0"
                >
                  &times;
                </button>
              )}
            </div>
          </div>
        </div>

        {/* CATEGORY STRIP + FILTER TOGGLE */}
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold shrink-0 transition cursor-pointer ${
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
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h18M6 12h12M10 19h4" />
            </svg>
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* COLLAPSIBLE FILTERS */}
        {filtersOpen && (
          <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-xs">
            {stores.length > 2 && (
              <select
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                aria-label="Filter by store"
                className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
              >
                {stores.map((s) => (
                  <option key={s} value={s}>{s === 'All' ? 'All Stores' : s}</option>
                ))}
              </select>
            )}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort results"
              className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
            >
              <option value="nearest">Nearest</option>
              <option value="price-asc">Low Price</option>
              {!isServices && <option value="stock-desc">High Stock</option>}
              <option value="name-asc">A–Z</option>
            </select>
            {!isServices && (
              <>
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as 'all' | 'company' | 'local' | 'self_made')}
                  aria-label="Filter by source"
                  className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
                >
                  <option value="all">All Brands</option>
                  <option value="company">Company</option>
                  <option value="local">Local</option>
                  <option value="self_made">Self-Made</option>
                </select>
                <select
                  value={packagingFilter}
                  onChange={(e) => setPackagingFilter(e.target.value as 'all' | 'loose' | 'packaged')}
                  aria-label="Filter by packaging"
                  className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
                >
                  <option value="all">All Packs</option>
                  <option value="loose">Loose</option>
                  <option value="packaged">Packaged</option>
                </select>
                <label className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-emerald-600"
                  />
                  In stock
                </label>
              </>
            )}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* RESULT COUNT */}
        <div className="flex items-center justify-between px-0.5 text-[11px] font-semibold text-slate-500">
          <span>
            {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
            {pincode.length >= 3 ? ` near ${pincode}` : ''}
          </span>
          {!inStockOnly && (
            <span className="text-amber-600 font-bold">Showing out-of-stock</span>
          )}
        </div>

        {/* RESULTS */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-sm">
            <div className="relative mx-auto mb-2 h-8 w-8 flex items-center justify-center">
              <div className="absolute inset-0 rounded-lg border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
              <img src="/icons/icon-192.png" alt="" className="h-5 w-5 rounded object-contain" />
            </div>
            Loading stock...
          </div>
        ) : networkError && filtered.length === 0 ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-2">
            <p className="text-sm font-extrabold text-rose-800">Could not load stock</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-7 text-center space-y-1.5">
            <p className="text-sm font-extrabold text-slate-700">No items found</p>
            <p className="text-xs text-slate-500">
              {pincode ? `Try clearing pincode ${pincode} or adjusting filters.` : 'Try another search or filter.'}
            </p>
            {(pincode || query || category !== 'All' || activeFilterCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setPincode('');
                  setCategory('All');
                  resetFilters();
                }}
                className="mt-1 inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
            {filtered.map(({ item: l, pinScore }) => {
              const inStock = l.qty > 0;
              const isLow = inStock && l.qty <= l.reorderLevel;
              const stockBadge = l.sourceType === 'service'
                ? { cls: 'bg-sky-100 text-sky-700', text: 'Service' }
                : !inStock
                  ? { cls: 'bg-rose-100 text-rose-700', text: 'Out' }
                  : isLow
                    ? { cls: 'bg-amber-100 text-amber-700', text: `${l.qty} left` }
                    : { cls: 'bg-emerald-100 text-emerald-700', text: `${l.qty} ${l.unit}` };
              const locationText = [l.storeCity, l.storeAddress].filter(Boolean).join(', ');
              const hasImages = l.images.length > 0;
              return (
                <article
                  key={l.id}
                  className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-2.5 sm:p-3.5 shadow-sm flex flex-col gap-2 hover:border-emerald-300 transition overflow-hidden"
                >
                  {/* E-commerce Swipeable Image Slider */}
                  {hasImages && (
                    <ProductImageSlider images={l.images} alt={l.productName} stockBadge={stockBadge} />
                  )}

                  {/* Top: Product Name + Stock Badge (shown inline only when no image) */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-extrabold text-slate-900 leading-snug break-words">
                        {l.productName}
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                        {l.sourceType === 'service' ? `Per ${l.unit} • Service` : `${l.packSummary}${l.sourceType === 'company' && l.manufacturer ? ` • ${l.manufacturer}` : l.sourceType === 'self_made' ? ' • Self-Made' : ''}`}
                      </p>
                    </div>
                    {!hasImages && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap ${stockBadge.cls}`}>
                        {stockBadge.text}
                      </span>
                    )}
                  </div>

                  {/* Price row */}
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-base sm:text-lg font-extrabold text-emerald-700">{formatINR(l.sellingRate)}</span>
                    <span className="text-[11px] font-semibold text-slate-400">/{l.unit}</span>
                    {l.mrp > l.sellingRate && (
                      <span className="text-[11px] font-semibold text-slate-400 line-through">{formatINR(l.mrp)}</span>
                    )}
                  </div>

                  {/* Compact Store row + Call/Map */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-[11px] font-extrabold text-slate-800 break-words">{l.storeName}</p>
                        {l.storePincode && (
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                            pinScore === 2
                              ? 'bg-emerald-600 text-white'
                              : pinScore === 1
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}>
                            {pinScore === 2 ? `✓ ${l.storePincode}` : l.storePincode}
                          </span>
                        )}
                      </div>
                      {locationText && (
                        <p className="text-[10px] text-slate-500 break-words">{locationText}</p>
                      )}
                    </div>
                    {(l.storePhone || l.storeMapUrl) && (
                      <div className="flex items-center gap-1 shrink-0">
                        {l.storePhone && (
                          <a
                            href={`tel:${String(l.storePhone || '').replace(/[^\d+\-\s()]/g, '')}`}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[10px] font-bold text-emerald-700 transition"
                          >
                            Call
                          </a>
                        )}
                        {l.storeMapUrl && (
                          <a
                            href={l.storeMapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition"
                          >
                            Map
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={isFetching}
                onClick={() => setPageLimit((n) => n + PAGE_SIZE)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-bold text-slate-700 hover:text-emerald-700 shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {isFetching ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
          </>
        )}
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScanner
            mode="barcode"
            title="Scan Barcode"
            subtitle="Find stores with this product"
            ariaLabel="Scan product barcode"
            onClose={() => setScannerOpen(false)}
            onScan={(raw) => {
              setScannerOpen(false);
              setQuery(raw.trim());
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
