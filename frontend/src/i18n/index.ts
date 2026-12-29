import { createI18n } from 'vue-i18n';
import en from './locales/en.json';
import es from './locales/es.json';

export type SupportedLocales = 'en' | 'es';

const LOCALE_STORAGE_KEY = 'precisemath_locale';

function getInitialLocale(): SupportedLocale {
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (saved === 'en' || saved === 'es') {
    return saved;
  }
  return 'en';
}

export const i18n = createI18n({
  legacy: false,
  locale: getInitialLocale(),
  fallbackLocale: 'en',
  messages: {
    en,
    es,
  },
})

export function setLocale(locale: SupportedLocale): void {
  i18n.global.locale.value = locale;
  localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  document.documentElement.lang = locale;
}
