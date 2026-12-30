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
      if (fetched?.role !== 'Administrator') {
        clearSessionState();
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
      try {
        const devRes = await api.post('/auth/dev-login');
        const { user: devUser, csrfToken } = devRes.data.data;
        if (devUser?.role === 'Administrator') {
          setCsrfToken(csrfToken);
          setUser(devUser);
          return;
        }
      } catch {
        // Dev auto-login disabled or unavailable; require manual login
      }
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
      const res = await api.post('/auth/login', { email, password });
      const { user: loggedInUser, csrfToken } = res.data.data;

      setCsrfToken(csrfToken);

      if (loggedInUser?.role !== 'Administrator') {
        try {
          await api.post('/auth/logout');
        } catch {
          // Ignore logout cleanup failure
        }
        clearSessionState();
        throw new Error('Access denied. Only Administrator accounts can access the Admin CRM.');
      }

      setUser(loggedInUser);
      return loggedInUser;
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

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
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
