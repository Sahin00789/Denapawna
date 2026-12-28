import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import toast from 'react-hot-toast';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'denapawna_pwa_install_dismissed_at';
const DISMISS_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const UPDATE_INTERVAL_MS = 1000 * 60 * 60; // 1 hour

const isStandaloneMode = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true);

const isIosSafari = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isWebkit = /webkit/i.test(ua);
  const isOtherBrowser = /crios|fxios|edgios|opios/i.test(ua);
  return isIos && isWebkit && !isOtherBrowser;
};

const wasRecentlyDismissed = (): boolean => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
};

export default function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [dismissed, setDismissed] = useState<boolean>(() => wasRecentlyDismissed());
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const wasOfflineRef = useRef(false);
  const swCleanupRef = useRef<(() => void) | null>(null);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      swCleanupRef.current?.();
      if (!registration) return;
      const checkUpdate = () => {
        if (navigator.onLine) registration.update().catch(() => {});
      };
      const interval = window.setInterval(checkUpdate, UPDATE_INTERVAL_MS);
      const onVisibility = () => {
        if (document.visibilityState === 'visible') checkUpdate();
      };
      document.addEventListener('visibilitychange', onVisibility);
      swCleanupRef.current = () => {
        window.clearInterval(interval);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    },
    onRegisterError(err) {
      console.warn('Service worker registration failed:', err);
    },
  });

  useEffect(() => () => {
    swCleanupRef.current?.();
    swCleanupRef.current = null;
  }, []);

  useEffect(() => {
    if (offlineReady) {
      toast.success('App is ready to work offline', { id: 'pwa-offline-ready' });
      setOfflineReady(false);
    }
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        toast.success('Back online — syncing ready', { id: 'pwa-online' });
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      wasOfflineRef.current = true;
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (installed) return;
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
      toast.success('Denapawna installed!');
    };
    const displayModeMq = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setInstalled(true);
        setDeferredPrompt(null);
      }
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    displayModeMq.addEventListener?.('change', onDisplayModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      displayModeMq.removeEventListener?.('change', onDisplayModeChange);
    };
  }, [installed]);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) {
      if (isIosSafari()) {
        setDismissed(false);
      }
      return;
    }
    const promptEvent = deferredPrompt;
    setDeferredPrompt(null); // BeforeInstallPromptEvent is single-use
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        setInstalled(true);
      } else {
        setDismissed(true);
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
      }
    } catch (err) {
      console.warn('Install prompt failed:', err);
    }
  }, [deferredPrompt]);

  // Expose install trigger & toggle drawer/sidenav buttons
  useEffect(() => {
    (window as any).installPwaApp = triggerInstall;
    const canInstallFromMenu = !installed && !isStandaloneMode() && (Boolean(deferredPrompt) || isIosSafari());
    const syncButtons = () => {
      document.querySelectorAll('[data-install-app-btn]').forEach((el) => {
        el.classList.toggle('hidden', !canInstallFromMenu);
      });
    };
    syncButtons();
    const root = document.getElementById('root') || document.body;
    const observer = new MutationObserver(syncButtons);
    observer.observe(root, { childList: true });
    return () => {
      observer.disconnect();
      delete (window as any).installPwaApp;
    };
  }, [deferredPrompt, installed, triggerInstall]);

  const dismissInstallBanner = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
  };

  const showIosHint = !installed && !dismissed && !deferredPrompt && isIosSafari();
  const showInstallBanner = !installed && !dismissed && (Boolean(deferredPrompt) || showIosHint);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100%-1.5rem)] rounded-full bg-slate-900/95 text-white border border-slate-700/80 shadow-xl backdrop-blur-sm px-3.5 py-1.5 flex items-center gap-2 text-[11px] font-semibold whitespace-nowrap"
        >
          <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
          <span className="truncate">Offline — changes save locally &amp; sync when online</span>
        </div>
      )}

      {needRefresh && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl p-3.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-extrabold leading-tight">Update available</p>
            <p className="text-[11px] text-slate-300 leading-tight mt-0.5">Reload to get the latest version.</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition cursor-pointer"
            >
              Update
            </button>
          </div>
        </div>
      )}

      {showInstallBanner && !needRefresh && isOnline && (
        <div
          role="region"
          aria-label="Install Denapawna app"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white border border-emerald-200 shadow-2xl p-3 flex items-center gap-3"
        >
          <img
            src="/icons/icon-192.png"
            alt="Denapawna"
            width={40}
            height={40}
            className="w-10 h-10 rounded-xl shrink-0 object-contain"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-slate-900 leading-tight break-words">Install Denapawna</p>
            {deferredPrompt ? (
              <p className="text-[11px] text-slate-500 leading-tight mt-0.5 break-words">Quick access &amp; offline support</p>
            ) : (
              <p className="text-[11px] text-slate-500 leading-tight mt-0.5">Tap Share, then &ldquo;Add to Home Screen&rdquo;</p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {deferredPrompt && (
              <button
                type="button"
                onClick={triggerInstall}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-sm transition cursor-pointer"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={dismissInstallBanner}
              aria-label="Dismiss install prompt"
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-base leading-none transition cursor-pointer"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </>
  );
}
