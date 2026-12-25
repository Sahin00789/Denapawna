import { useQuery } from '@tanstack/react-query';
import {
  fetchApprovalsFromCloud,
  fetchKhataStateFromCloud,
  fetchRegisteredUsers,
  fetchStoreListingsFromCloud,
  isSupabaseConfigured,
} from '../lib/supabase';
import { queryKeys } from '../lib/queryKeys';

/** Cloud khata state; automatically refetched when public.khata_states changes in Realtime. */
export function useKhataStateQuery() {
  return useQuery({
    queryKey: queryKeys.khataState,
    queryFn: () => fetchKhataStateFromCloud(),
    enabled: isSupabaseConfigured(),
  });
}

/** Approvals list; automatically refetched when public.approvals changes in Realtime. */
export function useApprovalsQuery() {
  return useQuery({
    queryKey: queryKeys.approvals,
    queryFn: () => fetchApprovalsFromCloud(),
    enabled: isSupabaseConfigured(),
  });
}

/** Public store products; automatically refetched when public.store_listings changes in Realtime. */
export function useStoreListingsQuery() {
  return useQuery({
    queryKey: queryKeys.storeListings,
    queryFn: () => fetchStoreListingsFromCloud(),
    enabled: isSupabaseConfigured(),
  });
}

/** Registered user profiles; automatically refetched when public.profiles changes in Realtime. */
export function useRegisteredUsersQuery() {
  return useQuery({
    queryKey: queryKeys.profiles,
    queryFn: () => fetchRegisteredUsers(),
    enabled: isSupabaseConfigured(),
  });
}
