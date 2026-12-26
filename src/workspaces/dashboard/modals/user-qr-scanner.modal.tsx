import { lazy, Suspense, useEffect, useState } from 'react';
import { parseUserQrValue, USER_QR_CLOSE_EVENT, USER_QR_OPEN_EVENT, USER_QR_SCANNED_EVENT } from '../../../lib/userQr';

const QrScanner = lazy(() => import('../../../components/QrScanner'));

/** Bridges the imperative dashboard controller to the React camera scanner. */
export default function UserQrScannerModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onClose = () => setOpen(false);
    window.addEventListener(USER_QR_OPEN_EVENT, onOpen);
    window.addEventListener(USER_QR_CLOSE_EVENT, onClose);
    return () => {
      window.removeEventListener(USER_QR_OPEN_EVENT, onOpen);
      window.removeEventListener(USER_QR_CLOSE_EVENT, onClose);
    };
  }, []);

  if (!open) return null;

  return (
    <Suspense fallback={null}>
      <QrScanner
        title="Scan User QR"
        subtitle="Point at user QR"
        ariaLabel="Scan user QR code"
        onClose={() => setOpen(false)}
        onScan={(raw) => {
          setOpen(false);
          window.dispatchEvent(new CustomEvent(USER_QR_SCANNED_EVENT, {
            detail: { raw, email: parseUserQrValue(raw) },
          }));
        }}
      />
    </Suspense>
  );
}
