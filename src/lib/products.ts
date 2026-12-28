/**
 * Shared product catalog, uniqueness, batch-level rate/stock tracking & migration helpers.
 * Phase 1 stores products + batches inside `state.products` (synced via khata_states).
 * Ready to link directly to `public.global_products` / `public.product_batches` in Phase 2.
 */

export type SourceType = 'company' | 'local' | 'self_made' | 'service';
export type PackagingType = 'loose' | 'packaged';
export type BatchStatus = 'active' | 'depleted' | 'expired' | 'closed';

export interface ProductIngredient {
  productId: string;
  productName: string;
  unit: string;
  qtyPerUnit: number;
}

export const BASE_UNITS = ['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'bag', 'service', 'hr', 'day', 'visit', 'job'] as const;
export const PACK_UNITS = ['pouch', 'packet', 'bottle', 'jar', 'box', 'bag', 'carton'] as const;

export interface ProductBatch {
  id: string;
  productId: string;
  batchCode: string;
  purchaseDate: string;
  expiryDate?: string;
  supplierEmail?: string;
  supplierName?: string;
  sourceTxId?: string;
  purchaseRate: number;
  sellingRate: number;
  mrp?: number;
  purchasedQty: number;
  remainingQty: number;
  status: BatchStatus;
  notes?: string;
  createdAt: string;
}

export interface StockMovement {
  type: 'in' | 'out' | 'adjusted' | 'return_in' | 'return_out';
  qty: number;
  note?: string;
  date: string;
  batchId?: string;
  batchCode?: string;
  unitRate?: number;
  from?: number;
  to?: number;
  txId?: string;
}

export interface RateHistoryEntry {
  price: number;
  purchaseRate?: number;
  date: string;
}

export interface ProductRecord {
  id: string;
  globalProductId?: string | null;
  canonicalKey: string;
  sku: string;
  barcode: string;
  name: string;
  sourceType: SourceType;
  manufacturer: string;
  packagingType: PackagingType;
  category: string;
  unit: string; // display unit (baseUnit for loose, packUnit or baseUnit for packaged)
  baseUnit: string;
  packSize: number;
  packUnit: string | null;
  purchaseRate: number;
  sellingRate: number;
  price: number; // kept in sync with sellingRate for backwards compatibility
  mrp: number;
  hsnCode: string;
  taxRate: number;
  reorderLevel: number;
  images?: string[]; // optional saved product photo URLs (https)
  qty: number; // derived = sum(active batch remainingQty)
  avgPurchaseRate: number;
  stockValue: number;
  batches: ProductBatch[];
  rateHistory: RateHistoryEntry[];
  stockHistory: StockMovement[];
  ingredients?: ProductIngredient[];
  autoDeductIngredients?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BatchAllocation {
  batchId: string;
  batchCode: string;
  qty: number;
  purchaseRate: number;
  sellingRate: number;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const round3 = (n: number) => Math.round((Number(n) || 0) * 1000) / 1000;
const makeId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function slugifyPart(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Normalized global uniqueness key combining identity, source, packaging, and pack dimensions. */
export function buildCanonicalKey(input: {
  name: string;
  sourceType?: SourceType;
  manufacturer?: string;
  packagingType?: PackagingType;
  baseUnit?: string;
  packSize?: number;
  packUnit?: string | null;
}): string {
  const sourceType: SourceType =
    input.sourceType === 'company'
      ? 'company'
      : input.sourceType === 'self_made'
        ? 'self_made'
        : input.sourceType === 'service'
          ? 'service'
          : 'local';
  const packagingType: PackagingType = sourceType === 'service' ? 'loose' : (input.packagingType === 'packaged' ? 'packaged' : 'loose');
  const manufacturer =
    sourceType === 'company'
      ? slugifyPart(input.manufacturer || '')
      : sourceType === 'self_made'
        ? 'self-made'
        : sourceType === 'service'
          ? 'service'
          : 'local';
  const baseUnit = slugifyPart(input.baseUnit || 'pcs') || 'pcs';
  const packSize = packagingType === 'packaged' ? String(Math.max(0.001, Number(input.packSize) || 1)) : '1';
  const packUnit = packagingType === 'packaged' ? (slugifyPart(input.packUnit || 'packet') || 'packet') : 'loose';
  return [
    slugifyPart(input.name || 'item'),
    sourceType,
    manufacturer || 'local',
    packagingType,
    packSize,
    baseUnit,
    packUnit,
  ].join('|');
}

export function generateProductSku(
  name: string,
  manufacturer: string,
  existingProducts: Array<{ sku?: string }> = [],
): string {
  const base = slugifyPart(manufacturer ? `${manufacturer.slice(0, 3)}-${name}` : name)
    .replace(/-/g, '')
    .toUpperCase()
    .slice(0, 6) || 'ITEM';
  const used = new Set(existingProducts.map((p) => String(p?.sku || '').trim().toUpperCase()));
  for (let i = 1; i <= 999; i++) {
    const candidate = `PRD-${base}-${String(i).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
  }
  return `PRD-${base}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

export function generateBatchCode(
  date: string,
  existingBatches: Array<{ batchCode?: string }> = [],
  label = 'B',
): string {
  const compact = String(date || todayISO()).replace(/[^0-9]/g, '').slice(0, 8) || todayISO().replace(/-/g, '');
  const cleanLabel = String(label || 'B').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'B';
  const prefix = `${cleanLabel}-${compact}-`;
  const used = new Set(existingBatches.map((b) => String(b?.batchCode || '').trim().toUpperCase()));
  for (let i = 1; i <= 999; i++) {
    const code = `${prefix}${String(i).padStart(2, '0')}`;
    if (!used.has(code)) return code;
  }
  return `${prefix}${Date.now().toString(36).toUpperCase().slice(-3)}`;
}

export function formatPackSummary(p: Pick<ProductRecord, 'packagingType' | 'packSize' | 'packUnit' | 'baseUnit' | 'unit'>): string {
  if (p.packagingType === 'packaged') {
    const size = Number(p.packSize) || 1;
    const base = p.baseUnit || p.unit || 'pcs';
    const pkg = p.packUnit || 'packet';
    return `${size} ${base} ${pkg}`;
  }
  return `Loose • ${p.baseUnit || p.unit || 'pcs'}`;
}

export function getDisplayUnit(input: { packagingType?: PackagingType; packUnit?: string | null; baseUnit?: string; unit?: string }): string {
  if (input.packagingType === 'packaged' && input.packUnit) return input.packUnit;
  return input.baseUnit || input.unit || 'pcs';
}

export function recomputeProductAggregates(p: ProductRecord): ProductRecord {
  if (!Array.isArray(p.batches)) p.batches = [];
  let totalQty = 0;
  let totalValue = 0;
  let latestBatch: ProductBatch | null = null;

  for (const b of p.batches) {
    const rem = Math.max(0, round3(Number(b.remainingQty) || 0));
    b.remainingQty = rem;
    b.purchasedQty = Math.max(0, round3(Number(b.purchasedQty) || 0));
    b.purchaseRate = Math.max(0, round2(Number(b.purchaseRate) || 0));
    b.sellingRate = Math.max(0, round2(Number(b.sellingRate) || 0));
    if (rem <= 0.0005) {
      if (b.status === 'active') b.status = 'depleted';
    } else if (b.status !== 'closed' && b.status !== 'expired') {
      b.status = 'active';
      totalQty += rem;
      totalValue += rem * b.purchaseRate;
    }
    if (!latestBatch || String(b.purchaseDate || '') > String(latestBatch.purchaseDate || '') ||
        (String(b.purchaseDate || '') === String(latestBatch.purchaseDate || '') && String(b.createdAt || '') > String(latestBatch.createdAt || ''))) {
      latestBatch = b;
    }
  }

  p.qty = round3(totalQty);
  p.stockValue = round2(totalValue);
  p.avgPurchaseRate = totalQty > 0 ? round2(totalValue / totalQty) : round2(latestBatch?.purchaseRate ?? p.purchaseRate ?? 0);
  if (latestBatch) {
    if (p.purchaseRate <= 0 && latestBatch.purchaseRate > 0) p.purchaseRate = latestBatch.purchaseRate;
  }
  p.sellingRate = round2(Number(p.sellingRate ?? p.price ?? 0));
  p.price = p.sellingRate;
  p.unit = getDisplayUnit(p);
  p.canonicalKey = buildCanonicalKey(p);
  // Cap embedded history arrays so khata_states JSONB doesn't grow unboundedly.
  if (Array.isArray(p.stockHistory) && p.stockHistory.length > 100) {
    p.stockHistory = p.stockHistory.slice(0, 100);
  }
  if (Array.isArray(p.rateHistory) && p.rateHistory.length > 50) {
    p.rateHistory = p.rateHistory.slice(0, 50);
  }
  return p;
}

/** Upgrades any legacy product object in-place without losing stock, rate, or movement history. */
export function normalizeProduct(raw: any, existingProducts: Array<{ sku?: string }> = []): ProductRecord {
  const now = new Date().toISOString();
  const baseUnit = String(raw?.baseUnit || raw?.unit || 'pcs').trim() || 'pcs';
  const packagingType: PackagingType = raw?.packagingType === 'packaged' ? 'packaged' : 'loose';
  const sourceType: SourceType =
    raw?.sourceType === 'company'
      ? 'company'
      : raw?.sourceType === 'self_made'
        ? 'self_made'
        : raw?.sourceType === 'service'
          ? 'service'
          : 'local';
  const manufacturer = sourceType === 'company' ? String(raw?.manufacturer || raw?.brand || '').trim() : '';
  const packSize = packagingType === 'packaged' ? Math.max(0.001, Number(raw?.packSize) || 1) : 1;
  const packUnit = packagingType === 'packaged' ? (String(raw?.packUnit || 'packet').trim() || 'packet') : null;
  const sellingRate = round2(Number(raw?.sellingRate ?? raw?.price ?? 0));
  const purchaseRate = round2(Number(raw?.purchaseRate ?? 0));
  const id = String(raw?.id || makeId('prod'));
  const name = String(raw?.name || 'Unnamed Product').trim() || 'Unnamed Product';

  const batches: ProductBatch[] = Array.isArray(raw?.batches)
    ? raw.batches.map((b: any) => ({
        id: String(b?.id || makeId('bat')),
        productId: id,
        batchCode: String(b?.batchCode || generateBatchCode(b?.purchaseDate || todayISO())),
        purchaseDate: String(b?.purchaseDate || todayISO()),
        expiryDate: b?.expiryDate ? String(b.expiryDate) : '',
        supplierEmail: b?.supplierEmail ? String(b.supplierEmail) : '',
        supplierName: b?.supplierName ? String(b.supplierName) : '',
        sourceTxId: b?.sourceTxId ? String(b.sourceTxId) : '',
        purchaseRate: round2(Number(b?.purchaseRate) || 0),
        sellingRate: round2(Number(b?.sellingRate ?? sellingRate) || 0),
        mrp: b?.mrp ? round2(Number(b.mrp)) : 0,
        purchasedQty: round3(Number(b?.purchasedQty ?? b?.remainingQty ?? 0)),
        remainingQty: round3(Number(b?.remainingQty ?? 0)),
        status: (['active', 'depleted', 'expired', 'closed'].includes(b?.status) ? b.status : 'active') as BatchStatus,
        notes: b?.notes ? String(b.notes) : '',
        createdAt: String(b?.createdAt || now),
      }))
    : [];

  // Migrate legacy flat `qty` into an OPENING batch exactly once.
  const legacyQty = round3(Number(raw?.qty || 0));
  if (!Array.isArray(raw?.batches) && legacyQty > 0) {
    batches.push({
      id: makeId('bat'),
      productId: id,
      batchCode: 'OPENING',
      purchaseDate: String(raw?.createdAt || now).slice(0, 10),
      purchaseRate: purchaseRate || 0,
      sellingRate,
      mrp: raw?.mrp ? round2(Number(raw.mrp)) : 0,
      purchasedQty: legacyQty,
      remainingQty: legacyQty,
      status: 'active',
      notes: 'Migrated opening stock',
      createdAt: String(raw?.createdAt || now),
    });
  }

  const product: ProductRecord = {
    id,
    globalProductId: raw?.globalProductId || null,
    canonicalKey: '',
    sku: String(raw?.sku || '').trim() || generateProductSku(name, manufacturer, existingProducts),
    barcode: String(raw?.barcode || '').trim(),
    name,
    sourceType,
    manufacturer,
    packagingType,
    category: String(raw?.category || 'General').trim() || 'General',
    unit: getDisplayUnit({ packagingType, packUnit, baseUnit }),
    baseUnit,
    packSize,
    packUnit,
    purchaseRate,
    sellingRate,
    price: sellingRate,
    mrp: round2(Number(raw?.mrp) || 0),
    hsnCode: String(raw?.hsnCode || '').trim(),
    taxRate: Math.max(0, Number(raw?.taxRate) || 0),
    reorderLevel: raw?.reorderLevel !== undefined && raw?.reorderLevel !== '' ? Math.max(0, Number(raw.reorderLevel) || 0) : 5,
    images: Array.isArray(raw?.images)
      ? Array.from(
          new Set<string>(
            (raw.images as unknown[])
              .map((u) => String(u || '').trim())
              .filter((u) => /^https:\/\//i.test(u)),
          ),
        ).slice(0, 9)
      : [],
    qty: legacyQty,
    avgPurchaseRate: purchaseRate,
    stockValue: 0,
    batches,
    rateHistory: Array.isArray(raw?.rateHistory) ? raw.rateHistory : (sellingRate > 0 ? [{ price: sellingRate, date: todayISO() }] : []),
    stockHistory: Array.isArray(raw?.stockHistory) ? raw.stockHistory : [],
    ingredients: Array.isArray(raw?.ingredients)
      ? raw.ingredients
          .filter((ing: any) => ing && ing.productId && String(ing.productId) !== id && Number(ing.qtyPerUnit) > 0)
          .map((ing: any) => ({
            productId: String(ing.productId),
            productName: String(ing.productName || 'Item'),
            unit: String(ing.unit || 'pcs'),
            qtyPerUnit: round3(Number(ing.qtyPerUnit) || 0),
          }))
      : [],
    autoDeductIngredients: raw?.autoDeductIngredients !== false,
    isActive: raw?.isActive !== false,
    createdAt: String(raw?.createdAt || now),
    updatedAt: String(raw?.updatedAt || now),
  };

  return recomputeProductAggregates(product);
}

/** Finds an existing product by barcode -> SKU -> canonicalKey (prevents global/local duplicates). */
export function findMatchingProduct(
  products: ProductRecord[],
  candidate: {
    id?: string;
    barcode?: string;
    sku?: string;
    name: string;
    sourceType?: SourceType;
    manufacturer?: string;
    packagingType?: PackagingType;
    baseUnit?: string;
    packSize?: number;
    packUnit?: string | null;
  },
): ProductRecord | null {
  if (candidate.id) {
    const byId = products.find((p) => p.id === candidate.id);
    if (byId) return byId;
  }
  const barcode = String(candidate.barcode || '').trim().toLowerCase();
  if (barcode) {
    const byBarcode = products.find((p) => p.barcode && p.barcode.toLowerCase() === barcode);
    if (byBarcode) return byBarcode;
  }
  const sku = String(candidate.sku || '').trim().toLowerCase();
  if (sku) {
    const bySku = products.find((p) => p.sku && p.sku.toLowerCase() === sku);
    if (bySku) return bySku;
  }
  const key = buildCanonicalKey(candidate);
  const byKey = products.find((p) => p.canonicalKey === key);
  if (byKey) return byKey;
  return null;
}

export function getAvailableManufacturers(products: ProductRecord[]): string[] {
  const seen = new Map<string, string>();
  products.forEach((p) => {
    const m = String(p?.manufacturer || '').trim();
    if (m && !seen.has(m.toLowerCase())) seen.set(m.toLowerCase(), m);
  });
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export function addProductBatch(
  p: ProductRecord,
  input: {
    purchaseDate?: string;
    expiryDate?: string;
    batchCode?: string;
    supplierEmail?: string;
    supplierName?: string;
    sourceTxId?: string;
    purchaseRate: number;
    sellingRate?: number;
    mrp?: number;
    qty: number;
    notes?: string;
    skipLog?: boolean;
  },
): ProductBatch {
  if (!Array.isArray(p.batches)) p.batches = [];
  const purchaseDate = String(input.purchaseDate || todayISO());
  const qty = Math.max(0, round3(Number(input.qty) || 0));
  const purchaseRate = Math.max(0, round2(Number(input.purchaseRate) || 0));
  const sellingRate = input.sellingRate !== undefined && Number(input.sellingRate) >= 0
    ? round2(Number(input.sellingRate))
    : round2(Number(p.sellingRate || purchaseRate || 0));
  const latestExistingDate = p.batches.reduce((max, b) => {
    const d = String(b.purchaseDate || '');
    return d > max ? d : max;
  }, '');
  const isLatest = !latestExistingDate || purchaseDate >= latestExistingDate;
  const batch: ProductBatch = {
    id: makeId('bat'),
    productId: p.id,
    batchCode: String(input.batchCode || '').trim() || generateBatchCode(purchaseDate, p.batches),
    purchaseDate,
    expiryDate: input.expiryDate ? String(input.expiryDate) : '',
    supplierEmail: input.supplierEmail ? String(input.supplierEmail) : '',
    supplierName: input.supplierName ? String(input.supplierName) : '',
    sourceTxId: input.sourceTxId ? String(input.sourceTxId) : '',
    purchaseRate,
    sellingRate,
    mrp: input.mrp ? round2(Number(input.mrp)) : (p.mrp || 0),
    purchasedQty: qty,
    remainingQty: qty,
    status: qty > 0 ? 'active' : 'depleted',
    notes: input.notes ? String(input.notes) : '',
    createdAt: new Date().toISOString(),
  };
  p.batches.unshift(batch);
  if (isLatest) {
    const prevPurchaseRate = round2(Number(p.purchaseRate || 0));
    const prevSellingRate = round2(Number(p.sellingRate || 0));
    if (purchaseRate > 0) p.purchaseRate = purchaseRate;
    if (input.mrp && input.mrp > 0) p.mrp = round2(input.mrp);
    const sellingChanged = input.sellingRate !== undefined && Number(input.sellingRate) >= 0 && sellingRate !== prevSellingRate && (sellingRate > 0 || prevSellingRate === 0);
    const purchaseChanged = purchaseRate > 0 && purchaseRate !== prevPurchaseRate;
    if (sellingChanged) {
      p.sellingRate = sellingRate;
      p.price = sellingRate;
    }
    if (!input.skipLog && (sellingChanged || purchaseChanged)) {
      p.rateHistory = Array.isArray(p.rateHistory) ? p.rateHistory : [];
      p.rateHistory.unshift({ price: p.sellingRate, purchaseRate: p.purchaseRate, date: purchaseDate });
      p.rateHistory.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }
  }
  if (!input.skipLog) {
    p.stockHistory = Array.isArray(p.stockHistory) ? p.stockHistory : [];
    p.stockHistory.unshift({
      type: 'in',
      qty,
      unitRate: purchaseRate,
      batchId: batch.id,
      batchCode: batch.batchCode,
      txId: input.sourceTxId,
      date: purchaseDate,
      note: input.notes || `Purchase${input.supplierName ? ` • ${input.supplierName}` : ''} • ${batch.batchCode} @ ₹${purchaseRate}`,
    });
  }
  p.updatedAt = new Date().toISOString();
  recomputeProductAggregates(p);
  return batch;
}

/** Sorts active batches by FEFO (earliest expiry first when present), then FIFO (oldest purchase date first). */
export function sortBatchesForSale(batches: ProductBatch[]): ProductBatch[] {
  return batches
    .filter((b) => b.status === 'active' && Number(b.remainingQty) > 0.0005)
    .sort((a, b) => {
      const ea = String(a.expiryDate || '');
      const eb = String(b.expiryDate || '');
      if (ea && eb && ea !== eb) return ea.localeCompare(eb);
      if (ea && !eb) return -1;
      if (!ea && eb) return 1;
      const da = String(a.purchaseDate || '');
      const db = String(b.purchaseDate || '');
      if (da !== db) return da.localeCompare(db);
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
}

export function applyBatchSale(
  p: ProductRecord,
  qty: number,
  opts: { date: string; party?: string; txId?: string; sellingRate?: number; batchId?: string; skipLog?: boolean; note?: string },
): { allocations: BatchAllocation[]; cogs: number; profit: number; shortfall: number } {
  const wanted = Math.max(0, round3(Number(qty) || 0));
  let left = wanted;
  const allocations: BatchAllocation[] = [];
  let cogs = 0;

  const ordered = opts.batchId
    ? [...(p.batches || []).filter((b) => b.id === opts.batchId && b.status === 'active' && b.remainingQty > 0.0005), ...sortBatchesForSale((p.batches || []).filter((b) => b.id !== opts.batchId))]
    : sortBatchesForSale(p.batches || []);

  p.stockHistory = Array.isArray(p.stockHistory) ? p.stockHistory : [];

  for (const b of ordered) {
    if (left <= 0.0005) break;
    const take = round3(Math.min(left, Number(b.remainingQty) || 0));
    if (take <= 0.0005) continue;
    b.remainingQty = round3(Math.max(0, Number(b.remainingQty) - take));
    if (b.remainingQty <= 0.0005) b.status = 'depleted';
    const saleRate = round2(opts.sellingRate ?? b.sellingRate ?? p.sellingRate ?? 0);
    allocations.push({
      batchId: b.id,
      batchCode: b.batchCode,
      qty: take,
      purchaseRate: b.purchaseRate,
      sellingRate: saleRate,
    });
    cogs += take * b.purchaseRate;
    left = round3(left - take);
    if (!opts.skipLog) {
      p.stockHistory.unshift({
        type: 'out',
        qty: take,
        unitRate: saleRate,
        batchId: b.id,
        batchCode: b.batchCode,
        txId: opts.txId,
        date: opts.date,
        note: opts.note ? `${opts.note} • ${b.batchCode}` : `Sell${opts.party ? ` • ${opts.party}` : ''} • ${b.batchCode}`,
      });
    }
  }

  // If stock wasn't enough (legacy zero-stock sale), log shortfall without inflating profit.
  if (left > 0.0005 && !opts.skipLog) {
    const saleRate = round2(opts.sellingRate ?? p.sellingRate ?? 0);
    p.stockHistory.unshift({
      type: 'out',
      qty: left,
      unitRate: saleRate,
      txId: opts.txId,
      date: opts.date,
      note: opts.note ? `${opts.note} (unbatched shortfall)` : `Sell${opts.party ? ` • ${opts.party}` : ''} (unbatched shortfall)`,
    });
  }

  const allocatedQty = round3(Math.max(0, wanted - left));
  const allocatedRevenue = allocatedQty * round2(opts.sellingRate ?? p.sellingRate ?? 0);
  p.updatedAt = new Date().toISOString();
  recomputeProductAggregates(p);
  return {
    allocations,
    cogs: round2(cogs),
    profit: round2(allocatedRevenue - cogs),
    shortfall: left,
  };
}
