import { lazy, Suspense, useEffect, useState } from 'react';

const QrScanner = lazy(() => import('../../../components/QrScanner'));

export const BARCODE_OPEN_EVENT = 'denapawna:open-barcode-scanner';
export const BARCODE_CLOSE_EVENT = 'denapawna:close-barcode-scanner';
export const BARCODE_SCANNED_EVENT = 'denapawna:barcode-scanned';

/** Bridges the imperative dashboard controller to the React camera barcode scanner. */
export default function BarcodeScannerModal() {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string>('product');

  useEffect(() => {
    const onOpen = (e: Event) => {
      const nextTarget = String((e as CustomEvent)?.detail?.target || 'product');
      setTarget(nextTarget);
      setOpen(true);
    };
    const onClose = () => setOpen(false);
    window.addEventListener(BARCODE_OPEN_EVENT, onOpen);
    window.addEventListener(BARCODE_CLOSE_EVENT, onClose);
    return () => {
      window.removeEventListener(BARCODE_OPEN_EVENT, onOpen);
      window.removeEventListener(BARCODE_CLOSE_EVENT, onClose);
    };
  }, []);

  if (!open) return null;

  return (
    <Suspense fallback={null}>
      <QrScanner
        mode="barcode"
        title="Scan Product Barcode"
        subtitle="Point at barcode or QR"
        ariaLabel="Scan product barcode"
        onClose={() => setOpen(false)}
        onScan={(raw) => {
          setOpen(false);
          window.dispatchEvent(new CustomEvent(BARCODE_SCANNED_EVENT, {
            detail: { raw, target },
          }));
        }}
      />
    </Suspense>
  );
}
