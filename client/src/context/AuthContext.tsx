import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { readBrowserStorage, removeBrowserStorage, writeBrowserStorage } from '../lib/browserStorage';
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

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  assignedDistrictId?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  permissions: string[];
  loading: boolean;
  isCitizen: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function isCitizenRole(role: string | undefined | null): boolean {
  return role === 'CITIZEN';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const res = await api.get('/auth/me');
    setUser(res.data?.data?.user ?? null);
    setPermissions(Array.isArray(res.data?.data?.permissions) ? res.data.data.permissions : []);
  };

  useEffect(() => {
    const token = readBrowserStorage('urban_sentinel_token');
    if (!token) {
      setLoading(false);
      return;
    }

    connectSocket(token);
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data?.data?.user ?? null);
        setPermissions(Array.isArray(res.data?.data?.permissions) ? res.data.data.permissions : []);
      })
      .catch(() => {
        setUser(null);
        setPermissions([]);
        disconnectSocket();
      })
      .finally(() => setLoading(false));

    return () => disconnectSocket();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser, permissions: perms } = res.data.data as {
      token: string;
      user: AuthUser;
      permissions: string[];
    };
    writeBrowserStorage('urban_sentinel_token', token);
    setUser(loggedUser);
    setPermissions(perms || []);
    connectSocket(token);
    return loggedUser;
  };

  const register = async (payload: RegisterPayload) => {
    const res = await api.post('/auth/register', payload);
    const { token, user: registeredUser, permissions: perms } = res.data.data as {
      token: string;
      user: AuthUser;
      permissions: string[];
    };
    writeBrowserStorage('urban_sentinel_token', token);
    setUser(registeredUser);
    setPermissions(perms || []);
    connectSocket(token);
    return registeredUser;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    removeBrowserStorage('urban_sentinel_token');
    setUser(null);
    setPermissions([]);
    disconnectSocket();
  };

  const hasPerm = (perm: string) => permissions.includes(perm);
  const isCitizen = isCitizenRole(user?.role);

  return (
    <AuthContext.Provider value={{ user, permissions, loading, isCitizen, login, register, logout, refreshUser, hasPerm }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
