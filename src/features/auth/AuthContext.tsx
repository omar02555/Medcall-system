import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { AdminProfile } from '@/types/domain';

interface AuthContextValue {
  session: Session | null;
  adminProfile: AdminProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { lang, t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const i18nRef = useRef({ lang, t });
  i18nRef.current = { lang, t };

  const verifyAdminAccess = useCallback(async (nextSession: Session | null) => {
    const { lang: currentLang, t: currentT } = i18nRef.current;

    if (!nextSession?.user) {
      setSession(null);
      setAdminProfile(null);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('admin_profiles')
      .select('*')
      .eq('id', nextSession.user.id)
      .maybeSingle();

    if (error) {
      setAuthError(mapSupabaseError(error, currentLang));
      await supabase.auth.signOut();
      setSession(null);
      setAdminProfile(null);
      setLoading(false);
      return;
    }

    if (!data || data.role !== 'ADMIN') {
      setAuthError(currentT.auth.unauthorizedAdmin);
      await supabase.auth.signOut();
      setSession(null);
      setAdminProfile(null);
      setLoading(false);
      return;
    }

    if (!data.is_active) {
      setAuthError(currentT.auth.inactiveAdmin);
      await supabase.auth.signOut();
      setSession(null);
      setAdminProfile(null);
      setLoading(false);
      return;
    }

    setAuthError(null);
    setSession(nextSession);
    setAdminProfile(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthError(mapSupabaseError(error, i18nRef.current.lang));
        setLoading(false);
        return;
      }
      void verifyAdminAccess(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      void verifyAdminAccess(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [verifyAdminAccess]);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      const msg = mapSupabaseError(error, lang);
      setAuthError(msg);
      return { error: msg };
    }

    if (!data.session?.user) {
      const msg = t.auth.unauthorizedAdmin;
      setAuthError(msg);
      return { error: msg };
    }

    const { data: profile, error: profileError } = await supabase
      .from('admin_profiles')
      .select('*')
      .eq('id', data.session.user.id)
      .maybeSingle();

    if (profileError) {
      const msg = mapSupabaseError(profileError, lang);
      await supabase.auth.signOut();
      setAuthError(msg);
      return { error: msg };
    }

    if (!profile || profile.role !== 'ADMIN') {
      await supabase.auth.signOut();
      setAuthError(t.auth.unauthorizedAdmin);
      return { error: t.auth.unauthorizedAdmin };
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      setAuthError(t.auth.inactiveAdmin);
      return { error: t.auth.inactiveAdmin };
    }

    setSession(data.session);
    setAdminProfile(profile);
    return { error: null };
  };

  const signOut = async () => {
    setAuthError(null);
    await supabase.auth.signOut();
    setSession(null);
    setAdminProfile(null);
  };

  const refreshProfile = async () => {
    if (!session?.user) return;
    await verifyAdminAccess(session);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        adminProfile,
        loading,
        authError,
        signIn,
        signOut,
        refreshProfile,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
