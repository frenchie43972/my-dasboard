import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { isJapan } from '../../lib/location'
import { useSettings } from '../../lib/settings'
import { useCachedData, type CachedState } from '../../lib/useCachedData'
import { useNow } from '../../lib/useNow'
import { fetchForecast, fetchScores, MIN_SCORE_DAYS } from './api'
import { fetchNowcast, type Nowcast } from './nowcast'
import type { Forecast, HourPoint, Scores, Warning } from './types'
import { fetchWarnings } from './warnings'

const MIN = 60e3

interface WeatherState {
  forecast: CachedState<Forecast>
  nowcast: CachedState<Nowcast | null>
  warnings: CachedState<Warning[] | null>
  scores: CachedState<Scores | null>
  /** The hour containing "now", if the forecast covers it. */
  current: HourPoint | null
  /** Radar rain rate at the place right now (Japan only). */
  rainNow: number | null
}

const Ctx = createContext<WeatherState | null>(null)

export function WeatherProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const place = settings.place

  const scores = useCachedData('scores', fetchScores, 60 * MIN)
  const scoreKey = place.isHome && scores.data && scores.data.daysCollected >= MIN_SCORE_DAYS ? scores.data.updated : 'prior'
  const forecast = useCachedData(`fc:${place.id}:${scoreKey}`, (s) => fetchForecast(place, scores.data, s), 30 * MIN)
  // Radar moves fast: refresh it every 10 minutes while the page is open.
  const nowcast = useCachedData(isJapan(place) ? `nc:${place.id}` : null, (s) => fetchNowcast(place, s), 4 * MIN, 10 * MIN)
  const warnings = useCachedData(`warn:${place.id}`, (s) => fetchWarnings(place, s), 15 * MIN, 30 * MIN)

  const now = useNow()
  const value = useMemo<WeatherState>(() => {
    const current = forecast.data?.hourly.find((h) => h.t <= now && h.t + 3600e3 > now) ?? null
    const pts = nowcast.data?.points ?? []
    const latest = pts.filter((p) => p.t <= now).at(-1)
    return { forecast, nowcast, warnings, scores, current, rainNow: latest ? latest.mmh : null }
  }, [forecast, nowcast, warnings, scores, now])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useWeather() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWeather outside WeatherProvider')
  return v
}
