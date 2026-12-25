import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { queryClient } from './queryClient';
import { REALTIME_TABLE_QUERY_KEYS } from './queryKeys';

// Coalesce bursts (e.g. a store_listings upsert of many rows) into one refetch per table.
const INVALIDATE_DEBOUNCE_MS = 75;
const pendingTimers = new Map<string, number>();

export function invalidateRealtimeTable(table: string, immediate = false) {
  const keys = REALTIME_TABLE_QUERY_KEYS[table];
  if (!keys?.length || typeof window === 'undefined') return;

  const existing = pendingTimers.get(table);
  if (existing) window.clearTimeout(existing);

  const run = () => {
    pendingTimers.delete(table);
    keys.forEach((queryKey) => {
      void queryClient.invalidateQueries({ queryKey, refetchType: 'active' });
    });
  };

  if (immediate) run();
  else pendingTimers.set(table, window.setTimeout(run, INVALIDATE_DEBOUNCE_MS));
}

/**
 * Single Supabase Realtime subscription that keeps React Query caches fresh:
 * every postgres_changes event invalidates the queries backed by that table,
 * causing active useQuery hooks to refetch automatically in realtime.
 */
export function startSupabaseRealtimeQuerySync() {
  if (!supabase || typeof window === 'undefined') return null;

  const tables = Object.keys(REALTIME_TABLE_QUERY_KEYS);
  // Unique suffix avoids channel-name collisions during React StrictMode remounts.
  const channel: RealtimeChannel = supabase.channel(
    `react-query-realtime-${Math.random().toString(36).slice(2, 8)}`
  );

  tables.forEach((table) => {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => invalidateRealtimeTable(table)
    );
  });

  channel.subscribe((status) => {
    // Catch up on writes missed while disconnected / before the socket was ready.
    if (status === 'SUBSCRIBED') {
      tables.forEach((table) => invalidateRealtimeTable(table, true));
    }
  });

  return {
    channel,
    unsubscribe: async () => {
      pendingTimers.forEach((timer) => window.clearTimeout(timer));
      pendingTimers.clear();
      try {
        await supabase.removeChannel(channel);
      } catch {
        try { channel.unsubscribe?.(); } catch {}
      }
    },
  };
}
