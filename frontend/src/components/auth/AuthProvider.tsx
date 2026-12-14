'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';
import type { AuthUser } from '@/types/brief';
import { AuthModal } from './AuthModal';

export interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  refreshUser: () => Promise<AuthUser | null>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (email: string, password: string, name: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  openAuthModal: (mode?: 'login' | 'register', onSuccess?: (user: AuthUser) => void | Promise<void>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'login' | 'register'>('login');
  const [onSuccessCb, setOnSuccessCb] = useState<((u: AuthUser) => void | Promise<void>) | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const me = await apiClient.getMe();
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiClient.login(email, password);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (email: string, password: string, name: string) => {
    const res = await apiClient.register(email, password, name);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await apiClient.logout();
    setUser(null);
  }, []);

  const logoutAll = useCallback(async () => {
    await apiClient.logoutAll();
    setUser(null);
  }, []);

  const openAuthModal = useCallback(
    (mode: 'login' | 'register' = 'login', onSuccess?: (u: AuthUser) => void | Promise<void>) => {
      setModalMode(mode);
      setOnSuccessCb(() => onSuccess ?? null);
      setModalOpen(true);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        refreshUser,
        login,
        register,
        logout,
        logoutAll,
        openAuthModal,
      }}
    >
      {children}
      <AuthModal
        isOpen={modalOpen}
        initialMode={modalMode}
        onClose={() => setModalOpen(false)}
        onAuthenticated={async (authedUser) => {
          setUser(authedUser);
          if (onSuccessCb) {
            await onSuccessCb(authedUser);
          }
        }}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      isLoading: false,
      refreshUser: async () => null,
      login: async (email, password) => (await apiClient.login(email, password)).user,
      register: async (email, password, name) => (await apiClient.register(email, password, name)).user,
      logout: async () => apiClient.logout(),
      logoutAll: async () => apiClient.logoutAll(),
      openAuthModal: () => {},
    };
  }
  return ctx;
}
