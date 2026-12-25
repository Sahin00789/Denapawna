import QRCodeStyling from 'qr-code-styling';

/** Physical sticker size in inches and print resolution. */
export const USER_STICKER_WIDTH_IN = 4;
export const USER_STICKER_HEIGHT_IN = 6;
export const USER_STICKER_DPI = 300;

const W = USER_STICKER_WIDTH_IN * USER_STICKER_DPI; // 1200 px
const H = USER_STICKER_HEIGHT_IN * USER_STICKER_DPI; // 1800 px
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export interface UserStickerBusinessInfo {
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
  taxLabel?: string;
  taxNumber?: string;
}

export interface UserStickerOptions {
  name: string;
  email: string;
  url: string;
  hasBusiness?: boolean;
  business?: UserStickerBusinessInfo | null;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight = 700,
): number {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  ctx.font = `${weight} ${minSize}px ${FONT}`;
  return minSize;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  color: string,
  weight = 700,
  align: CanvasTextAlign = 'center',
) {
  const size = fitFontSize(ctx, text, maxWidth, maxSize, minSize, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  return size;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    const used = lines.join(' ');
    if (used.length < text.trim().length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines.slice(0, maxLines);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

async function loadBrandBanner(): Promise<HTMLImageElement | null> {
  const candidates = ['/logo-banner.webp', '/logo.webp'];
  for (const path of candidates) {
    try {
      return await loadImage(path);
    } catch {
      // Try next branding asset
    }
  }
  return null;
}

async function renderQrCanvasImage(data: string, pxSize: number): Promise<HTMLImageElement> {
  const qr = new QRCodeStyling({
    width: pxSize,
    height: pxSize,
    type: 'canvas',
    data,
    margin: 8,
    qrOptions: { errorCorrectionLevel: 'M' },
    dotsOptions: { type: 'rounded', color: '#064e3b' },
    cornersSquareOptions: { type: 'extra-rounded', color: '#047857' },
    cornersDotOptions: { type: 'dot', color: '#10b981' },
    backgroundOptions: { color: '#ffffff' },
  });
  const raw = await qr.getRawData('png');
  if (!(raw instanceof Blob)) throw new Error('Could not render QR code');
  const url = URL.createObjectURL(raw);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawQrCard(
  ctx: CanvasRenderingContext2D,
  qrImg: HTMLImageElement,
  cx: number,
  topY: number,
  size: number,
) {
  const pad = 34;
  const cardW = size + pad * 2;
  const cardX = cx - cardW / 2;

  // Soft elevated card shadow
  ctx.save();
  ctx.shadowColor = 'rgba(6, 78, 59, 0.14)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  roundRectPath(ctx, cardX, topY, cardW, cardW, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, cardX, topY, cardW, cardW, 52);
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle corner frame brackets
  const bLen = 58;
  const bOff = 18;
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  const corners = [
    [cardX + bOff, topY + bOff + bLen, cardX + bOff, topY + bOff, cardX + bOff + bLen, topY + bOff],
    [cardX + cardW - bOff - bLen, topY + bOff, cardX + cardW - bOff, topY + bOff, cardX + cardW - bOff, topY + bOff + bLen],
    [cardX + bOff, topY + cardW - bOff - bLen, cardX + bOff, topY + cardW - bOff, cardX + bOff + bLen, topY + cardW - bOff],
    [cardX + cardW - bOff - bLen, topY + cardW - bOff, cardX + cardW - bOff, topY + cardW - bOff, cardX + cardW - bOff, topY + cardW - bOff - bLen],
  ];
  for (const [x1, y1, x2, y2, x3, y3] of corners) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.stroke();
  }

  ctx.drawImage(qrImg, cardX + pad, topY + pad, size, size);
  return topY + cardW;
}

function drawFooterBranding(
  ctx: CanvasRenderingContext2D,
  brandImg: HTMLImageElement | null,
  dividerY: number,
) {
  // Subtle hairline divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(110, dividerY);
  ctx.lineTo(W - 110, dividerY);
  ctx.stroke();

  const footerCenterY = dividerY + (H - 42 - dividerY) / 2;

  if (brandImg && brandImg.naturalWidth > 0 && brandImg.naturalHeight > 0) {
    const maxW = 540;
    const maxH = 124;
    const ratio = brandImg.naturalWidth / brandImg.naturalHeight;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const drawX = (W - drawW) / 2;
    const drawY = footerCenterY - drawH / 2 - 10;
    ctx.drawImage(brandImg, drawX, drawY, drawW, drawH);
    drawFittedText(
      ctx,
      'Simple Digital Khata  •  Scan with Camera or Denapawna',
      W / 2,
      drawY + drawH + 30,
      W - 180,
      24,
      18,
      '#64748b',
      600,
    );
  } else {
    drawFittedText(ctx, 'DENAPAWNA', W / 2, footerCenterY - 12, W - 200, 48, 30, '#047857', 800);
    drawFittedText(
      ctx,
      'Simple Digital Khata  •  Scan with Camera or Denapawna',
      W / 2,
      footerCenterY + 34,
      W - 180,
      24,
      18,
      '#64748b',
      600,
    );
  }
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bg: string,
  fg: string,
  border?: string,
  fontSize = 26,
) {
  ctx.font = `800 ${fontSize}px ${FONT}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 60;
  const ph = fontSize + 28;
  roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  return ph;
}

function drawBaseCard(ctx: CanvasRenderingContext2D, headerHeight: number) {
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, W, H);

  // Inner white sticker card
  ctx.save();
  roundRectPath(ctx, 28, 28, W - 56, H - 56, 60);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Clipped emerald-teal gradient header
  ctx.save();
  roundRectPath(ctx, 28, 28, W - 56, H - 56, 60);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 28, W, headerHeight);
  grad.addColorStop(0, '#065f46');
  grad.addColorStop(0.55, '#047857');
  grad.addColorStop(1, '#0f766e');
  ctx.fillStyle = grad;
  ctx.fillRect(28, 28, W - 56, headerHeight);

  // Subtle decorative translucent rings
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(W - 90, 90, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(110, headerHeight - 30, 150, 0, Math.PI * 2);
  ctx.fill();

  // Soft curved bottom edge of header
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, headerHeight + 28);
  ctx.quadraticCurveTo(W / 2, headerHeight - 46, W, headerHeight + 28);
  ctx.lineTo(W, headerHeight + 80);
  ctx.lineTo(0, headerHeight + 80);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Renders a modern 4×6 inch (1200×1800 px @ 300 DPI) Personal or Business+User QR sticker. */
async function renderStickerCanvas(opts: UserStickerOptions): Promise<HTMLCanvasElement> {
  const userName = String(opts.name || 'User').trim() || 'User';
  const email = String(opts.email || '').trim().toLowerCase();
  const biz = opts.hasBusiness && opts.business ? opts.business : null;
  const isBusiness = Boolean(biz && String(biz.name || '').trim());

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');

  const qrSize = isBusiness ? 640 : 700;
  const [qrImg, brandImg] = await Promise.all([
    renderQrCanvasImage(opts.url, qrSize),
    loadBrandBanner(),
  ]);

  if (isBusiness && biz) {
    // ================= BUSINESS + USER INFO STICKER =================
    const bizName = String(biz.name || '').trim();
    const bizPhone = String(biz.phone || '').trim();
    const locParts = [biz.address, biz.city, biz.pincode].map((v) => String(v || '').trim()).filter(Boolean);
    const bizAddress = locParts.join(', ');
    const taxText = biz.taxNumber ? `${biz.taxLabel || 'GST'}: ${biz.taxNumber}` : '';

    drawBaseCard(ctx, 355);

    drawPill(ctx, 'BUSINESS KHATA', W / 2, 108, 'rgba(255,255,255,0.18)', '#ecfdf5', 'rgba(255,255,255,0.28)', 24);
    drawFittedText(ctx, bizName, W / 2, 206, W - 160, 72, 36, '#ffffff', 800);
    if (biz.city || biz.pincode) {
      drawFittedText(
        ctx,
        [biz.city, biz.pincode].filter(Boolean).join(' • '),
        W / 2,
        272,
        W - 180,
        30,
        20,
        '#d1fae5',
        600,
      );
    }

    // QR Code Card
    const qrBottom = drawQrCard(ctx, qrImg, W / 2, 372, qrSize);

    // Call-to-action pill
    drawPill(ctx, 'SCAN TO CONNECT & TRANSACT', W / 2, qrBottom + 54, '#ecfdf5', '#065f46', '#a7f3d0', 25);

    // Owner + Business details box
    const boxTop = qrBottom + 106;
    const boxX = 88;
    const boxW = W - 176;
    const boxBottom = 1524;
    const boxH = Math.max(210, boxBottom - boxTop);

    roundRectPath(ctx, boxX, boxTop, boxW, boxH, 36);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Owner row with circular initial badge
    const initial = userName.charAt(0).toUpperCase() || 'U';
    const avX = boxX + 74;
    const avY = boxTop + 68;
    ctx.fillStyle = '#047857';
    ctx.beginPath();
    ctx.arc(avX, avY, 42, 0, Math.PI * 2);
    ctx.fill();
    drawFittedText(ctx, initial, avX, avY + 2, 60, 44, 28, '#ffffff', 800, 'center');

    const textX = boxX + 138;
    const textMaxW = boxW - 170;
    drawFittedText(ctx, userName, textX, boxTop + 50, textMaxW, 38, 22, '#0f172a', 800, 'left');
    drawFittedText(ctx, email || 'Verified User', textX, boxTop + 92, textMaxW, 25, 16, '#047857', 600, 'left');

    // Business info lines
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(boxX + 34, boxTop + 132);
    ctx.lineTo(boxX + boxW - 34, boxTop + 132);
    ctx.stroke();

    let infoY = boxTop + 168;
    const infoLines: Array<{ text: string; color: string; weight: number }> = [];
    if (bizPhone) infoLines.push({ text: `Phone: ${bizPhone}`, color: '#0f172a', weight: 700 });
    if (taxText) infoLines.push({ text: taxText, color: '#065f46', weight: 700 });
    if (bizAddress) {
      ctx.font = `600 24px ${FONT}`;
      const wrapped = wrapLines(ctx, bizAddress, boxW - 72, 2);
      wrapped.forEach((l) => infoLines.push({ text: l, color: '#475569', weight: 600 }));
    }
    if (infoLines.length === 0) {
      infoLines.push({ text: 'Business Profile Active on Denapawna', color: '#475569', weight: 600 });
    }
    for (const line of infoLines.slice(0, 3)) {
      drawFittedText(ctx, line.text, W / 2, infoY, boxW - 72, 26, 18, line.color, line.weight, 'center');
      infoY += 38;
    }

    drawFooterBranding(ctx, brandImg, 1554);
  } else {
    // ================= PERSONAL ACCOUNT STICKER =================
    drawBaseCard(ctx, 395);

    drawPill(ctx, 'PERSONAL KHATA', W / 2, 108, 'rgba(255,255,255,0.18)', '#ecfdf5', 'rgba(255,255,255,0.28)', 25);

    // Circular monogram avatar
    const initial = userName.charAt(0).toUpperCase() || 'U';
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(W / 2, 238, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 5;
    ctx.stroke();
    drawFittedText(ctx, initial, W / 2, 242, 120, 88, 52, '#ffffff', 800, 'center');

    // QR Code Card
    const qrBottom = drawQrCard(ctx, qrImg, W / 2, 412, qrSize);

    // User Name + Email pill
    drawFittedText(ctx, userName, W / 2, qrBottom + 86, W - 160, 68, 34, '#0f172a', 800);
    if (email) {
      drawPill(ctx, email, W / 2, qrBottom + 168, '#f0fdf4', '#047857', '#a7f3d0', 27);
    }

    // Call to action
    drawFittedText(
      ctx,
      'SCAN TO ADD ME INSTANTLY',
      W / 2,
      1438,
      W - 180,
      34,
      22,
      '#0f172a',
      800,
    );
    drawFittedText(
      ctx,
      'Fast party linking & shared khata access',
      W / 2,
      1490,
      W - 180,
      26,
      18,
      '#64748b',
      600,
    );

    drawFooterBranding(ctx, brandImg, 1554);
  }

  return canvas;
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
  view.setUint32(0, 9, false);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)), false);

  const ihdrLength = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(8, false);
  const insertAt = 8 + 12 + ihdrLength;
  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(buf.subarray(insertAt), insertAt + chunk.length);
  return new Blob([out], { type: 'image/png' });
}

export function getUserStickerFilename(
  email: string,
  extension: 'png' | 'jpg',
  hasBusiness = false,
): string {
  const slug = String(email || 'user').split('@')[0].replace(/[^a-z0-9._-]+/gi, '-') || 'user';
  const kind = hasBusiness ? 'business' : 'personal';
  return `denapawna-${kind}-qr-${slug}-4x6.${extension}`;
}

/** Creates the 4×6 inch sticker as a JPG blob for sharing. */
export async function createUserStickerJpgBlob(opts: UserStickerOptions): Promise<Blob> {
  const canvas = await renderStickerCanvas(opts);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!blob) throw new Error('Could not export sticker JPG');
  return blob;
}

/** Downloads the QR sticker as a print-ready 4×6 inch PNG (1200×1800 px @ 300 DPI). */
export async function downloadUserStickerPng(opts: UserStickerOptions): Promise<void> {
  const canvas = await renderStickerCanvas(opts);
  const raw = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!raw) throw new Error('Could not export sticker PNG');
  const pngBlob = await withPngDpi(raw, USER_STICKER_DPI);
  const pngUrl = URL.createObjectURL(pngBlob);
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = getUserStickerFilename(opts.email, 'png', Boolean(opts.hasBusiness && opts.business?.name));
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
}
