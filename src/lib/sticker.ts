import QRCodeStyling from 'qr-code-styling';
import { code128Modules } from './barcode';
import { formatPackSummary, type ProductRecord } from './products';
import { formatINR } from './bills';
import { withPngDpi } from './userSticker';

/** Exact physical sticker size in inches and export resolution. */
export const STICKER_WIDTH_INCHES = 4;
export const STICKER_HEIGHT_INCHES = 6;
export const STICKER_DPI = 300;

export interface StickerBusiness {
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
}

const LOGICAL_W = 400;
const LOGICAL_H = 600;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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
  weight = 700
): number {
  for (let size = maxSize; size >= minSize; size -= 1) {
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
  align: CanvasTextAlign = 'left'
) {
  const size = fitFontSize(ctx, text, maxWidth, maxSize, minSize, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  return size;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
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
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not render QR code'));
    img.src = src;
  });
}

async function renderQrImage(data: string, pxSize: number): Promise<HTMLImageElement | null> {
  try {
    const qr = new QRCodeStyling({
      width: pxSize,
      height: pxSize,
      type: 'canvas',
      data,
      margin: 0,
      qrOptions: { errorCorrectionLevel: 'M' },
      dotsOptions: { type: 'square', color: '#064e3b' },
      backgroundOptions: { color: '#ffffff' },
    });
    const raw = await qr.getRawData('png');
    if (!(raw instanceof Blob)) return null;
    const url = URL.createObjectURL(raw);
    try {
      return await loadImage(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function drawBarcode(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  const modules = code128Modules(value);
  if (!modules) return false;
  const quiet = 10;
  const total = modules.length + quiet * 2;
  const moduleW = width / total;
  ctx.fillStyle = '#0f172a';
  let runStart = -1;
  for (let i = 0; i <= modules.length; i += 1) {
    const dark = i < modules.length && modules[i];
    if (dark && runStart < 0) runStart = i;
    if (!dark && runStart >= 0) {
      const rx = x + (quiet + runStart) * moduleW;
      const rw = (i - runStart) * moduleW;
      ctx.fillRect(rx, y, Math.max(0.6, rw), height);
      runStart = -1;
    }
  }
  return true;
}

/** Draws a print-ready 4×6 inch product price sticker onto a 300 DPI canvas. */
export async function createProductStickerCanvas(
  product: ProductRecord | any,
  business: StickerBusiness = {}
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = STICKER_WIDTH_INCHES * STICKER_DPI; // 1200 px
  canvas.height = STICKER_HEIGHT_INCHES * STICKER_DPI; // 1800 px
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser');
  ctx.scale(STICKER_DPI / 96, STICKER_DPI / 96); // work in 400×600 logical px

  const p = product || {};
  const name = String(p.name || 'Product');
  const sku = String(p.sku || '');
  const barcode = String(p.barcode || sku || '');
  const pack = formatPackSummary(p);
  const source = p.sourceType === 'company' ? String(p.manufacturer || 'Company') : 'Local';
  const sellingRate = Number(p.sellingRate ?? p.price ?? 0);
  const mrp = Number(p.mrp || 0);
  const savePct = mrp > sellingRate && mrp > 0 ? Math.round(((mrp - sellingRate) / mrp) * 100) : 0;
  const storeName = String(business.name || 'Denapawna Store').trim();
  const storeLine = [business.address, business.city, business.pincode].filter(Boolean).join(', ');

  // Base card
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  roundRectPath(ctx, 12, 12, LOGICAL_W - 24, LOGICAL_H - 24, 16);
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Header band
  const headerH = 82;
  ctx.save();
  roundRectPath(ctx, 12, 12, LOGICAL_W - 24, headerH, 16);
  ctx.clip();
  const grad = ctx.createLinearGradient(12, 12, LOGICAL_W - 12, 12 + headerH);
  grad.addColorStop(0, '#047857');
  grad.addColorStop(1, '#0f766e');
  ctx.fillStyle = grad;
  ctx.fillRect(12, 12, LOGICAL_W - 24, headerH);
  ctx.restore();

  drawFittedText(ctx, storeName, 28, 40, 250, 22, 12, '#ffffff', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRectPath(ctx, 286, 27, 86, 26, 13);
  ctx.fill();
  drawFittedText(ctx, 'PRICE TAG', 329, 40, 76, 11, 8, '#ecfdf5', 800, 'center');
  drawFittedText(ctx, (p.category || 'General').toUpperCase(), 28, 70, 344, 11, 8, '#d1fae5', 700);

  // Product name (wrapped)
  ctx.font = `800 28px ${FONT}`;
  const nameLines = wrapLines(ctx, name, 344, 3);
  const nameSize = nameLines.length >= 3 ? 24 : 28;
  ctx.font = `800 ${nameSize}px ${FONT}`;
  const wrappedName = wrapLines(ctx, name, 344, 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  wrappedName.forEach((line, idx) => ctx.fillText(line, 28, 126 + idx * (nameSize + 6)));

  const metaY = 126 + Math.max(1, wrappedName.length) * (nameSize + 6) + 10;
  drawFittedText(ctx, [pack, source].filter(Boolean).join('  •  '), 28, metaY, 344, 14, 10, '#475569', 600);
  if (sku) drawFittedText(ctx, `SKU: ${sku}`, 28, metaY + 20, 344, 12, 9, '#64748b', 600);

  // Price panel
  const priceTop = Math.max(232, metaY + 38);
  roundRectPath(ctx, 24, priceTop, 352, 102, 14);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#047857';
  ctx.font = `800 11px ${FONT}`;
  ctx.fillText('SELLING PRICE', 38, priceTop + 22);

  const priceText = formatINR(sellingRate);
  drawFittedText(ctx, priceText, 38, priceTop + 68, mrp > sellingRate ? 200 : 320, 52, 26, '#064e3b', 800);

  if (mrp > sellingRate) {
    ctx.textAlign = 'right';
    ctx.font = `600 13px ${FONT}`;
    const mrpLabel = `MRP ${formatINR(mrp)}`;
    const mrpW = ctx.measureText(mrpLabel).width;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(mrpLabel, 362, priceTop + 40);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(362 - mrpW, priceTop + 40);
    ctx.lineTo(362, priceTop + 40);
    ctx.stroke();
    if (savePct > 0) {
      ctx.fillStyle = '#059669';
      roundRectPath(ctx, 362 - 86, priceTop + 54, 86, 24, 12);
      ctx.fill();
      drawFittedText(ctx, `SAVE ${savePct}%`, 319, priceTop + 66, 78, 11, 8, '#ffffff', 800, 'center');
    }
  }

  // Barcode block
  const barcodeTop = priceTop + 122;
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 24, barcodeTop, 352, 104, 12);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();
  const codeToPrint = barcode || name;
  const drewBarcode = drawBarcode(ctx, codeToPrint, 40, barcodeTop + 14, 320, 60);
  if (drewBarcode) {
    drawFittedText(ctx, codeToPrint, 200, barcodeTop + 88, 320, 12, 8, '#334155', 700, 'center');
  } else {
    drawFittedText(ctx, codeToPrint, 200, barcodeTop + 52, 320, 16, 10, '#0f172a', 700, 'center');
  }

  // QR + store contact footer
  const qrTop = barcodeTop + 118;
  const qrSize = 76;
  const qrOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const qrTarget = `${qrOrigin}/products?q=${encodeURIComponent(barcode || sku || name)}`;
  const qrImg = await renderQrImage(qrTarget, Math.round(qrSize * STICKER_DPI / 96));
  roundRectPath(ctx, 28, qrTop, qrSize, qrSize, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#d1fae5';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (qrImg) {
    ctx.drawImage(qrImg, 30, qrTop + 2, qrSize - 4, qrSize - 4);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#047857';
  ctx.font = `700 8px ${FONT}`;
  ctx.fillText('SCAN FOR DETAILS', 28 + qrSize / 2, qrTop + qrSize + 11);

  const infoX = 122;
  const infoW = 248;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 14px ${FONT}`;
  const infoTitle = wrapLines(ctx, storeName, infoW, 1)[0] || 'Denapawna Store';
  ctx.fillText(infoTitle, infoX, qrTop + 14);
  ctx.fillStyle = '#475569';
  ctx.font = `600 11px ${FONT}`;
  let infoY = qrTop + 34;
  if (business.phone) {
    ctx.fillText(`Ph: ${business.phone}`, infoX, infoY);
    infoY += 18;
  }
  if (storeLine) {
    wrapLines(ctx, storeLine, infoW, 2).forEach((line) => {
      ctx.fillText(line, infoX, infoY);
      infoY += 16;
    });
  }

  // Footer strip
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, 560);
  ctx.lineTo(372, 560);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 9px ${FONT}`;
  ctx.fillText('DENAPAWNA  •  4 × 6 IN PRICE STICKER', 200, 576);

  return canvas;
}

function safeFilename(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'product';
}

/** Downloads the 4×6 inch sticker as a 300 DPI PNG. */
export async function downloadProductSticker(product: ProductRecord | any, business: StickerBusiness = {}) {
  const canvas = await createProductStickerCanvas(product, business);
  const raw = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!raw) throw new Error('Could not generate sticker PNG');
  const blob = await withPngDpi(raw, STICKER_DPI);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sticker-4x6-${safeFilename(product?.sku || product?.name || 'product')}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens a 4×6 inch print dialog sized for direct thermal/label printing. */
export async function printProductSticker(product: ProductRecord | any, business: StickerBusiness = {}) {
  const canvas = await createProductStickerCanvas(product, business);
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=520,height=760');
  if (!win) throw new Error('Allow pop-ups to print the sticker');
  const title = String(product?.name || 'Product').replace(/[<>&"]/g, '');
  win.document.write(
    `<!doctype html><html><head><title>4x6 Sticker - ${title}</title>` +
    `<style>@page{size:4in 6in;margin:0}html,body{margin:0;padding:0;background:#fff}` +
    `img{display:block;width:4in;height:6in}</style></head><body>` +
    `<img src="${dataUrl}" alt="4x6 price sticker" onload="setTimeout(function(){window.print();setTimeout(function(){window.close()},600)},100)" />` +
    `</body></html>`
  );
  win.document.close();
}
