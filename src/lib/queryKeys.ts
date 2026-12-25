export const queryKeys = {
  khataState: ['khata-state'] as const,
  approvals: ['approvals'] as const,
  storeListings: ['store-listings'] as const,
  publicListings: ['public-listings'] as const,
  profiles: ['profiles'] as const,
};

/** Tables published to supabase_realtime and the React Query caches they refresh. */
export const REALTIME_TABLE_QUERY_KEYS: Record<string, readonly (readonly unknown[])[]> = {
  khata_states: [queryKeys.khataState],
  approvals: [queryKeys.approvals],
  store_listings: [queryKeys.storeListings, queryKeys.publicListings],
  profiles: [queryKeys.profiles],
};
