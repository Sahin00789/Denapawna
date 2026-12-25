import { useEffect } from 'react';
import { startSupabaseRealtimeQuerySync } from '../lib/supabaseRealtime';

/** Mounts once inside QueryClientProvider to bridge Supabase Realtime -> React Query. */
export default function SupabaseRealtimeQuerySync() {
  useEffect(() => {
    const subscription = startSupabaseRealtimeQuerySync();
    return () => {
      void subscription?.unsubscribe();
    };
  }, []);
  return null;
}
