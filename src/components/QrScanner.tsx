import { useCallback, useEffect, useRef, useState } from 'react';

type JsQrFn = typeof import('jsqr').default;
let jsQrLoader: Promise<JsQrFn> | null = null;
function loadJsQr(): Promise<JsQrFn> {
  if (!jsQrLoader) {
    jsQrLoader = import('jsqr').then((m) => m.default);
  }
  return jsQrLoader;
}

interface QrScannerProps {
  onScan: (value: string) => void;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  mode?: 'qr' | 'barcode' | 'both';
}

const PRODUCT_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'itf',
  'codabar',
  'qr_code',
];

async function createBarcodeDetector(): Promise<any | null> {
  const Ctor = (window as any).BarcodeDetector;
  if (typeof Ctor !== 'function') return null;
  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported: string[] = await Ctor.getSupportedFormats();
      const formats = PRODUCT_BARCODE_FORMATS.filter((f) => supported.includes(f));
      if (formats.length > 0) return new Ctor({ formats });
    }
    return new Ctor();
  } catch {
    return null;
  }
}

/** Camera + image-upload QR / Barcode scanner. */
export default function QrScanner({
  onScan,
  onClose,
  title = 'Scan Bill QR',
  subtitle = 'Point at the QR code on your bill',
  ariaLabel = 'Scan bill QR code',
  mode = 'qr',
}: QrScannerProps) {
  const wantsBarcode = mode === 'barcode' || mode === 'both';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanningRef = useRef(false);
  const sessionIdRef = useRef(0);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onScanRef.current = onScan;
    onCloseRef.current = onClose;
  }, [onScan, onClose]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      const sessionId = ++sessionIdRef.current;
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera unavailable');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (sessionId !== sessionIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stopCamera();
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (sessionId !== sessionIdRef.current) {
          stopCamera();
          return;
        }
        setReady(true);
        setError('');
        scanningRef.current = true;

        const detector = wantsBarcode ? await createBarcodeDetector() : null;
        const jsQR = detector ? null : await loadJsQr();
        if (sessionId !== sessionIdRef.current || !scanningRef.current) {
          return;
        }
        let busyDetect = false;

        const finishScan = (rawValue: string) => {
          const trimmed = String(rawValue || '').trim();
          if (!trimmed) return;
          scanningRef.current = false;
          stopCamera();
          setReady(false);
          onScanRef.current(trimmed);
        };

        const tick = () => {
          if (!scanningRef.current || sessionId !== sessionIdRef.current) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (v && v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const vw = v.videoWidth;
            const vh = v.videoHeight;
            if (vw && vh) {
              if (detector) {
                if (!busyDetect) {
                  busyDetect = true;
                  detector.detect(v).then((codes: any[]) => {
                    const hit = Array.isArray(codes) ? codes.find((c) => c?.rawValue) : null;
                    if (hit?.rawValue && scanningRef.current && sessionId === sessionIdRef.current) {
                      finishScan(hit.rawValue);
                    }
                  }).catch(() => {}).finally(() => { busyDetect = false; });
                }
              } else if (canvas && jsQR) {
                const scale = Math.min(1, 640 / Math.max(vw, vh));
                canvas.width = Math.round(vw * scale);
                canvas.height = Math.round(vh * scale);
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                  try {
                    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const code = jsQR(image.data, image.width, image.height);
                    if (code?.data) {
                      finishScan(code.data);
                      return;
                    }
                  } catch {
                    // Ignore transient frame read errors.
                  }
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch (err: any) {
        stopCamera();
        setReady(false);
        const name = String(err?.name || '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError(`Camera permission denied. Allow camera access or upload a ${wantsBarcode ? 'barcode' : 'QR'} image below.`);
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError(`No camera found on this device. Upload a ${wantsBarcode ? 'barcode' : 'QR'} image below.`);
        } else {
          setError(`Camera is unavailable here. Use HTTPS or upload a ${wantsBarcode ? 'barcode' : 'QR'} image below.`);
        }
      }
    },
    [stopCamera, wantsBarcode]
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => stopCamera();
  }, [facingMode, startCamera, stopCamera]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const decodeImageFile = async (file?: File | null) => {
    if (!file) return;
    stopCamera();
    setReady(false);
    setError('');
    try {
      const bitmap = await createImageBitmap(file);
      if (wantsBarcode) {
        const detector = await createBarcodeDetector();
        if (detector) {
          try {
            const codes = await detector.detect(bitmap);
            const hit = Array.isArray(codes) ? codes.find((c: any) => c?.rawValue) : null;
            if (hit?.rawValue) {
              bitmap.close?.();
              onScanRef.current(String(hit.rawValue).trim());
              return;
            }
          } catch {
            // Fall through to jsQR fallback.
          }
        }
      }
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const jsQR = await loadJsQr();
      const code = jsQR(image.data, image.width, image.height);
      if (code?.data) {
        onScanRef.current(code.data.trim());
      } else {
        setError(`No ${wantsBarcode ? 'barcode or QR code' : 'QR code'} found in that image. Try a clearer photo or use the camera.`);
      }
    } catch {
      setError('Could not read that image. Try another QR image.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3 sm:p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden fade-in">
        <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => { stopCamera(); onClose(); }}
            aria-label="Close scanner"
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-lg leading-none text-slate-600 dark:text-slate-300 transition cursor-pointer"
          >
            &times;
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className={`relative ${mode === 'barcode' ? 'aspect-[4/3]' : 'aspect-square'} w-full rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center`}>
            <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${ready ? '' : 'opacity-0'}`} />
            {!ready && (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
                <span className="text-xs font-semibold text-slate-400">Starting camera...</span>
              </div>
            )}
            {ready && (
              <>
                <div className="pointer-events-none absolute inset-[16%] rounded-2xl border border-white/25" />
                <span className="pointer-events-none absolute top-[16%] left-[16%] w-7 h-7 border-t-4 border-l-4 border-emerald-400 rounded-tl-2xl" />
                <span className="pointer-events-none absolute top-[16%] right-[16%] w-7 h-7 border-t-4 border-r-4 border-emerald-400 rounded-tr-2xl" />
                <span className="pointer-events-none absolute bottom-[16%] left-[16%] w-7 h-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-2xl" />
                <span className="pointer-events-none absolute bottom-[16%] right-[16%] w-7 h-7 border-b-4 border-r-4 border-emerald-400 rounded-br-2xl" />
                <div className="qr-scan-line pointer-events-none absolute inset-x-[18%] h-0.5 bg-emerald-400 shadow-[0_0_12px_2px_rgba(52,211,153,0.8)]" />
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 leading-5">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setReady(false); setFacingMode((m) => (m === 'environment' ? 'user' : 'environment')); }}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
            >
              Flip Camera
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex-1 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition cursor-pointer"
            >
              {wantsBarcode ? 'Upload Image' : 'Upload QR Image'}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => { void decodeImageFile(e.target.files?.[0]); e.target.value = ''; }}
          />
          <canvas ref={canvasRef} className="hidden" />
        </div>
      </div>
    </div>
  );
}
