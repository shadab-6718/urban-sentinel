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
  user: AuthUser | null;
  permissions: string[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('urban_sentinel_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.data.user);
        setPermissions(res.data.data.permissions || []);
        connectSocket(token);
      })
      .catch(() => {
        localStorage.removeItem('urban_sentinel_token');
        setUser(null);
      })
      .finally(() => setLoading(false));

    const onUnauthorized = () => {
      setUser(null);
      setPermissions([]);
      disconnectSocket();
    };
    window.addEventListener('urban-sentinel:unauthorized', onUnauthorized);
    return () => window.removeEventListener('urban-sentinel:unauthorized', onUnauthorized);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser, permissions: perms } = res.data.data;
    localStorage.setItem('urban_sentinel_token', token);
    setUser(loggedUser);
    setPermissions(perms || []);
    connectSocket(token);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('urban_sentinel_token');
    setUser(null);
    setPermissions([]);
    disconnectSocket();
  };

  const hasPerm = (perm: string) => permissions.includes(perm);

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
