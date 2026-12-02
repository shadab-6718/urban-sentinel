import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  badgeNumber?: string | null;
  phone?: string | null;
  role: string;
  assignedDistrictId?: string | null;
  isActive: boolean;
  themePreference: string;
}

interface AuthContextValue {
  user: AuthUser;
  permissions: string[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
}

const DEFAULT_OPERATOR: AuthUser = {
  id: 'usr-super',
  email: 'admin@urbansentinel.ts.demo',
  fullName: 'Telangana Command Desk',
  badgeNumber: 'TS-CMD-001',
  phone: '+91-9848011001',
  role: 'SUPER_ADMIN',
  assignedDistrictId: null,
  isActive: true,
  themePreference: 'dark',
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser>(DEFAULT_OPERATOR);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => {
        if (res.data?.data?.user) setUser(res.data.data.user);
        if (res.data?.data?.permissions) setPermissions(res.data.data.permissions);
      })
      .catch(() => {
        // Keep default operator if backend is still starting
      });

    connectSocket(localStorage.getItem('urban_sentinel_token') || 'open-access');
    return () => disconnectSocket();
  }, []);

  const login = async (_email: string, _password: string) => {};
  const logout = async () => {};
  const hasPerm = (_perm: string) => true;

  return (
    <AuthContext.Provider value={{ user, permissions, loading, login, logout, hasPerm }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
