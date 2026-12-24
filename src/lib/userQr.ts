import { mountQrCode } from './billQr';

const GMAIL_DOMAIN = '@gmail.com';
const LOCAL_PART_RE = /^[a-z0-9._+-]+$/;

export const USER_QR_OPEN_EVENT = 'denapawna:open-user-qr-scanner';
export const USER_QR_CLOSE_EVENT = 'denapawna:close-user-qr-scanner';
export const USER_QR_SCANNED_EVENT = 'denapawna:user-qr-scanned';

/** Full link encoded in a user's profile QR code. */
export function getUserQrUrl(email: string, origin?: string): string {
  const local = normalizeGmailLocal(email);
  if (!local) return '';
  const base = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '');
  return `${base}/dashboard?user=${encodeURIComponent(`${local}${GMAIL_DOMAIN}`)}`;
}

function normalizeGmailLocal(raw: string): string {
  let v = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!v) return '';
  if (v.includes('@')) {
    if (!v.endsWith(GMAIL_DOMAIN)) return '';
    v = v.slice(0, -GMAIL_DOMAIN.length);
  }
  if (!v || v.includes('@') || v.includes('..') || v.startsWith('.') || v.endsWith('.') || !LOCAL_PART_RE.test(v)) {
    return '';
  }
  return v;
}

/**
 * Extracts a Denapawna user's Gmail address from a scanned QR value.
 * Supports profile QR links (`/dashboard?user=...`, `/u/...`),
 * `denapawna:user?email=...`, `DP-USER:<email>`, or a plain Gmail address.
 * Returns null for unrelated QR codes (including bill URLs).
 */
export function parseUserQrValue(raw: string): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;

  // Never mistake a bill verification QR for a user QR.
  if (/(^|\/)bill(\/|\?|$)/i.test(value)) return null;

  const prefixMatch = value.match(/^DP-USER:(.+)$/i);
  if (prefixMatch) {
    const local = normalizeGmailLocal(prefixMatch[1]);
    return local ? `${local}${GMAIL_DOMAIN}` : null;
  }

  try {
    let url: URL | null = null;
    if (/^denapawna:user/i.test(value)) {
      url = new URL(value.replace(/^denapawna:user/i, 'https://denapawna.user'));
    } else if (/^https?:\/\//i.test(value)) {
      url = new URL(value);
    }

    if (url) {
      const candidate = url.searchParams.get('user')
        || url.searchParams.get('email')
        || url.searchParams.get('u')
        || decodeURIComponent(url.pathname.match(/^\/u\/([^/]+)\/?$/i)?.[1] || '');
      const local = normalizeGmailLocal(candidate || '');
      return local ? `${local}${GMAIL_DOMAIN}` : null;
    }
  } catch {
    return null;
  }

  // Plain Gmail address pasted/scanned directly (ignore arbitrary text).
  if (!value.includes('@')) return null;
  const local = normalizeGmailLocal(value);
  return local ? `${local}${GMAIL_DOMAIN}` : null;
}

/** Renders a user's profile QR code into `container`. */
export function mountUserQr(container: HTMLElement | null, data: string, size = 132): (() => void) | undefined {
  return mountQrCode(container, data, size);
}
