import { createContext, useContext, useEffect, useState } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('super_admin_token'));
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('super_admin_user');
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('super_admin_token')));

  useEffect(() => {
    async function verifySession() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await apiClient.get('/auth/me');
        const verifiedUser = res.data?.data?.user;
        if (verifiedUser && verifiedUser.role === 'super_admin') {
          setUser(verifiedUser);
          localStorage.setItem('super_admin_user', JSON.stringify(verifiedUser));
        } else {
          logout();
        }
      } catch {
        logout();
      } finally {
        setLoading(false);
      }
    }

    verifySession();
  }, []);

  function saveSession(nextToken, nextUser) {
    localStorage.setItem('super_admin_token', nextToken);
    localStorage.setItem('super_admin_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }

  async function login(email, password) {
    const res = await apiClient.post('/auth/login', { email, password });
    const { token: nextToken, user: nextUser } = res.data.data;

    if (nextUser.role !== 'super_admin') {
      throw new Error('Only Super Admin accounts can access this portal.');
    }

    saveSession(nextToken, nextUser);
    return nextUser;
  }

  async function registerOrganization(payload) {
    const res = await apiClient.post('/auth/register-organization', payload);
    const { token: nextToken, user: nextUser } = res.data.data;
    saveSession(nextToken, nextUser);
    return nextUser;
  }

  function logout() {
    localStorage.removeItem('super_admin_token');
    localStorage.removeItem('super_admin_user');
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        registerOrganization,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
