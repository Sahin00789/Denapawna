import { useEffect } from 'react';
import DashboardMarkup from './DashboardMarkup';

export default function DashboardWorkspace() {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const mod = await import('./controller/initDashboard');
      if (cancelled) return;
      const app = mod.initDashboard();
      cleanup = app?.cleanup;
    })();
    return () => {
      cancelled = true;
      try { cleanup?.(); } catch {}
    };
  }, []);

  return <DashboardMarkup />;
}
