import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import supabase from '@/lib/supabase';

export type SessionUser = {
  id: string;
  email: string | null;
  role?: 'admin' | 'user';
};

type SupabaseAuthContextType = {
  user: SessionUser | null;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
};

const SupabaseAuthContext = createContext<SupabaseAuthContextType | undefined>(undefined);

export function SupabaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const u = session.user;
          // Optionnel: récupérer un profil avec un rôle (table public.profiles)
          try {
            const { data: profile } = await supabase
              .from('profiles')
              .select('role')
              .eq('id', u.id)
              .maybeSingle();
            setUser({ id: u.id, email: u.email, role: (profile?.role as any) ?? undefined });
          } catch {
            setUser({ id: u.id, email: u.email });
          }
        } else {
          setUser(null);
        }
      } finally {
        setLoading(false);
      }
    };
    init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email });
      } else {
        setUser(null);
      }
    });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: error.message };
      if (!data?.user) return { ok: false, error: 'Aucun utilisateur retourné' };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) };
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  const value = useMemo(() => ({ user, loading, loginWithEmail, logout }), [user, loading]);
  return <SupabaseAuthContext.Provider value={value}>{children}</SupabaseAuthContext.Provider>;
}

export function useSupabaseAuth() {
  const ctx = useContext(SupabaseAuthContext);
  if (!ctx) throw new Error('useSupabaseAuth must be used within SupabaseAuthProvider');
  return ctx;
}
