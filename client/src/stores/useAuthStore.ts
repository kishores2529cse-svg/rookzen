import { create } from 'zustand';
import type { AuthUser } from '@rookzen/shared';
import { apiFetch } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

interface AuthState {
  user: AuthUser | null;
  googleEnabled: boolean;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  fetchMe: () => Promise<AuthUser | null>;
  ensureGuestSession: () => Promise<AuthUser>;
  updateProfile: (data: { displayName?: string; handle?: string }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  googleEnabled: false,
  loading: false,
  initialized: false,
  error: null,

  setUser: (user) => set({ user }),

  fetchMe: async () => {
    set({ loading: true, error: null });
    try {
      const res = await apiFetch<{ user: AuthUser | null; googleEnabled?: boolean }>(
        '/api/auth/me',
      );
      set({
        user: res.user,
        googleEnabled: Boolean(res.googleEnabled ?? res.user?.googleEnabled),
        loading: false,
        initialized: true,
      });
      return res.user;
    } catch {
      // Offline or sleeping server — keep initialized true so UI renders cleanly
      set({ loading: false, initialized: true });
      return null;
    }
  },

  ensureGuestSession: async () => {
    const existing = get().user;
    if (existing) return existing;

    set({ loading: true, error: null });
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/guest', {
        method: 'POST',
      });
      set({
        user: res.user,
        googleEnabled: Boolean(res.user.googleEnabled),
        loading: false,
        initialized: true,
      });
      return res.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach the server';
      set({ loading: false, error: msg });
      throw err;
    }
  },

  updateProfile: async (data) => {
    const res = await apiFetch<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    set({ user: res.user });
    return res.user;
  },

  logout: async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    disconnectSocket();
    set({ user: null });
  },
}));
