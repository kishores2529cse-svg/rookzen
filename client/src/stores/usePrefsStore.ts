import { create } from 'zustand';
import { readRawStorage, readStorage, writeRawStorage, writeStorage } from '../lib/storage';

export type ThemeMode = 'dark' | 'light';

interface PrefsState {
  theme: ThemeMode;
  soundEnabled: boolean;
  showCoordinates: boolean;
  premovesEnabled: boolean;
  winterMode: boolean;
  mutedHandles: string[];
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  toggleCoordinates: () => void;
  togglePremoves: () => void;
  setWinterMode: (enabled: boolean) => void;
  toggleWinterMode: () => void;
  toggleMuteHandle: (handle: string) => void;
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.classList.toggle('light', theme === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#171819' : '#f5f3ee');
  }
}

const initialTheme: ThemeMode = (() => {
  const saved = readRawStorage('rookzen:theme');
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
})();

export const usePrefsStore = create<PrefsState>((set) => ({
  theme: initialTheme,
  soundEnabled: readStorage<boolean>('rookzen:sound', true),
  showCoordinates: readStorage<boolean>('rookzen:coords', true),
  premovesEnabled: readStorage<boolean>('rookzen:premoves', true),
  winterMode: readStorage<boolean>('rookzen:winter', false),
  mutedHandles: readStorage<string[]>('rookzen:muted', []),

  setTheme: (theme) => {
    writeRawStorage('rookzen:theme', theme);
    applyThemeToDom(theme);
    set({ theme });
  },

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
      writeRawStorage('rookzen:theme', next);
      applyThemeToDom(next);
      return { theme: next };
    }),

  toggleSound: () =>
    set((state) => {
      const next = !state.soundEnabled;
      writeStorage('rookzen:sound', next);
      return { soundEnabled: next };
    }),

  toggleCoordinates: () =>
    set((state) => {
      const next = !state.showCoordinates;
      writeStorage('rookzen:coords', next);
      return { showCoordinates: next };
    }),

  togglePremoves: () =>
    set((state) => {
      const next = !state.premovesEnabled;
      writeStorage('rookzen:premoves', next);
      return { premovesEnabled: next };
    }),

  setWinterMode: (enabled) => {
    writeStorage('rookzen:winter', enabled);
    set({ winterMode: enabled });
  },

  toggleWinterMode: () =>
    set((state) => {
      const next = !state.winterMode;
      writeStorage('rookzen:winter', next);
      return { winterMode: next };
    }),

  toggleMuteHandle: (handle) =>
    set((state) => {
      const key = handle.toLowerCase();
      const exists = state.mutedHandles.includes(key);
      const next = exists
        ? state.mutedHandles.filter((h) => h !== key)
        : [...state.mutedHandles, key];
      writeStorage('rookzen:muted', next);
      return { mutedHandles: next };
    }),
}));
