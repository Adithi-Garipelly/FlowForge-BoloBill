import { createContext, useContext } from 'react';
import type { LanguageCode } from '../types/index.ts';
import {
  resolveUiLanguage,
  TRANSLATIONS,
  type TranslationKey,
  type UILanguage,
} from './translations.ts';

interface LanguageContextValue {
  language: LanguageCode;
  uiLanguage: UILanguage;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en-IN',
  uiLanguage: 'en-IN',
  t: (key) => TRANSLATIONS['en-IN'][key],
});

export function LanguageProvider({
  language,
  children,
}: {
  language: LanguageCode;
  children: React.ReactNode;
}) {
  const uiLanguage = resolveUiLanguage(language);
  const dict = TRANSLATIONS[uiLanguage];
  const t = (key: TranslationKey): string => dict[key] ?? TRANSLATIONS['en-IN'][key];

  return (
    <LanguageContext.Provider value={{ language, uiLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n() {
  return useContext(LanguageContext);
}

