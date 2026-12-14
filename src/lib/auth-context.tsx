'use client';

import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import { getCurrentUser } from '@/lib/api';
import type { Role, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  role: Role | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  role: null,
  loading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children, initialUser }: { children: ReactNode; initialUser: User }) {
  const [user, setUser] = useState<User | null>(initialUser);

  const signOut = useCallback(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
    setUser(null);
    window.location.assign('/login');
  }, []);

  const refreshProfile = useCallback(async () => {
    const userData = await getCurrentUser();
    if (userData) setUser(userData);
  }, []);

  const value = useMemo(() => ({
    user,
    role: user?.role ?? null,
    loading: false,
    signOut,
    refreshProfile,
  }), [user, signOut, refreshProfile]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
