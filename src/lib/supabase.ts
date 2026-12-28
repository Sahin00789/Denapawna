import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { ApprovalItem, ApprovalStatus, WsConnectionStatus } from '../types/khata';
import { createDeviceBoundStorage, getDeviceId } from './deviceSession';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;

export const isSupabaseConfigured = (): boolean =>
  Boolean(supabaseUrl && supabaseAnonKey && !String(supabaseUrl).includes('your-project'));

const deviceId = getDeviceId();

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(supabaseUrl as string, supabaseAnonKey as string, {
      realtime: { params: { eventsPerSecond: 10 } },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: `denapawna-auth-${deviceId}`,
        storage: createDeviceBoundStorage(deviceId),
      },
    })
  : null;

const TABLE = 'khata_states';
const PROFILES_TABLE = 'profiles';
const APPROVALS_TABLE = 'approvals';
const PUBLIC_BILLS_TABLE = 'public_bills';
const OBSERVERS_TABLE = 'khata_observers';
let cloudTableMissing = false;
let profilesTableMissing = false;
let approvalsTableMissing = false;
let publicBillsTableMissing = false;
let observersTableMissing = false;
let lastProfileUpsertKey = '';
let lastSavedKhataHash = '';
let lastStoreListingsFingerprint = '';
let lastPublicBillsFingerprint = '';
let lastObserversFingerprint = '';
const lastStoreListingRowHashes = new Map<string, string>();
const lastPublicBillRowHashes = new Map<string, string>();
let lastSyncedObserverEmails: Set<string> | null = null;
const cachedProfileSearches = new Map<string, { at: number; items: RegisteredUser[] }>();
let cachedRegisteredUsers: { at: number; items: RegisteredUser[] } | null = null;
let inFlightKhataFetch: Promise<any> | null = null;
let approvalsChannelRef: RealtimeChannel | null = null;

async function getCurrentSessionUser(): Promise<{ id: string; email: string } | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const u = data?.session?.user;
    if (!u?.id) return null;
    return { id: u.id, email: String(u.email || '').toLowerCase() };
  } catch {
    return null;
  }
}

async function getCurrentUserId(): Promise<string | null> {
  return (await getCurrentSessionUser())?.id || null;
}

/** Fast deterministic string fingerprint for dirty-checking cloud sync payloads. */
function fastHash(str: string): string {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${str.length}:${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}

/** Resets per-session sync caches (call on sign-out). */
export function resetSupabaseSyncCaches() {
  lastProfileUpsertKey = '';
  lastSavedKhataHash = '';
  lastStoreListingsFingerprint = '';
  lastPublicBillsFingerprint = '';
  lastObserversFingerprint = '';
  lastStoreListingRowHashes.clear();
  lastPublicBillRowHashes.clear();
  lastSyncedObserverEmails = null;
  cachedProfileSearches.clear();
  cachedRegisteredUsers = null;
  inFlightKhataFetch = null;
}

export interface RegisteredUser {
  id?: string;
  email: string;
  name: string;
}

const isMissingTableError = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  return code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(msg);
};

export const isCloudTableMissing = (): boolean => cloudTableMissing;
export const isProfilesTableMissing = (): boolean => profilesTableMissing;
export const isApprovalsTableMissing = (): boolean => approvalsTableMissing;

export async function upsertUserProfile(user: { id: string; email: string; name: string }) {
  if (!supabase || profilesTableMissing || !user.id || !user.email) return null;
  const normalizedEmail = user.email.toLowerCase();
  const key = `${user.id}:${normalizedEmail}:${user.name}`;
  if (key === lastProfileUpsertKey) return null;
  lastProfileUpsertKey = key;
  const payload = { id: user.id, email: normalizedEmail, name: user.name, updated_at: new Date().toISOString() };
  // Skip echoing back the row to save egress (trigger on auth.users already syncs profiles).
  const { error } = await supabase.from(PROFILES_TABLE).upsert(payload, { onConflict: 'id' });
  if (error) {
    lastProfileUpsertKey = '';
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  return payload;
}

export async function fetchRegisteredUsers(force = false): Promise<RegisteredUser[]> {
  if (!supabase || profilesTableMissing) return [];
  if (!force && cachedRegisteredUsers && Date.now() - cachedRegisteredUsers.at < 60_000) {
    return cachedRegisteredUsers.items;
  }
  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select('id, email, name')
    .order('name', { ascending: true })
    .limit(200);
  if (error) {
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return [];
    }
    throw error;
  }
  const items = Array.isArray(data) ? (data as RegisteredUser[]) : [];
  cachedRegisteredUsers = { at: Date.now(), items };
  return items;
}

export async function findRegisteredUserByEmail(email: string): Promise<RegisteredUser | null> {
  if (!supabase || profilesTableMissing) return null;
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select('id, email, name')
    .eq('email', normalized)
    .limit(1)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  if (!data || String((data as RegisteredUser).email || '').trim().toLowerCase() !== normalized) return null;
  return data as RegisteredUser;
}

export async function searchRegisteredUsers(query: string): Promise<RegisteredUser[]> {
  if (!supabase || profilesTableMissing) return [];
  const safe = query.trim().replace(/[,%()*\\]/g, '').toLowerCase();
  if (!safe) return [];
  const cached = cachedProfileSearches.get(safe);
  if (cached && Date.now() - cached.at < 60_000) return cached.items;
  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select('id, email, name')
    .or(`email.ilike.%${safe}%,name.ilike.%${safe}%`)
    .order('name', { ascending: true })
    .limit(20);
  if (error) {
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return [];
    }
    throw error;
  }
  const items = Array.isArray(data) ? (data as RegisteredUser[]) : [];
  if (cachedProfileSearches.size > 40) cachedProfileSearches.clear();
  cachedProfileSearches.set(safe, { at: Date.now(), items });
  return items;
}

export async function saveKhataStateToCloud(state: unknown) {
  if (!supabase || cloudTableMissing) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;
  // Skip identical full-JSONB writes to cut write IO and Realtime broadcasts.
  const stateHash = fastHash(`${userId}|${JSON.stringify(state)}`);
  if (stateHash === lastSavedKhataHash) return null;
  const payload = { id: userId, owner_id: userId, state, updated_at: new Date().toISOString() };
  // Only select updated_at to avoid echoing back the full state JSONB blob (saves ~50% egress).
  const { data, error } = await supabase.from(TABLE).upsert(payload, { onConflict: 'id' }).select('updated_at').single();
  if (error) {
    if (isMissingTableError(error)) {
      cloudTableMissing = true;
      console.warn("Supabase table 'public.khata_states' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  lastSavedKhataHash = stateHash;
  return data;
}

export async function fetchKhataStateFromCloud() {
  if (!supabase || cloudTableMissing) return null;
  if (inFlightKhataFetch) return inFlightKhataFetch;
  inFlightKhataFetch = (async () => {
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(TABLE).select('state, updated_at').eq('id', userId).maybeSingle();
    if (error) {
      if (isMissingTableError(error)) {
        cloudTableMissing = true;
        console.warn("Supabase table 'public.khata_states' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
        return null;
      }
      throw error;
    }
    const row = data as { state?: any; updated_at?: string } | null;
    if (!row?.state) return null;
    return { ...row.state, updatedAt: row.updated_at || row.state.updatedAt };
  })();
  try {
    return await inFlightKhataFetch;
  } finally {
    inFlightKhataFetch = null;
  }
}

export function subscribeKhataStateRealtime(onChange: (state: any) => void, ownerId?: string) {
  if (!supabase) return null;
  const channel = supabase
    .channel(`khata-states-realtime-${ownerId || 'self'}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE, ...(ownerId ? { filter: `id=eq.${ownerId}` } : {}) },
      (payload: any) => {
        if (ownerId && payload?.new?.id && payload.new.id !== ownerId) return;
        const next = payload?.new?.state;
        if (next) onChange({ ...next, updatedAt: payload?.new?.updated_at || next.updatedAt });
      },
    )
    .subscribe();
  return {
    channel,
    unsubscribe: async () => {
      try { await supabase.removeChannel(channel); } catch { try { (channel as any).unsubscribe?.(); } catch {} }
    },
  };
}

/** Syncs the owner's public bill snapshots so /bill/:id works without exposing private khata_states. */
export async function syncPublicBillsToCloud(state: any): Promise<void> {
  if (!supabase || publicBillsTableMissing) return;
  const userId = await getCurrentUserId();
  if (!userId) return;
  const entries: Array<{ bill_id: string; bill: any; bill_sig: string }> = [];
  const seen = new Set<string>();
  const push = (bill: any, billSig: any) => {
    const id = String(bill?.billId || '').trim();
    if (!id || !billSig || seen.has(id.toUpperCase())) return;
    seen.add(id.toUpperCase());
    entries.push({ bill_id: id, bill, bill_sig: String(billSig) });
  };
  (Array.isArray(state?.transactions) ? state.transactions : []).forEach((t: any) => {
    if (t?.bill && t?.billSig) push(t.bill, t.billSig);
  });
  (Array.isArray(state?.bills) ? state.bills : []).forEach((b: any) => {
    if (b?.bill && b?.billSig) push(b.bill, b.billSig);
  });
  const fingerprint = fastHash(`${userId}|${entries.map((e) => `${e.bill_id}:${e.bill_sig}`).join(',')}`);
  if (fingerprint === lastPublicBillsFingerprint) return;

  // Per-row delta sync: upsert ONLY new or modified bills instead of the full list.
  const nextRowHashes = new Map<string, string>();
  const changedEntries = entries.filter((e) => {
    const rowHash = `${e.bill_sig}:${fastHash(JSON.stringify(e.bill))}`;
    nextRowHashes.set(e.bill_id, rowHash);
    return lastPublicBillRowHashes.get(e.bill_id) !== rowHash;
  });

  const now = new Date().toISOString();
  if (changedEntries.length > 0) {
    const rows = changedEntries.map((e) => ({ ...e, owner_id: userId, updated_at: now }));
    const { error } = await supabase.from(PUBLIC_BILLS_TABLE).upsert(rows, { onConflict: 'bill_id' });
    if (error) {
      if (isMissingTableError(error)) { publicBillsTableMissing = true; return; }
      console.warn('public_bills upsert failed:', error.message);
      return;
    }
  }
  const removedIds = Array.from(lastPublicBillRowHashes.keys()).filter((id) => !seen.has(id.toUpperCase()));
  if (lastPublicBillRowHashes.size > 0 && removedIds.length > 0) {
    // Delete known removed bill IDs directly without an extra SELECT round-trip.
    await supabase.from(PUBLIC_BILLS_TABLE).delete().eq('owner_id', userId).in('bill_id', removedIds);
  } else if (lastPublicBillRowHashes.size === 0) {
    const { data: existing, error: selErr } = await supabase
      .from(PUBLIC_BILLS_TABLE)
      .select('bill_id')
      .eq('owner_id', userId);
    if (selErr) {
      if (isMissingTableError(selErr)) publicBillsTableMissing = true;
      return;
    }
    const stale = (existing || []).map((r: any) => String(r.bill_id)).filter((id) => !seen.has(id.toUpperCase()));
    if (stale.length > 0) {
      await supabase.from(PUBLIC_BILLS_TABLE).delete().eq('owner_id', userId).in('bill_id', stale);
    }
  }
  lastPublicBillRowHashes.clear();
  nextRowHashes.forEach((v, k) => lastPublicBillRowHashes.set(k, v));
  lastPublicBillsFingerprint = fingerprint;
}

/** Public narrow lookup for /bill/:id via SECURITY DEFINER RPC (safe for anonymous verifiers). */
export async function fetchPublicBillFromCloud(billId: string): Promise<{ billId: string; bill: any; billSig: string } | null> {
  if (!supabase || publicBillsTableMissing) return null;
  const cleanId = String(billId || '').trim();
  if (!cleanId) return null;
  const { data, error } = await supabase.rpc('get_public_bill', { p_bill_id: cleanId });
  if (error) {
    if (isMissingTableError(error) || /get_public_bill/i.test(String(error.message || ''))) {
      publicBillsTableMissing = true;
      return null;
    }
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.bill || !row?.bill_sig) return null;
  return { billId: String(row.bill_id || cleanId), bill: row.bill, billSig: String(row.bill_sig) };
}

/** Syncs the owner's observer email grants to public.khata_observers for real cross-user read-only access. */
export async function syncObserversToCloud(observers: any[]): Promise<void> {
  if (!supabase || observersTableMissing) return;
  const userId = await getCurrentUserId();
  if (!userId) return;
  const clean = (Array.isArray(observers) ? observers : [])
    .map((o) => ({
      owner_id: userId,
      observer_email: String(o?.contact || '').trim().toLowerCase(),
      observer_name: String(o?.name || '').trim(),
      role: String(o?.role || 'Observer'),
    }))
    .filter((o) => Boolean(o.observer_email));
  const fingerprint = fastHash(`${userId}|${JSON.stringify(clean)}`);
  if (fingerprint === lastObserversFingerprint) return;

  if (clean.length > 0) {
    const { error } = await supabase.from(OBSERVERS_TABLE).upsert(clean, { onConflict: 'owner_id,observer_email' });
    if (error) {
      if (isMissingTableError(error)) { observersTableMissing = true; return; }
      console.warn('khata_observers upsert failed:', error.message);
      return;
    }
  }
  const keepEmails = new Set(clean.map((o) => o.observer_email));
  if (lastSyncedObserverEmails !== null) {
    const removedEmails = Array.from(lastSyncedObserverEmails).filter((em) => !keepEmails.has(em));
    if (removedEmails.length > 0) {
      await supabase
        .from(OBSERVERS_TABLE)
        .delete()
        .eq('owner_id', userId)
        .in('observer_email', removedEmails);
    }
  } else {
    const { data: existing, error: selErr } = await supabase
      .from(OBSERVERS_TABLE)
      .select('id, observer_email')
      .eq('owner_id', userId);
    if (selErr) {
      if (isMissingTableError(selErr)) observersTableMissing = true;
      return;
    }
    const staleIds = (existing || [])
      .filter((r: any) => !keepEmails.has(String(r.observer_email || '').trim().toLowerCase()))
      .map((r: any) => r.id);
    if (staleIds.length > 0) {
      await supabase.from(OBSERVERS_TABLE).delete().in('id', staleIds);
    }
  }
  lastSyncedObserverEmails = keepEmails;
  lastObserversFingerprint = fingerprint;
}

/** Fetches read-only khatas shared with the signed-in user's email via khata_observers RLS. */
export async function fetchSharedKhatasFromCloud(): Promise<Array<{ id: string; name: string; ownerName: string; contact: string; role: string; transactions: any[]; fromObserver: boolean }>> {
  if (!supabase || observersTableMissing || cloudTableMissing) return [];
  const user = await getCurrentSessionUser();
  if (!user?.id || !user.email) return [];
  const { data: grants, error: grantErr } = await supabase
    .from(OBSERVERS_TABLE)
    .select('id, owner_id, role')
    .eq('observer_email', user.email.toLowerCase());
  if (grantErr) {
    if (isMissingTableError(grantErr)) observersTableMissing = true;
    return [];
  }
  const ownerIds = Array.from(new Set((grants || []).map((g: any) => String(g.owner_id)).filter((id) => id && id !== user.id)));
  if (!ownerIds.length) return [];
  // Select ONLY needed JSONB sub-paths (skips products, batches, stockHistory, bills) to cut egress.
  const { data: states, error: stErr } = await supabase
    .from(TABLE)
    .select('owner_id, business:state->business, owner:state->user, transactions:state->transactions')
    .in('owner_id', ownerIds);
  if (stErr || !Array.isArray(states)) return [];
  return states.map((row: any) => {
    const biz = row.business || {};
    const owner = row.owner || {};
    const grant = (grants || []).find((g: any) => g.owner_id === row.owner_id);
    return {
      id: `shared_${row.owner_id}`,
      name: String(biz.name || owner.name || 'Shared Khata'),
      ownerName: String(biz.ownerName || owner.name || ''),
      contact: String(biz.phone || owner.email || 'Observer Access'),
      role: String(grant?.role || 'Observer'),
      transactions: Array.isArray(row.transactions) ? row.transactions : [],
      fromObserver: true,
    };
  });
}

export async function fetchApprovalsFromCloud(): Promise<ApprovalItem[]> {
  if (!supabase || approvalsTableMissing) return [];
  const { data, error } = await supabase
    .from(APPROVALS_TABLE)
    .select('id, owner_id, title, description, requested_by, amount, type, status, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingTableError(error)) {
      approvalsTableMissing = true;
      console.warn("Supabase table 'public.approvals' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return [];
    }
    throw error;
  }
  return Array.isArray(data) ? (data as ApprovalItem[]) : [];
}

export async function updateApprovalStatusInCloud(id: string, status: ApprovalStatus): Promise<ApprovalItem | null> {
  if (!supabase || approvalsTableMissing) return null;
  const { data, error } = await supabase
    .from(APPROVALS_TABLE)
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) {
      approvalsTableMissing = true;
      console.warn("Supabase table 'public.approvals' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  if (data) {
    broadcastApprovalEvent({ event: 'UPSERT', item: data as ApprovalItem });
  }
  return (data as ApprovalItem) || null;
}

const STORE_LISTINGS_TABLE = 'store_listings';
let storeListingsTableMissing = false;
let storeListingsHasImagesColumn = true;
let storeListingsSupportsExtendedSourceTypes = true;

export async function fetchStoreListingsFromCloud(): Promise<any[]> {
  if (!supabase || storeListingsTableMissing) return [];
  const { data, error } = await supabase
    .from(STORE_LISTINGS_TABLE)
    .select('id, store_name, store_phone, store_address, store_city, store_pincode, store_map_url, product_name, sku, barcode, category, source_type, manufacturer, packaging_type, base_unit, pack_size, pack_unit, selling_rate, mrp, qty, reorder_level, updated_at')
    .eq('public_listed', true)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (error) {
    if (isMissingTableError(error)) {
      storeListingsTableMissing = true;
      return [];
    }
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

/** Syncs active business products to public.store_listings (only when changed, zero Auth HTTP round-trip). */
export async function syncStoreListingsToCloud(state: any): Promise<boolean> {
  if (!supabase || storeListingsTableMissing) return false;
  try {
    const userId = await getCurrentUserId();
    if (!userId) return false;
    const biz = state?.business || {};
    const hasBusiness = Boolean(state?.hasBusiness);
    const isPublic = hasBusiness && biz.publicListed !== false;
    const products: any[] = Array.isArray(state?.products) ? state.products : [];
    const activeProducts = hasBusiness ? products.filter((p) => p && p.isActive !== false && p.id) : [];

    const payloadRows = activeProducts.map((p) => ({
      id: `${userId}:${p.id}`,
      owner_id: userId,
      store_name: String(biz.name || 'Denapawna Store'),
      store_phone: String(biz.phone || ''),
      store_address: String(biz.address || ''),
      store_city: String(biz.city || ''),
      store_pincode: String(biz.pincode || ''),
      store_map_url: String(biz.mapUrl || ''),
      public_listed: isPublic,
      product_name: String(p.name || 'Item'),
      sku: String(p.sku || ''),
      barcode: String(p.barcode || ''),
      category: String(p.category || 'General'),
      source_type:
        p.sourceType === 'company'
          ? 'company'
          : storeListingsSupportsExtendedSourceTypes && (p.sourceType === 'self_made' || p.sourceType === 'service')
            ? p.sourceType
            : 'local',
      manufacturer: p.sourceType === 'company' ? String(p.manufacturer || '') : '',
      packaging_type: p.packagingType === 'packaged' ? 'packaged' : 'loose',
      base_unit: String(p.baseUnit || p.unit || 'pcs'),
      pack_size: p.packagingType === 'packaged' ? Math.max(0.001, Number(p.packSize) || 1) : 1,
      pack_unit: p.packagingType === 'packaged' ? String(p.packUnit || 'packet') : null,
      selling_rate: Math.max(0, Number(p.sellingRate ?? p.price ?? 0)),
      mrp: Math.max(0, Number(p.mrp || 0)),
      qty: Math.max(0, Number(p.qty || 0)),
      reorder_level: Math.max(0, Number(p.reorderLevel ?? 5)),
      ...(storeListingsHasImagesColumn
        ? {
            images: Array.isArray(p.images)
              ? p.images.filter((u: unknown) => typeof u === 'string' && /^https:\/\//i.test(u)).slice(0, 9)
              : [],
          }
        : {}),
    }));

    const fingerprint = fastHash(`${userId}|${storeListingsHasImagesColumn ? 'img' : 'noimg'}|${JSON.stringify(payloadRows)}`);
    if (fingerprint === lastStoreListingsFingerprint) return false;

    // Per-row delta sync: upsert ONLY products whose listing data actually changed.
    const nextRowHashes = new Map<string, string>();
    const changedPayloadRows = payloadRows.filter((r) => {
      const h = fastHash(JSON.stringify(r));
      nextRowHashes.set(r.id, h);
      return lastStoreListingRowHashes.get(r.id) !== h;
    });

    if (changedPayloadRows.length > 0) {
      const now = new Date().toISOString();
      const rows = changedPayloadRows.map((r) => ({ ...r, updated_at: now }));
      let { error } = await supabase.from(STORE_LISTINGS_TABLE).upsert(rows, { onConflict: 'id' });
      if (error && storeListingsHasImagesColumn && /images/i.test(String(error.message || ''))) {
        storeListingsHasImagesColumn = false;
        const strippedRows = rows.map(({ images: _img, ...rest }) => rest);
        const retry = await supabase.from(STORE_LISTINGS_TABLE).upsert(strippedRows, { onConflict: 'id' });
        error = retry.error;
      }
      if (error && storeListingsSupportsExtendedSourceTypes && /source_type|check constraint/i.test(String(error.message || ''))) {
        storeListingsSupportsExtendedSourceTypes = false;
        const fallbackRows = rows.map((r) => ({
          ...r,
          source_type: r.source_type === 'company' ? 'company' : 'local',
        }));
        const strippedRows = storeListingsHasImagesColumn
          ? fallbackRows
          : fallbackRows.map(({ images: _img, ...rest }) => rest);
        const retry = await supabase.from(STORE_LISTINGS_TABLE).upsert(strippedRows, { onConflict: 'id' });
        error = retry.error;
      }
      if (error) {
        if (isMissingTableError(error)) {
          storeListingsTableMissing = true;
          return false;
        }
        console.warn('store_listings upsert failed:', error.message);
        return false;
      }
    }

    // Only query existing IDs for pruning on initial sync; otherwise delete removedLocal directly.
    const keepIds = new Set(activeProducts.map((p) => `${userId}:${p.id}`));
    const removedLocal = Array.from(lastStoreListingRowHashes.keys()).filter((id) => !keepIds.has(id));
    if (lastStoreListingRowHashes.size > 0 && removedLocal.length > 0) {
      await supabase.from(STORE_LISTINGS_TABLE).delete().eq('owner_id', userId).in('id', removedLocal);
    } else if (lastStoreListingRowHashes.size === 0) {
      const { data: existing, error: selErr } = await supabase
        .from(STORE_LISTINGS_TABLE)
        .select('id')
        .eq('owner_id', userId);
      if (selErr) {
        if (isMissingTableError(selErr)) storeListingsTableMissing = true;
        return false;
      }
      const staleIds = (existing || []).map((r: any) => String(r.id)).filter((id) => !keepIds.has(id));
      if (staleIds.length > 0) {
        await supabase.from(STORE_LISTINGS_TABLE).delete().eq('owner_id', userId).in('id', staleIds);
      }
    }
    lastStoreListingRowHashes.clear();
    nextRowHashes.forEach((v, k) => lastStoreListingRowHashes.set(k, v));
    lastStoreListingsFingerprint = fingerprint;
    return true;
  } catch (err) {
    console.warn('store_listings sync error:', err);
    return false;
  }
}

export function broadcastApprovalEvent(payload: { event: 'UPSERT' | 'DELETE'; item?: ApprovalItem; id?: string }) {
  try {
    approvalsChannelRef?.send({
      type: 'broadcast',
      event: 'approval_update',
      payload,
    });
  } catch {}
}

export function subscribeApprovalsRealtime(
  onChange: (payload: { event: 'UPSERT' | 'DELETE'; item?: ApprovalItem; id?: string }) => void,
  onStatus?: (status: WsConnectionStatus) => void,
  ownerId?: string,
) {
  if (!supabase) {
    onStatus?.('disconnected');
    return null;
  }
  onStatus?.('connecting');
  const channel = supabase
    .channel(`approvals-ws-${ownerId || 'self'}`, { config: { broadcast: { self: false } } })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: APPROVALS_TABLE,
        ...(ownerId ? { filter: `owner_id=eq.${ownerId}` } : {}),
      },
      (payload: any) => {
        if (payload.eventType === 'DELETE') {
          const oldId = payload?.old?.id;
          if (oldId) onChange({ event: 'DELETE', id: String(oldId) });
          return;
        }
        const next = payload?.new;
        if (next?.id) onChange({ event: 'UPSERT', item: next as ApprovalItem });
      }
    )
    .on('broadcast', { event: 'approval_update' }, (msg: any) => {
      if (msg?.payload) onChange(msg.payload);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onStatus?.('connected');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') onStatus?.('disconnected');
      else onStatus?.('connecting');
    });
  approvalsChannelRef = channel;
  return {
    channel,
    unsubscribe: async () => {
      if (approvalsChannelRef === channel) approvalsChannelRef = null;
      try { await supabase.removeChannel(channel); } catch { try { (channel as any).unsubscribe?.(); } catch {} }
    },
  };
}
