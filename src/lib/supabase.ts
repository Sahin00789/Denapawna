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
const ROW_ID = 'default';
let cloudTableMissing = false;
let profilesTableMissing = false;
let approvalsTableMissing = false;
let lastProfileUpsertKey = '';
let approvalsChannelRef: RealtimeChannel | null = null;

export interface RegisteredUser {
  id?: string;
  email: string;
  name: string;
}

const isMissingTableError = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  return code === 'PGRST205' || /could not find the table/i.test(msg);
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
  const { data, error } = await supabase.from(PROFILES_TABLE).upsert(payload, { onConflict: 'id' }).select().maybeSingle();
  if (error) {
    lastProfileUpsertKey = '';
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  return data;
}

export async function fetchRegisteredUsers(): Promise<RegisteredUser[]> {
  if (!supabase || profilesTableMissing) return [];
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
  return Array.isArray(data) ? (data as RegisteredUser[]) : [];
}

export async function findRegisteredUserByEmail(email: string): Promise<RegisteredUser | null> {
  if (!supabase || profilesTableMissing) return null;
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  const escaped = normalized.replace(/[\\%_]/g, '\\$&');
  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select('id, email, name')
    .ilike('email', escaped)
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
  const safe = query.trim().replace(/[,%()*\\]/g, '');
  if (!safe) return [];
  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select('id, email, name')
    .or(`email.ilike.%${safe}%,name.ilike.%${safe}%`)
    .order('name', { ascending: true })
    .limit(8);
  if (error) {
    if (isMissingTableError(error)) {
      profilesTableMissing = true;
      console.warn("Supabase table 'public.profiles' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return [];
    }
    throw error;
  }
  return Array.isArray(data) ? (data as RegisteredUser[]) : [];
}

export async function saveKhataStateToCloud(state: unknown) {
  if (!supabase || cloudTableMissing) return null;
  const payload = { id: ROW_ID, state, updated_at: new Date().toISOString() };
  const { data, error } = await supabase.from(TABLE).upsert(payload, { onConflict: 'id' }).select().single();
  if (error) {
    if (isMissingTableError(error)) {
      cloudTableMissing = true;
      console.warn("Supabase table 'public.khata_states' is missing. Run supabase/schema.sql in your Supabase SQL Editor.");
      return null;
    }
    throw error;
  }
  return data;
}

export async function fetchKhataStateFromCloud() {
  if (!supabase || cloudTableMissing) return null;
  const { data, error } = await supabase.from(TABLE).select('state, updated_at').eq('id', ROW_ID).maybeSingle();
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
}

export function subscribeKhataStateRealtime(onChange: (state: any) => void) {
  if (!supabase) return null;
  const channel = supabase
    .channel('khata-states-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `id=eq.${ROW_ID}` }, (payload: any) => {
      const next = payload?.new?.state;
      if (next) onChange({ ...next, updatedAt: payload?.new?.updated_at || next.updatedAt });
    })
    .subscribe();
  return {
    channel,
    unsubscribe: async () => {
      try { await supabase.removeChannel(channel); } catch { try { (channel as any).unsubscribe?.(); } catch {} }
    },
  };
}

export async function fetchApprovalsFromCloud(): Promise<ApprovalItem[]> {
  if (!supabase || approvalsTableMissing) return [];
  const { data, error } = await supabase
    .from(APPROVALS_TABLE)
    .select('*')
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
  onStatus?: (status: WsConnectionStatus) => void
) {
  if (!supabase) {
    onStatus?.('disconnected');
    return null;
  }
  onStatus?.('connecting');
  const channel = supabase
    .channel('approvals-ws', { config: { broadcast: { self: false } } })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: APPROVALS_TABLE },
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
