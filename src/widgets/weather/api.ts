import type { Place } from '../../lib/location'
import { combineDaily, combineHourly, combineMinutely, ensembleRanges, type Series } from './consensus'
import { modelsFor, priorWeights } from './models'
import type { DayRange, Forecast, Scores } from './types'

const HOURLY = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation',
  'precipitation_probability',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'cloud_cover',
  'shortwave_radiation',
  'uv_index',
  'is_day',
]

const DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
  'sunrise',
  'sunset',
  'uv_index_max',
]

export const FORECAST_DAYS = 10

/** Accuracy scores published by the scheduled GitHub job on the `data` branch. */
export const DATA_BASE = 'https://raw.githubusercontent.com/frenchie43972/my-dasboard/data'

/** Scores start steering the combined forecast after this many days of data. */
export const MIN_SCORE_HOURS = 14 * 24

interface OMResponse {
  timezone: string
  hourly?: Series & { time: number[] }
  daily?: Series & { time: number[] }
  minutely_15?: Series & { time: number[] }
  error?: boolean
  reason?: string
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`)
  return (await res.json()) as T
}

export async function fetchScores(signal?: AbortSignal): Promise<Scores | null> {
  try {
    return await getJson<Scores>(`${DATA_BASE}/scores.json`, signal)
  } catch {
    return null // No data branch yet, or offline: fall back to prior weights.
  }
}

async function fetchEnsemble(place: Place, signal: AbortSignal): Promise<(DayRange | undefined)[]> {
  const url =
    `https://ensemble-api.open-meteo.com/v1/ensemble?latitude=${place.lat}&longitude=${place.lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max` +
    `&models=ecmwf_ifs025,gfs025&forecast_days=${FORECAST_DAYS}&timezone=auto&timeformat=unixtime`
  const json = await getJson<OMResponse>(url, signal)
  return json.daily ? ensembleRanges(json.daily, json.daily.time.length) : []
}

export async function fetchForecast(place: Place, scores: Scores | null, signal: AbortSignal): Promise<Forecast> {
  const models = modelsFor(place)
  let weights = priorWeights(place, models)
  let weightSource: Forecast['weightSource'] = 'prior'
  if (place.isHome && scores && scores.hoursScored >= MIN_SCORE_HOURS) {
    const scored = Object.fromEntries(models.map((m) => [m, scores.models[m]?.weight ?? 0]))
    if (Object.values(scored).some((x) => x > 0)) {
      // Keep every model in play a little so one bad week can't silence it.
      weights = Object.fromEntries(models.map((m) => [m, Math.max(scored[m], 0.2)]))
      weightSource = 'scores'
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    `&hourly=${HOURLY.join(',')}&daily=${DAILY.join(',')}&minutely_15=precipitation` +
    `&models=${models.join(',')}&forecast_days=${FORECAST_DAYS}&past_hours=1&forecast_minutely_15=12` +
    `&timezone=auto&timeformat=unixtime&wind_speed_unit=kmh`

  const [main, ranges] = await Promise.all([
    getJson<OMResponse>(url, signal),
    fetchEnsemble(place, signal).catch(() => [] as (DayRange | undefined)[]),
  ])
  if (main.error || !main.hourly || !main.daily) throw new Error(main.reason ?? 'forecast unavailable')

  return {
    timezone: main.timezone,
    models,
    weights,
    weightSource,
    hourly: combineHourly(main.hourly.time, main.hourly, models, weights),
    daily: combineDaily(main.daily.time, main.daily, models, weights, ranges),
    minutely: main.minutely_15 ? combineMinutely(main.minutely_15.time, main.minutely_15, models, weights) : [],
    fetchedAt: Date.now(),
  }
}
