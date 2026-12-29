import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import { de } from './locales/de'
import { en } from './locales/en'

/** Each language's own name, shown in the language switcher. */
export const LANGUAGES = {
  en: 'English',
  de: 'Deutsch',
} as const

export type Language = keyof typeof LANGUAGES

export const FALLBACK_LANGUAGE: Language = 'en'

// Translations are bundled rather than fetched, so they are available offline
// and initialisation is synchronous.
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      de: { translation: de },
    },
    supportedLngs: Object.keys(LANGUAGES),
    fallbackLng: FALLBACK_LANGUAGE,
    // Treat regional variants such as "de-AT" as "de".
    load: 'languageOnly',
    initAsync: false,
    interpolation: {
      // React already escapes rendered strings.
      escapeValue: false,
    },
    detection: {
      // An explicit choice wins; otherwise follow the browser language.
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'language',
      caches: ['localStorage'],
    },
  })

function syncDocumentLanguage(language: string) {
  document.documentElement.lang = language
}

syncDocumentLanguage(i18n.resolvedLanguage ?? FALLBACK_LANGUAGE)
i18n.on('languageChanged', () => syncDocumentLanguage(i18n.resolvedLanguage ?? FALLBACK_LANGUAGE))

export default i18n
