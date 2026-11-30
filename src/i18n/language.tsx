import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { TextStyle, ViewStyle } from 'react-native';

import { strings, type Lang, type StringKey } from './strings';

const STORAGE_KEY = 'dastarkhawan.lang';

type LanguageValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Text in the current language. `{name}` placeholders are filled from `vars`. */
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  isUrdu: boolean;
  /** Use on rows that should flip in Urdu (icon on the right, chevron on the left). */
  row: ViewStyle;
  /** Use on text so Urdu reads right-to-left and aligns right. */
  text: TextStyle;
};

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  // Remember the user's choice between app launches.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'en' || saved === 'ur') setLangState(saved);
      })
      .catch(() => {});
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const isUrdu = lang === 'ur';
  const value: LanguageValue = {
    lang,
    setLang,
    t: (key, vars) => {
      const s: string = strings[lang][key];
      if (!vars) return s;
      const out = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
      // English: "1 serving", "2 servings" (one template covers both).
      if (lang !== 'en') return out;
      return out
        .replace(/(^|[^\d.])1 servings\b/g, (_m, before: string) => `${before}1 serving`)
        .replace(/(\d+) serving\(s\)/g, (_m, n: string) => (n === '1' ? '1 serving' : `${n} servings`));
    },
    isUrdu,
    row: { flexDirection: isUrdu ? 'row-reverse' : 'row' },
    text: isUrdu ? { textAlign: 'right', writingDirection: 'rtl' } : { textAlign: 'left' },
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
