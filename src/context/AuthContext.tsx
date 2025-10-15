import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import supabase from '@/lib/supabase';

export type AppUser = {
  id: string | number;
  username: string;
  role: 'admin' | 'user';
};

type AuthContextType = {
  user: AppUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Initialize from localStorage (frontend-only auth)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('pg:user');
      if (raw) {
        const parsed = JSON.parse(raw) as AppUser;
        setUser(parsed);
      }
    } catch {
      // ignore parse errors
    } finally {
      setLoading(false);
    }
  }, []);

  const login = async (username: string, password: string) => {
    setLoading(true);
    try {
      // 1) Backdoor admin (local) as requested
      if (username === 'admin' && password === 'admin') {
        const u: AppUser = { id: 'local-admin', username: 'admin', role: 'admin' };
        setUser(u);
        localStorage.setItem('pg:user', JSON.stringify(u));
        return true;
      }
      // 2) Otherwise, check in public.app_users table (no-RLS mode)
      const { data, error } = await supabase
        .from('app_users')
        .select('id, username, password, role')
        .eq('username', username)
        .maybeSingle();
      if (error) {
        console.error('Erreur lecture app_users:', error);
        return false;
      }
      if (!data) return false;
      if (String(data.password) !== String(password)) return false;
      const u: AppUser = { id: data.id, username: data.username, role: (data.role === 'admin' ? 'admin' : 'user') };
      setUser(u);
      localStorage.setItem('pg:user', JSON.stringify(u));
      return true;
    } catch (e) {
      console.error('Erreur connexion locale:', e);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => { localStorage.removeItem('pg:user'); setUser(null); };

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
