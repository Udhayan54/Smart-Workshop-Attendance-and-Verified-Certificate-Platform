import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getActiveCsrfToken,
  registerSessionExpiredHandler,
  setCsrfToken,
} from '@/services/apiClient';
import { authService, RegisterPayload } from '@/services/endpoints';
import { User } from '@/types/api';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isStudent: boolean;
  isLoading: boolean;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setCsrfToken(null);
    setSessionExpired(true);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(handleSessionExpired);
    return () => registerSessionExpiredHandler(null);
  }, [handleSessionExpired]);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const current = await authService.me();
      setUser(current);
      if (!getActiveCsrfToken()) {
        await authService.refreshCsrf();
      }
      return current;
    } catch {
      setUser(null);
      setCsrfToken(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const current = await authService.me();
        if (!active) return;
        setUser(current);
        if (!getActiveCsrfToken()) {
          await authService.refreshCsrf();
        }
      } catch {
        if (!active) return;
        setUser(null);
        setCsrfToken(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const data = await authService.login(email, password);
    setUser(data.user);
    setSessionExpired(false);
    return data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    return authService.register(payload);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setCsrfToken(null);
      setSessionExpired(false);
    }
  }, []);

  const clearSessionExpired = useCallback(() => setSessionExpired(false), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isStudent: user?.role === 'Student',
      isLoading,
      sessionExpired,
      clearSessionExpired,
      login,
      register,
      logout,
      refreshUser,
      setUser,
    }),
    [user, isLoading, sessionExpired, clearSessionExpired, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
