

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  api,
  getApiErrorMessage,
  registerUnauthorizedHandler,
  setCsrfToken,
} from '../services/api';

const AuthContext = createContext(undefined);

const ALLOWED_ADMIN_ROLES = new Set([
  'Administrator',
  'Coordinator',
  'Trainer',
]);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSessionState = useCallback(() => {
    setCsrfToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(clearSessionState);

    return () => registerUnauthorizedHandler(null);
  }, [clearSessionState]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      const fetched = res.data.data.user;

      if (!ALLOWED_ADMIN_ROLES.has(fetched.role)) {
        setUser(null);
        return;
      }

      setUser(fetched);

      try {
        const csrfRes = await api.get('/auth/csrf');
        setCsrfToken(csrfRes.data.data.csrfToken);
      } catch {
        // Ignore if cookie already exists
      }
    } catch {
      clearSessionState();
    } finally {
      setLoading(false);
    }
  }, [clearSessionState]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post('/auth/login', {
        email,
        password,
      });

      const { user: loggedInUser, csrfToken } = res.data.data;

      setCsrfToken(csrfToken);

      if (!ALLOWED_ADMIN_ROLES.has(loggedInUser.role)) {
        try {
          await api.post('/auth/logout');
        } catch {
          // Ignore
        }

        clearSessionState();

        throw new Error(
          'Access denied. Only Administrator, Coordinator, or Trainer accounts can access the Admin CRM.'
        );
      }

      setUser(loggedInUser);
    },
    [clearSessionState]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.warn('Logout warning:', getApiErrorMessage(err));
    } finally {
      clearSessionState();
    }
  }, [clearSessionState]);

  const setUserProfile = useCallback((updated) => {
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        clearAuth: clearSessionState,
        refreshUser,
        setUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return ctx;
}

export default AuthContext;