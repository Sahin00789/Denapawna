import QRCodeStyling from 'qr-code-styling';

/** Renders the full public verification URL as a styled QR code into `container`. */
export function mountBillQr(container: HTMLElement | null, url: string, size = 132): (() => void) | undefined {
  if (!container || !url) return undefined;
  container.innerHTML = '';
  const qr = new QRCodeStyling({
    width: size,
    height: size,
    type: 'svg',
    data: url,
    margin: 6,
    qrOptions: { errorCorrectionLevel: 'M' },
    dotsOptions: { type: 'rounded', color: '#065f46' },
    cornersSquareOptions: { type: 'extra-rounded', color: '#047857' },
    cornersDotOptions: { type: 'dot', color: '#10b981' },
    backgroundOptions: { color: '#ffffff' },
  });
  qr.append(container);
  return () => {
    container.innerHTML = '';
  };
}
