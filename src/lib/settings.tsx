import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import i18n from './i18n'
import { HOME, type Place } from './location'
import type { Units } from './units'

export type Lang = 'en' | 'ja'
export type Theme = 'dark' | 'light'

/** Gust levels in km/h: below `breezy` is calm. */
export interface GustThresholds {
  breezy: number
  strong: number
  dangerous: number
}

export interface Settings {
  units: Units
  lang: Lang
  theme: Theme
  cardOrder: string[]
  place: Place
  recentPlaces: Place[]
  gust: GustThresholds
  dryWindowMin: number
}

export const DEFAULT_CARDS = ['weather-outlook', 'weather-forecast', 'weather-radar', 'weather-accuracy']

const DEFAULTS: Settings = {
  units: 'us',
  lang: 'en',
  theme: 'dark',
  cardOrder: DEFAULT_CARDS,
  place: HOME,
  recentPlaces: [],
  gust: { breezy: 20, strong: 40, dangerous: 60 },
  dryWindowMin: 30,
}

const KEY = 'dash.settings.v1'

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const saved = JSON.parse(raw) as Partial<Settings>
    const merged = { ...DEFAULTS, ...saved, gust: { ...DEFAULTS.gust, ...saved.gust } }
    // Keep new cards visible when the app adds them; drop removed ones.
    const known = merged.cardOrder.filter((c) => DEFAULT_CARDS.includes(c))
    merged.cardOrder = [...known, ...DEFAULT_CARDS.filter((c) => !known.includes(c))]
    return merged
  } catch {
    return DEFAULTS
  }
}

interface Ctx {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  setPlace: (p: Place) => void
}

const SettingsContext = createContext<Ctx | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark')
    document.documentElement.lang = settings.lang
    if (i18n.language !== settings.lang) void i18n.changeLanguage(settings.lang)
  }, [settings.theme, settings.lang])

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])

  const setPlace = useCallback((p: Place) => {
    setSettings((s) => ({
      ...s,
      place: p,
      recentPlaces: p.isHome ? s.recentPlaces : [p, ...s.recentPlaces.filter((r) => r.id !== p.id)].slice(0, 5),
    }))
  }, [])

  const value = useMemo(() => ({ settings, update, setPlace }), [settings, update, setPlace])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings outside SettingsProvider')
  return ctx
}
