import type { Session, SupabaseClient } from '@supabase/supabase-js';

const DEVICE_ID_KEY = 'denapawna.device_id';
const AUTH_STORAGE_PREFIX = 'denapawna.auth';
const DEVICE_SESSIONS_TABLE = 'device_sessions';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
const REFRESH_LEAD_MS = 10 * 60 * 1000;
const KEEP_ALIVE_INTERVAL_MS = 5 * 60 * 1000;

let fallbackDeviceId = '';
let deviceTableMissing = false;
let lastSyncAt = 0;

/** A stable, permanent identifier for this browser/device. Never cleared on sign-out. */
export function getDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
    const created =
      globalThis.crypto?.randomUUID?.() ||
      `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    if (!fallbackDeviceId) fallbackDeviceId = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    return fallbackDeviceId;
  }
}

interface StoredAuthEnvelope {
  deviceId: string;
  value: string;
}

interface SessionMeta {
  userId: string;
  sessionId: string | null;
  accessToken: string;
}

function decodeJwtPayload(token?: string): Record<string, any> | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function getSessionMetaFromRaw(raw?: string | null): SessionMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const accessToken = String(parsed?.access_token || '');
    const payload = decodeJwtPayload(accessToken);
    const userId = String(payload?.sub || parsed?.user?.id || '');
    if (!accessToken || !userId) return null;
    const sessionId = payload?.session_id ? String(payload.session_id) : null;
    return { userId, sessionId, accessToken };
  } catch {
    return null;
  }
}

function getSessionMetaFromSession(session?: Session | null): SessionMeta | null {
  if (!session?.access_token) return null;
  const payload = decodeJwtPayload(session.access_token);
  const userId = String(payload?.sub || session.user?.id || '');
  if (!userId) return null;
  return {
    userId,
    sessionId: payload?.session_id ? String(payload.session_id) : null,
    accessToken: session.access_token,
  };
}

/**
 * Supabase storage adapter that binds the persisted refresh/access token pair to one device:
 * - the storage key is namespaced by deviceId
 * - the stored value is wrapped in an envelope carrying deviceId
 * - a session saved on another device is rejected (deleted + never restored)
 * - saving a session registers/binds it in public.device_sessions
 */
export function createDeviceBoundStorage(deviceId: string) {
  const boundKey = (key: string) => `${AUTH_STORAGE_PREFIX}.${deviceId}.${key}`;
  return {
    getItem(key: string): string | null {
      try {
        const raw = window.localStorage.getItem(boundKey(key));
        if (!raw) return null;
        let envelope: StoredAuthEnvelope | null = null;
        try {
          envelope = JSON.parse(raw) as StoredAuthEnvelope;
        } catch {
          window.localStorage.removeItem(boundKey(key));
          return null;
        }
        if (envelope?.deviceId !== deviceId || typeof envelope.value !== 'string') {
          window.localStorage.removeItem(boundKey(key));
          return null;
        }
        return envelope.value;
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        window.localStorage.setItem(boundKey(key), JSON.stringify({ deviceId, value }));
      } catch {
        // Storage full or blocked; session stays in memory only.
      }
      const meta = getSessionMetaFromRaw(value);
      if (meta) {
        void syncDeviceSessionRecord({ deviceId, ...meta });
      }
    },
    removeItem(key: string): void {
      let meta: SessionMeta | null = null;
      try {
        const raw = window.localStorage.getItem(boundKey(key));
        if (raw) {
          try {
            const envelope = JSON.parse(raw) as StoredAuthEnvelope;
            meta = getSessionMetaFromRaw(envelope?.value);
          } catch {
            // ignore malformed envelope
          }
        }
        window.localStorage.removeItem(boundKey(key));
      } catch {
        // ignore storage errors
      }
      if (meta) {
        void revokeDeviceSessionRecord({ deviceId, ...meta });
      }
    },
  };
}

function restUrl(query = ''): string | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || deviceTableMissing) return null;
  return `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${DEVICE_SESSIONS_TABLE}${query ? `?${query}` : ''}`;
}

function authHeaders(accessToken: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY || '',
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

function isMissingTable(status: number, text: string): boolean {
  return (status === 404 || status === 400) && /could not find the table|relation .* does not exist|schema cache/i.test(text);
}

/** Binds/rebinds the current Supabase session to this device in public.device_sessions. */
export async function syncDeviceSessionRecord(
  record: SessionMeta & { deviceId: string },
  opts?: { clearRevoked?: boolean },
): Promise<void> {
  const url = restUrl();
  if (!url) return;
  try {
    const body: Record<string, any> = {
      user_id: record.userId,
      device_id: record.deviceId,
      session_id: record.sessionId,
      last_seen_at: new Date().toISOString(),
    };
    // Only clear revoked_at on explicit fresh sign-in so revoked sessions can't un-revoke themselves.
    if (opts?.clearRevoked) body.revoked_at = null;
    const res = await fetch(url, {
      method: 'POST',
      headers: authHeaders(record.accessToken, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (isMissingTable(res.status, text)) deviceTableMissing = true;
    }
  } catch {
    // Never block auth on the device binding table.
  }
}

export function syncDeviceSessionFromSession(
  session?: Session | null,
  opts?: { clearRevoked?: boolean },
): Promise<void> {
  const meta = getSessionMetaFromSession(session);
  if (!meta) return Promise.resolve();
  return syncDeviceSessionRecord({ deviceId: getDeviceId(), ...meta }, opts);
}

/** Revokes this device's server-side session binding (e.g. on sign-out). */
export async function revokeDeviceSessionRecord(record: SessionMeta & { deviceId: string }): Promise<void> {
  const url = restUrl(
    `user_id=eq.${encodeURIComponent(record.userId)}&device_id=eq.${encodeURIComponent(record.deviceId)}&revoked_at=is.null`
  );
  if (!url) return;
  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: authHeaders(record.accessToken, { Prefer: 'return=minimal' }),
      body: JSON.stringify({ revoked_at: new Date().toISOString() }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (isMissingTable(res.status, text)) deviceTableMissing = true;
    }
  } catch {
    // best effort
  }
}

export function revokeDeviceSessionFromSession(session?: Session | null): Promise<void> {
  const meta = getSessionMetaFromSession(session);
  if (!meta) return Promise.resolve();
  return revokeDeviceSessionRecord({ deviceId: getDeviceId(), ...meta });
}

/**
 * Verifies a restored session is still bound to this device on the server.
 * Returns true on transient/network errors or if the binding table has not been created yet,
 * and false only when the server definitively says there is no active binding for this device.
 */
export async function verifyDeviceSessionForDevice(session?: Session | null): Promise<boolean> {
  const meta = getSessionMetaFromSession(session);
  if (!meta) return true;
  const deviceId = getDeviceId();
  let query = `select=user_id&user_id=eq.${encodeURIComponent(meta.userId)}&device_id=eq.${encodeURIComponent(deviceId)}&revoked_at=is.null&limit=1`;
  if (meta.sessionId) query += `&session_id=eq.${encodeURIComponent(meta.sessionId)}`;
  const url = restUrl(query);
  if (!url) return true;
  try {
    const res = await fetch(url, { headers: authHeaders(meta.accessToken) });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (isMissingTable(res.status, text)) {
        deviceTableMissing = true;
        return true;
      }
      if (res.status === 401 || res.status === 403) return false;
      return true;
    }
    const rows = await res.json().catch(() => null);
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return true;
  }
}

/**
 * Keeps this device's session alive indefinitely:
 * Supabase refresh tokens do not expire when rotated, so proactive refreshes
 * (including after a tab was hidden/suspended) keep the session permanent on this device.
 */
export function startDeviceSessionKeepAlive(client: SupabaseClient): () => void {
  let stopped = false;
  let refreshing: Promise<unknown> | null = null;

  const check = async () => {
    if (stopped) return;
    try {
      const { data } = await client.auth.getSession();
      const session = data?.session;
      if (!session || stopped) return;
      const expiresAt = typeof session.expires_at === 'number' ? session.expires_at * 1000 : 0;
      let activeSession = session;
      if (expiresAt && expiresAt - Date.now() < REFRESH_LEAD_MS && !refreshing) {
        refreshing = client.auth.refreshSession().catch(() => null);
        const refreshed = await refreshing;
        refreshing = null;
        if (refreshed && typeof refreshed === 'object' && 'data' in refreshed) {
          activeSession = (refreshed as any).data?.session || session;
        }
      }
      if (Date.now() - lastSyncAt < KEEP_ALIVE_INTERVAL_MS) return;
      const meta = getSessionMetaFromSession(activeSession);
      if (meta) {
        const stillValid = await verifyDeviceSessionForDevice(activeSession);
        if (!stillValid) {
          await client.auth.signOut({ scope: 'local' }).catch(() => {});
          return;
        }
        lastSyncAt = Date.now();
        await syncDeviceSessionRecord({ deviceId: getDeviceId(), ...meta });
      }
    } catch {
      // ignore; autoRefreshToken will retry
    }
  };

  const onWake = () => {
    if (!document.hidden) void check();
  };
  window.addEventListener('focus', onWake);
  window.addEventListener('online', onWake);
  document.addEventListener('visibilitychange', onWake);
  const timer = window.setInterval(onWake, KEEP_ALIVE_INTERVAL_MS);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.removeEventListener('focus', onWake);
    window.removeEventListener('online', onWake);
    document.removeEventListener('visibilitychange', onWake);
  };
}
