import { useEffect, useState } from 'react';

export type LanguageCode = 'en' | 'km';

const STORAGE_KEY = 'ck_lang';

function readInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'km' || saved === 'en') return saved;
  } catch {
    // ignore storage access errors
  }
  return 'en';
}

export function useLanguage() {
  const [lang, setLangState] = useState<LanguageCode>(readInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage access errors
    }
  }, [lang]);

  const setLang = (next: LanguageCode) => {
    setLangState(next);
  };

  return { lang, setLang };
}
