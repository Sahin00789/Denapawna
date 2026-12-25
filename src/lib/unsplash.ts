/**
 * Product image fetcher with shared Supabase DB cache + localStorage cache.
 * Lookup order to minimize external API calls:
 *   1. localStorage cache (instant, 0 network calls)
 *   2. Supabase `public.product_image_cache` (0 Unsplash/Pixabay calls across all users/devices)
 *   3. Unsplash API (permanent `images.unsplash.com` CDN URLs) -> Pixabay fallback
 *      (saves newly fetched URLs back to Supabase DB + localStorage automatically).
 */
import { supabase } from './supabase';

export interface UnsplashProductImage {
  id: string;
  url: string; // crisp URL for product cards
  thumbUrl: string; // fast thumbnail URL for pickers
  alt: string;
  photographer: string;
  photographerUrl: string;
  photoLink: string;
  source: 'unsplash' | 'pixabay';
}

const CACHE_KEY = 'denapawna_product_img_cache_v2';
const CACHE_TABLE = 'product_image_cache';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_CACHE_ENTRIES = 80;
const UTM = 'utm_source=denapawna&utm_medium=referral';

interface CacheEntry {
  ts: number;
  items: UnsplashProductImage[];
}

const inFlight = new Map<string, Promise<UnsplashProductImage[]>>();
let dbCacheTableMissing = false;
let edgeFnUnavailable = false;

function getUnsplashKey(): string {
  return String(import.meta.env.VITE_UNSPLASH_ACCESS_KEY || '').trim();
}

function getPixabayKey(): string {
  return String(import.meta.env.VITE_PIXABAY_API_KEY || '').trim();
}

export function isUnsplashConfigured(): boolean {
  return Boolean(getUnsplashKey() || getPixabayKey());
}

export function normalizeImageQuery(rawQuery: string): string {
  return String(rawQuery || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function readCache(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, CacheEntry>) {
  try {
    const entries = Object.entries(cache)
      .filter(([, v]) => v && Array.isArray(v.items) && Date.now() - Number(v.ts || 0) < CACHE_TTL_MS)
      .sort((a, b) => Number(b[1].ts || 0) - Number(a[1].ts || 0))
      .slice(0, MAX_CACHE_ENTRIES);
    const next: Record<string, CacheEntry> = {};
    for (const [k, v] of entries) next[k] = v;
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function appendUtm(url: unknown): string {
  const s = String(url || '').trim();
  if (!s || !/^https?:\/\//i.test(s)) return '';
  return `${s}${s.includes('?') ? '&' : '?'}${UTM}`;
}

export function sanitizeImageUrl(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value || !/^https:\/\//i.test(value)) return '';
  try {
    const u = new URL(value);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function isMissingTableErr(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('could not find the table') || msg.includes('does not exist');
}

function normalizeCachedItems(raw: unknown): UnsplashProductImage[] {
  if (!Array.isArray(raw)) return [];
  const out: UnsplashProductImage[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const url = sanitizeImageUrl(item);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push({
        id: url,
        url,
        thumbUrl: url,
        alt: 'Product image',
        photographer: url.includes('pixabay') ? 'Pixabay' : 'Unsplash',
        photographerUrl: url.includes('pixabay') ? 'https://pixabay.com/' : `https://unsplash.com/?${UTM}`,
        photoLink: url.includes('pixabay') ? 'https://pixabay.com/' : `https://unsplash.com/?${UTM}`,
        source: url.includes('pixabay') ? 'pixabay' : 'unsplash',
      });
      continue;
    }
    const url = sanitizeImageUrl((item as any)?.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const thumbUrl = sanitizeImageUrl((item as any)?.thumbUrl) || url;
    const source: 'unsplash' | 'pixabay' = (item as any)?.source === 'pixabay' ? 'pixabay' : 'unsplash';
    out.push({
      id: String((item as any)?.id || url),
      url,
      thumbUrl,
      alt: String((item as any)?.alt || 'Product image'),
      photographer: String((item as any)?.photographer || (source === 'pixabay' ? 'Pixabay' : 'Unsplash')),
      photographerUrl: sanitizeImageUrl((item as any)?.photographerUrl) || (source === 'pixabay' ? 'https://pixabay.com/' : `https://unsplash.com/?${UTM}`),
      photoLink: sanitizeImageUrl((item as any)?.photoLink) || (source === 'pixabay' ? 'https://pixabay.com/' : `https://unsplash.com/?${UTM}`),
      source,
    });
  }
  return out;
}

async function readDbCache(queryKey: string): Promise<UnsplashProductImage[]> {
  if (!supabase || dbCacheTableMissing) return [];
  try {
    const { data, error } = await supabase
      .from(CACHE_TABLE)
      .select('images')
      .eq('query_key', queryKey)
      .maybeSingle();
    if (error) {
      if (isMissingTableErr(error)) dbCacheTableMissing = true;
      return [];
    }
    return normalizeCachedItems(data?.images);
  } catch {
    return [];
  }
}

async function writeDbCache(queryKey: string, items: UnsplashProductImage[]): Promise<void> {
  if (!supabase || dbCacheTableMissing || items.length === 0) return;
  try {
    // Store compact permanent URLs (Pixabay /get/ URLs expire in ~24h).
    const permanentOnly = items.filter((i) => i.source === 'unsplash');
    const toStore = (permanentOnly.length >= 3 ? permanentOnly : items)
      .slice(0, 24)
      .map((i) => ({ id: i.id, url: i.url, thumbUrl: i.thumbUrl, alt: i.alt, source: i.source }));
    const { error } = await supabase.from(CACHE_TABLE).upsert(
      {
        query_key: queryKey,
        images: toStore,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'query_key' },
    );
    if (error && isMissingTableErr(error)) {
      dbCacheTableMissing = true;
    }
  } catch {
    // Non-fatal: cache write failure should not block product editing
  }
}

async function searchUnsplash(query: string, perPage: number, page: number, key: string): Promise<UnsplashProductImage[]> {
  const params = new URLSearchParams({
    query,
    per_page: String(Math.max(3, Math.min(12, perPage))),
    page: String(Math.max(1, page)),
    orientation: 'squarish',
    content_filter: 'high',
  });
  const res = await fetch(`https://api.unsplash.com/search/photos?${params.toString()}`, {
    headers: {
      Authorization: `Client-ID ${key}`,
      'Accept-Version': 'v1',
    },
  });
  if (res.status === 403 || res.status === 429) throw new Error('Unsplash rate limit reached');
  if (res.status === 401) throw new Error('Invalid Unsplash Access Key');
  if (!res.ok) throw new Error(`Unsplash request failed (${res.status})`);
  const json = await res.json();
  const results: any[] = Array.isArray(json?.results) ? json.results : [];
  return results
    .map((p): UnsplashProductImage | null => {
      const url = sanitizeImageUrl(p?.urls?.small || p?.urls?.regular);
      const thumbUrl = sanitizeImageUrl(p?.urls?.thumb || p?.urls?.small);
      if (!url) return null;
      return {
        id: `un_${p?.id || url}`,
        url,
        thumbUrl: thumbUrl || url,
        alt: String(p?.alt_description || p?.description || query).trim(),
        photographer: String(p?.user?.name || 'Unsplash').trim(),
        photographerUrl: appendUtm(p?.user?.links?.html) || `https://unsplash.com/?${UTM}`,
        photoLink: appendUtm(p?.links?.html) || `https://unsplash.com/?${UTM}`,
        source: 'unsplash',
      };
    })
    .filter((x): x is UnsplashProductImage => Boolean(x));
}

async function searchPixabay(query: string, perPage: number, page: number, key: string): Promise<UnsplashProductImage[]> {
  const params = new URLSearchParams({
    key,
    q: query,
    image_type: 'photo',
    safesearch: 'true',
    per_page: String(Math.max(3, Math.min(20, perPage))),
    page: String(Math.max(1, page)),
  });
  const res = await fetch(`https://pixabay.com/api/?${params.toString()}`);
  if (res.status === 429) throw new Error('Pixabay rate limit reached');
  if (!res.ok) throw new Error(`Pixabay request failed (${res.status})`);
  const json = await res.json();
  const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
  return hits
    .map((h): UnsplashProductImage | null => {
      const url = sanitizeImageUrl(h?.webformatURL || h?.largeImageURL);
      const thumbUrl = sanitizeImageUrl(h?.previewURL || h?.webformatURL);
      if (!url) return null;
      const user = String(h?.user || 'Pixabay').trim();
      const pageUrl = sanitizeImageUrl(h?.pageURL) || 'https://pixabay.com/';
      return {
        id: `px_${h?.id || url}`,
        url,
        thumbUrl: thumbUrl || url,
        alt: String(h?.tags || query).trim(),
        photographer: user,
        photographerUrl: pageUrl,
        photoLink: pageUrl,
        source: 'pixabay',
      };
    })
    .filter((x): x is UnsplashProductImage => Boolean(x));
}

/**
 * Fetches product photos (Unsplash first for permanent CDN URLs, Pixabay fallback).
 * Reuses localStorage + Supabase `product_image_cache` unless `forceFreshPage` is supplied.
 */
export async function fetchProductImages(
  rawQuery: string,
  count = 9,
  opts: { page?: number; existing?: UnsplashProductImage[] } = {},
): Promise<UnsplashProductImage[]> {
  const queryKey = normalizeImageQuery(rawQuery);
  if (!queryKey) throw new Error('Enter a product name first');

  const page = Math.max(1, Math.round(opts.page || 1));
  const perPage = Math.max(3, Math.min(12, Math.round(count) || 9));
  const basePool = Array.isArray(opts.existing) ? opts.existing : [];

  // For page 1, check localStorage then Supabase DB before calling any external API.
  if (page === 1) {
    const local = readCache()[queryKey];
    if (local && Date.now() - Number(local.ts || 0) < CACHE_TTL_MS && local.items.length >= 3) {
      return local.items;
    }
    const fromDb = await readDbCache(queryKey);
    if (fromDb.length >= 3) {
      const nextCache = readCache();
      nextCache[queryKey] = { ts: Date.now(), items: fromDb };
      writeCache(nextCache);
      return fromDb;
    }
  }

  const unsplashKey = getUnsplashKey();
  const pixabayKey = getPixabayKey();
  if (!unsplashKey && !pixabayKey) {
    throw new Error('Add VITE_UNSPLASH_ACCESS_KEY or VITE_PIXABAY_API_KEY to .env');
  }

  const flightKey = `${queryKey}::p${page}`;
  const existingFlight = inFlight.get(flightKey);
  if (existingFlight) return existingFlight;

  const task = (async (): Promise<UnsplashProductImage[]> => {
    const merged: UnsplashProductImage[] = [];
    const seen = new Set<string>();
    const addUnique = (list: UnsplashProductImage[]) => {
      for (const item of list) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          merged.push(item);
        }
      }
    };
    addUnique(basePool);

    let lastError: Error | null = null;
    const beforeCount = merged.length;

    // 0) Prefer deployed Supabase Edge Function proxy (keeps API keys strictly server-side).
    if (supabase && !edgeFnUnavailable) {
      try {
        const { data, error } = await supabase.functions.invoke('product-images', {
          body: { query: queryKey, count: perPage, page },
        });
        if (!error && Array.isArray(data?.items)) {
          addUnique(normalizeCachedItems(data.items));
          if (merged.length - beforeCount >= 3 || (!unsplashKey && !pixabayKey)) {
            const capped = merged.slice(0, 24);
            const nextCache = readCache();
            nextCache[queryKey] = { ts: Date.now(), items: capped };
            writeCache(nextCache);
            return capped;
          }
        } else if (error) {
          edgeFnUnavailable = true;
        }
      } catch {
        edgeFnUnavailable = true;
      }
    }

    // 1) Fallback: Unsplash first — permanent CDN URLs safe to store in DB.
    if (unsplashKey) {
      try {
        addUnique(await searchUnsplash(queryKey, perPage, page, unsplashKey));
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }

    // 2) Pixabay fallback/top-up if Unsplash returned fewer than 3 new photos.
    if (merged.length - beforeCount < 3 && pixabayKey) {
      try {
        addUnique(await searchPixabay(queryKey, perPage, page, pixabayKey));
      } catch (err: any) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }

    if (merged.length === 0 && lastError) throw lastError;

    if (merged.length > 0) {
      const capped = merged.slice(0, 24);
      const nextCache = readCache();
      nextCache[queryKey] = { ts: Date.now(), items: capped };
      writeCache(nextCache);
      void writeDbCache(queryKey, capped);
      return capped;
    }
    return merged;
  })();

  inFlight.set(flightKey, task);
  try {
    return await task;
  } finally {
    inFlight.delete(flightKey);
  }
}
