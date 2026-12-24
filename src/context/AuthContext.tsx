import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import toast from 'react-hot-toast';
import { isSupabaseConfigured, supabase, upsertUserProfile } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const getUserDisplayName = (user: User): string => {
  const metaName = user.user_metadata?.full_name || user.user_metadata?.name;
  if (typeof metaName === 'string' && metaName.trim()) return metaName.trim();
  const local = String(user.email || 'user').split('@')[0].split(/[._\-\d+]/)[0] || 'User';
  return local.charAt(0).toUpperCase() + local.slice(1);
};

export function hasOAuthCallbackParams(): boolean {
  if (typeof window === 'undefined') return false;
  const search = window.location.search || '';
  const hash = window.location.hash || '';
  return (
    search.includes('code=') ||
    search.includes('error_description=') ||
    hash.includes('access_token=') ||
    hash.includes('refresh_token=')
  );
}

export function clearOAuthParamsInUrl(targetPath?: string) {
  if (typeof window === 'undefined') return;
  const nextPath = targetPath || window.location.pathname;
  window.history.replaceState({}, document.title, nextPath);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isConfigured = isSupabaseConfigured() && Boolean(supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(isConfigured);

  useEffect(() => {
    if (!isConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    const syncProfile = (nextSession: Session | null) => {
      const u = nextSession?.user;
      if (!u?.id || !u.email) return;
      upsertUserProfile({
        id: u.id,
        email: u.email,
        name: getUserDisplayName(u),
      }).catch(() => {});
    };

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.warn('Auth getSession error:', error.message);
        const current = data?.session ?? null;
        setSession(current);
        syncProfile(current);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        console.warn('Auth init failed:', err);
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      syncProfile(nextSession);
      setLoading(false);
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [isConfigured]);

  const signInWithGoogle = useCallback(async () => {
    if (!isConfigured || !supabase) {
      toast.error('Google sign-in unavailable. Check Supabase configuration.');
      return;
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      if (error) throw error;
    } catch (err: any) {
      console.warn('Supabase Google auth failed:', err?.message || err);
      toast.error('Google sign-in failed. Check OAuth configuration.');
    }
  }, [isConfigured]);

  const signOut = useCallback(async () => {
    if (isConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.warn('Supabase signOut failed:', err);
      }
    }
    setSession(null);
    window.history.replaceState({}, document.title, '/auth');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [isConfigured]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isConfigured,
      signInWithGoogle,
      signOut,
    }),
    [session, loading, isConfigured, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
