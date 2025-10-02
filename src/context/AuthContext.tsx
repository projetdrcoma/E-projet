import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import supabase from '@/lib/supabase';
import useLocalStorage from '@/hooks/useLocalStorage';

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
  const [stored, setStored] = useLocalStorage<AppUser | null>('pg:auth:user', null);
  const [user, setUser] = useState<AppUser | null>(stored);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setStored(user); }, [user, setStored]);

  const login = async (username: string, password: string) => {
    setLoading(true);
    try {
      // Very basic dev auth: match username/password in app_users
      const { data, error } = await supabase
        .from('app_users')
        .select('id,username,role')
        .eq('username', username)
        .eq('password', password)
        .maybeSingle();
      if (error || !data) return false;
      const u: AppUser = { id: data.id, username: data.username, role: (data.role === 'admin' ? 'admin' : 'user') };
      setUser(u);
      return true;
    } catch {
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => setUser(null);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
