import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { setActiveScheme, type Scheme } from '@/constants/brand';

const STORAGE_KEY = 'dastarkhawan.appearance';

/** Settings → Appearance: follow the phone, or always light / always dark. */
export type Appearance = 'system' | 'light' | 'dark';

type ThemeValue = { appearance: Appearance; setAppearance: (a: Appearance) => void; scheme: Scheme };

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const phone = useColorScheme();
  const [appearance, setState] = useState<Appearance>('system');

  // Remember the choice between app launches.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') setState(saved);
      })
      .catch(() => {});
  }, []);

  const setAppearance = (a: Appearance) => {
    setState(a);
    AsyncStorage.setItem(STORAGE_KEY, a).catch(() => {});
  };

  const scheme: Scheme = appearance === 'system' ? (phone === 'dark' ? 'dark' : 'light') : appearance;
  // Colours and styles read the active scheme while drawing.
  setActiveScheme(scheme);

  return (
    <ThemeContext.Provider value={{ appearance, setAppearance, scheme }}>
      {/* A new key redraws every screen in the new colours (screens keep no colours of their own). */}
      <Fragment key={scheme}>{children}</Fragment>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
