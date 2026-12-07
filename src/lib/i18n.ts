import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en'
import ja from '../locales/ja'

function initialLang(): 'en' | 'ja' {
  try {
    const saved = JSON.parse(localStorage.getItem('dash.settings.v1') ?? '{}') as { lang?: string }
    if (saved.lang === 'ja' || saved.lang === 'en') return saved.lang
  } catch {
    // ignore
  }
  return 'en'
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ja: { translation: ja } },
  lng: initialLang(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
