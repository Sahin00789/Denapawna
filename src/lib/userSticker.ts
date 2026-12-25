import QRCodeStyling from 'qr-code-styling';

/** Physical sticker size in inches and print resolution. */
export const USER_STICKER_WIDTH_IN = 4;
export const USER_STICKER_HEIGHT_IN = 6;
export const USER_STICKER_DPI = 300;

const W = USER_STICKER_WIDTH_IN * USER_STICKER_DPI; // 1200 px
const H = USER_STICKER_HEIGHT_IN * USER_STICKER_DPI; // 1800 px

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function shortenText(value: string, max: number): string {
  const s = String(value ?? '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

async function getQrSvgInner(data: string, size: number): Promise<string> {
  const qr = new QRCodeStyling({
    width: size,
    height: size,
    type: 'svg',
    data,
    margin: 2,
    qrOptions: { errorCorrectionLevel: 'M' },
    dotsOptions: { type: 'rounded', color: '#065f46' },
    cornersSquareOptions: { type: 'extra-rounded', color: '#047857' },
    cornersDotOptions: { type: 'dot', color: '#10b981' },
    backgroundOptions: { color: '#ffffff' },
  });
  const raw = await qr.getRawData('svg');
  const svg = raw instanceof Blob ? await raw.text() : String(raw || '');
  const match = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
  if (!match) throw new Error('Could not render QR code');
  return match[1];
}

/** Builds a 4×6 inch (1200×1800 px @ 300 DPI) printable user QR sticker as SVG. */
export async function buildUserStickerSvg(opts: { name: string; email: string; url: string }): Promise<string> {
  const name = shortenText(opts.name || 'User', 26);
  const email = shortenText(opts.email || '', 38);
  const qrInner = await getQrSvgInner(opts.url, 760);
  const qrSize = 760;
  const qrX = Math.round((W - qrSize) / 2);
  const qrY = 420;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${USER_STICKER_WIDTH_IN}in" height="${USER_STICKER_HEIGHT_IN}in" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#ffffff" />
  <rect x="34" y="34" width="${W - 68}" height="${H - 68}" rx="54" fill="#ffffff" stroke="#d1fae5" stroke-width="6" />
  <path d="M88 34 H${W - 88} Q${W - 34} 34 ${W - 34} 88 V330 H34 V88 Q34 34 88 34 Z" fill="#047857" />
  <text x="${W / 2}" y="150" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="62" font-weight="bold" fill="#ffffff">DENAPAWNA</text>
  <text x="${W / 2}" y="248" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="bold" fill="#d1fae5">USER QR STICKER</text>

  <rect x="${qrX - 32}" y="${qrY - 32}" width="${qrSize + 64}" height="${qrSize + 64}" rx="42" fill="#f0fdf4" stroke="#a7f3d0" stroke-width="4" />
  <svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${qrInner}</svg>

  <text x="${W / 2}" y="1320" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="60" font-weight="bold" fill="#0f172a">${escapeXml(name)}</text>
  <text x="${W / 2}" y="1392" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="34" fill="#047857">${escapeXml(email)}</text>
  <line x1="220" y1="1460" x2="${W - 220}" y2="1460" stroke="#d1fae5" stroke-width="3" />
  <text x="${W / 2}" y="1540" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="32" font-weight="bold" fill="#334155">SCAN TO ADD ME INSTANTLY</text>
  <text x="${W / 2}" y="1610" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#64748b">4 × 6 in sticker • 300 DPI</text>
</svg>`;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Injects a pHYs chunk so printers treat the PNG as an exact 4×6 inch image at 300 DPI. */
export async function withPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const ppm = Math.round(dpi / 0.0254); // pixels per metre
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9, false); // data length
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)), false);

  // Insert right after IHDR (PNG signature = 8 bytes; IHDR = 4 + 4 + length + 4).
  const ihdrLength = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(8, false);
  const insertAt = 8 + 12 + ihdrLength;
  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(buf.subarray(insertAt), insertAt + chunk.length);
  return new Blob([out], { type: 'image/png' });
}

export function getUserStickerFilename(email: string, extension: 'png' | 'jpg'): string {
  const slug = String(email || 'user').split('@')[0].replace(/[^a-z0-9._-]+/gi, '-') || 'user';
  return `denapawna-user-qr-${slug}-4x6.${extension}`;
}

async function renderStickerCanvas(opts: { name: string; email: string; url: string }): Promise<HTMLCanvasElement> {
  const svg = await buildUserStickerSvg(opts);
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render sticker image'));
      img.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    return canvas;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** Creates the 4×6 inch sticker as a JPG blob for sharing. */
export async function createUserStickerJpgBlob(opts: { name: string; email: string; url: string }): Promise<Blob> {
  const canvas = await renderStickerCanvas(opts);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!blob) throw new Error('Could not export sticker JPG');
  return blob;
}

/** Downloads the user QR as a print-ready 4×6 inch PNG sticker (1200×1800 px @ 300 DPI). */
export async function downloadUserStickerPng(opts: { name: string; email: string; url: string }): Promise<void> {
  const canvas = await renderStickerCanvas(opts);
  const raw = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!raw) throw new Error('Could not export sticker PNG');
  const pngBlob = await withPngDpi(raw, USER_STICKER_DPI);
  const pngUrl = URL.createObjectURL(pngBlob);
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = getUserStickerFilename(opts.email, 'png');
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
}
