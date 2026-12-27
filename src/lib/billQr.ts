/** Renders `data` (typically a full URL) as a styled QR code into `container`. */
export function mountQrCode(container: HTMLElement | null, data: string, size = 132): (() => void) | undefined {
  if (!container || !data) return undefined;
  let cancelled = false;
  container.innerHTML = '';
  void import('qr-code-styling').then(({ default: QRCodeStyling }) => {
    if (cancelled) return;
    container.innerHTML = '';
    const qr = new QRCodeStyling({
      width: size,
      height: size,
      type: 'svg',
      data,
      margin: size <= 80 ? 2 : 6,
      qrOptions: { errorCorrectionLevel: 'M' },
      dotsOptions: { type: 'rounded', color: '#065f46' },
      cornersSquareOptions: { type: 'extra-rounded', color: '#047857' },
      cornersDotOptions: { type: 'dot', color: '#10b981' },
      backgroundOptions: { color: '#ffffff' },
    });
    qr.append(container);
    const svg = container.querySelector('svg');
    if (svg) {
      if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
      svg.style.width = '100%';
      svg.style.height = '100%';
      svg.style.display = 'block';
    }
  });
  return () => {
    cancelled = true;
    container.innerHTML = '';
  };
}

/** Renders the full public verification URL as a styled QR code into `container`. */
export function mountBillQr(container: HTMLElement | null, url: string, size = 132): (() => void) | undefined {
  return mountQrCode(container, url, size);
}
