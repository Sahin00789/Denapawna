// @ts-nocheck — Runs on Supabase Deno Edge Runtime (not Vite/Node TS).
// Supabase Edge Function: product-images
// Keeps UNSPLASH_ACCESS_KEY & PIXABAY_API_KEY strictly server-side and caches results
// in public.product_image_cache using the service role key.
//
// Deploy:
//   supabase secrets set UNSPLASH_ACCESS_KEY=... PIXABAY_API_KEY=...
//   supabase functions deploy product-images

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface CachedImage {
  id: string;
  url: string;
  thumbUrl: string;
  alt: string;
  source: 'unsplash' | 'pixabay';
}

const sanitizeHttps = (raw: unknown): string => {
  const s = String(raw ?? '').trim();
  if (!/^https:\/\//i.test(s)) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const query = String(body?.query || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const count = Math.max(3, Math.min(12, Number(body?.count) || 9));
    const page = Math.max(1, Number(body?.page) || 1);
    if (!query) {
      return new Response(JSON.stringify({ error: 'Missing query' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const admin = supabaseUrl && serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey) : null;

    if (admin && page === 1) {
      const { data: cached } = await admin
        .from('product_image_cache')
        .select('images')
        .eq('query_key', query)
        .maybeSingle();
      if (Array.isArray(cached?.images) && cached.images.length >= 3) {
        return new Response(JSON.stringify({ items: cached.images, cached: true }), {
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    const unsplashKey = Deno.env.get('UNSPLASH_ACCESS_KEY') || '';
    const pixabayKey = Deno.env.get('PIXABAY_API_KEY') || '';
    const merged: CachedImage[] = [];
    const seen = new Set<string>();
    const add = (item: CachedImage | null) => {
      if (!item || !item.url || seen.has(item.url)) return;
      seen.add(item.url);
      merged.push(item);
    };

    if (unsplashKey) {
      const params = new URLSearchParams({
        query,
        per_page: String(count),
        page: String(page),
        orientation: 'squarish',
        content_filter: 'high',
      });
      const res = await fetch(`https://api.unsplash.com/search/photos?${params.toString()}`, {
        headers: { Authorization: `Client-ID ${unsplashKey}`, 'Accept-Version': 'v1' },
      });
      if (res.ok) {
        const json = await res.json();
        for (const p of Array.isArray(json?.results) ? json.results : []) {
          const url = sanitizeHttps(p?.urls?.small || p?.urls?.regular);
          const thumbUrl = sanitizeHttps(p?.urls?.thumb || url) || url;
          add(url ? { id: `un_${p?.id || url}`, url, thumbUrl, alt: String(p?.alt_description || query), source: 'unsplash' } : null);
        }
      }
    }

    if (merged.length < 3 && pixabayKey) {
      const params = new URLSearchParams({
        key: pixabayKey,
        q: query,
        image_type: 'photo',
        safesearch: 'true',
        per_page: String(count),
        page: String(page),
      });
      const res = await fetch(`https://pixabay.com/api/?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        for (const h of Array.isArray(json?.hits) ? json.hits : []) {
          const url = sanitizeHttps(h?.webformatURL || h?.largeImageURL);
          const thumbUrl = sanitizeHttps(h?.previewURL || url) || url;
          add(url ? { id: `px_${h?.id || url}`, url, thumbUrl, alt: String(h?.tags || query), source: 'pixabay' } : null);
        }
      }
    }

    const permanentOnly = merged.filter((i) => i.source === 'unsplash');
    const toStore = (permanentOnly.length >= 3 ? permanentOnly : merged).slice(0, 24);
    if (admin && toStore.length > 0) {
      await admin.from('product_image_cache').upsert(
        { query_key: query, images: toStore, updated_at: new Date().toISOString() },
        { onConflict: 'query_key' },
      );
    }

    return new Response(JSON.stringify({ items: merged.slice(0, 24), cached: false }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String((err as Error)?.message || err) }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
