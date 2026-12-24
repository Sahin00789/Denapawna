import { Suspense, lazy, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AuthProvider, clearOAuthParamsInUrl, hasOAuthCallbackParams, useAuth } from './context/AuthContext';
import { fetchKhataStateFromCloud, isSupabaseConfigured } from './lib/supabase';
import { useKhataStore } from './store/useKhataStore';
import PwaManager from './components/PwaManager';

const PublicWorkspace = lazy(() => import('./workspaces/public/PublicWorkspace'));
const BillWorkspace = lazy(() => import('./workspaces/public/BillWorkspace'));
const AuthWorkspace = lazy(() => import('./workspaces/auth/AuthWorkspace'));
const DashboardWorkspace = lazy(() => import('./workspaces/dashboard/DashboardWorkspace'));

function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as any).standalone === true
  );
}

function resolveWorkspace(pathname: string) {
  if (pathname === '/bill' || pathname.startsWith('/bill/')) return 'bill';
  if (pathname.startsWith('/auth')) return 'auth';
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/app')) return 'dashboard';
  if (
    pathname === '/' ||
    pathname.startsWith('/products') ||
    pathname.startsWith('/stores') ||
    pathname.startsWith('/about') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/marketing')
  ) {
    return 'public';
  }
  return 'public';
}

function AppLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-500">
      <div className="relative w-12 h-12 flex items-center justify-center">
        <div className="absolute inset-0 rounded-2xl border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
        <img src="/icons/icon-192.png" alt="" className="w-8 h-8 rounded-xl object-contain shadow-sm" />
      </div>
      <p className="text-xs font-semibold">{label}</p>
    </div>
  );
}

function AppRoutes() {
  const { user, loading, isConfigured } = useAuth();
  const setSyncStatus = useKhataStore((s) => s.setSyncStatus);
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (to: string, replace = true) => {
    if (replace) window.history.replaceState({}, document.title, to);
    else window.history.pushState({}, document.title, to);
    setPathname(to);
  };

  const oauthCallback = hasOAuthCallbackParams();
  const workspace = resolveWorkspace(pathname);

  useEffect(() => {
    if (loading) return;

    // Returned from Google OAuth (whether Supabase redirected to / or /dashboard)
    if (oauthCallback) {
      if (user) {
        clearOAuthParamsInUrl('/dashboard');
        setPathname('/dashboard');
      } else if (window.location.search.includes('error_description=')) {
        clearOAuthParamsInUrl('/auth');
        setPathname('/auth');
      }
      return;
    }

    // Installed PWA always opens on auth/dashboard, never the public home page
    if (isPwaStandalone() && workspace === 'public') {
      navigate(user ? '/dashboard' : '/auth', true);
      return;
    }

    // Authenticated user on /auth -> go straight to /dashboard
    if (workspace === 'auth' && user) {
      navigate('/dashboard', true);
      return;
    }

    // Unauthenticated user on /dashboard -> redirect to /auth
    if (workspace === 'dashboard' && isConfigured && !user) {
      navigate('/auth', true);
    }
  }, [loading, user, workspace, isConfigured, oauthCallback]);

  useQuery({
    queryKey: ['khata-cloud-state'],
    queryFn: async () => {
      setSyncStatus('syncing');
      const data = await fetchKhataStateFromCloud();
      setSyncStatus('synced');
      return data;
    },
    enabled: isSupabaseConfigured() && workspace === 'dashboard' && Boolean(user),
    staleTime: 30_000,
    retry: false,
  });

  // Avoid flashing login or home page while resolving session or OAuth redirect
  if (isPwaStandalone() && workspace === 'public' && !oauthCallback) {
    return <AppLoader label="Opening Denapawna..." />;
  }
  if (loading && (workspace === 'dashboard' || workspace === 'auth' || oauthCallback)) {
    return <AppLoader label={oauthCallback ? 'Signing you in...' : 'Checking session...'} />;
  }
  if (oauthCallback && user) {
    return <AppLoader label="Redirecting to dashboard..." />;
  }
  if (workspace === 'auth' && user) {
    return <AppLoader label="Opening dashboard..." />;
  }
  if (workspace === 'dashboard' && isConfigured && !user) {
    return <AppLoader label="Redirecting to sign in..." />;
  }

  return (
    <Suspense fallback={<AppLoader />}>
      {workspace === 'public' && <PublicWorkspace />}
      {workspace === 'bill' && <BillWorkspace />}
      {workspace === 'auth' && <AuthWorkspace />}
      {workspace === 'dashboard' && <DashboardWorkspace />}
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
      <PwaManager />
    </AuthProvider>
  );
}
