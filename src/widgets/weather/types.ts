export type Confidence = 'high' | 'medium' | 'low'

export interface ModelValues {
  temp: number | null
  precip: number | null
  gust: number | null
}

/** One forecast hour, combined across models. Metric units, times in epoch ms. */
export interface HourPoint {
  t: number
  temp: number | null
  feels: number | null
  precip: number // mm in the hour
  prob: number // 0–100
  code: number | null // WMO weather code
  wind: number | null // km/h
  gust: number | null // km/h, weighted mean
  gustMax: number | null // km/h, highest model
  dir: number | null // degrees, where wind comes from
  cloud: number | null
  sw: number | null // shortwave radiation W/m²
  uv: number | null
  isDay: boolean
  tempSpread: number // °C between warmest and coolest model
  wetShare: number // 0–1, weighted share of models with rain
  confidence: Confidence
  perModel: Record<string, ModelValues>
}

export interface DayRange {
  tMaxLo: number
  tMaxHi: number
  tMinLo: number
  tMinHi: number
  precipHi: number
  gustHi: number
  rainChance: number // 0–100, share of ensemble members with ≥1 mm
  members: number
}

export interface DayPoint {
  date: number // local midnight, epoch ms
  tMax: number | null
  tMin: number | null
  precip: number
  prob: number
  gust: number | null
  dir: number | null
  code: number | null
  sunrise: number | null
  sunset: number | null
  uvMax: number | null
  confidence: Confidence
  range?: DayRange
}

/** Rain rate for the next ~2 hours. */
export interface NowPoint {
  t: number
  mmh: number
  source: 'radar' | 'model'
  observed: boolean // true for radar analysis (past), false for forecast
}

export interface Forecast {
  timezone: string
  models: string[]
  weights: Record<string, number>
  weightSource: 'prior' | 'scores'
  hourly: HourPoint[]
  daily: DayPoint[]
  minutely: NowPoint[] // model 15-minute rain, mm/h
  fetchedAt: number
}

export interface Warning {
  code: string
  level: 'advisory' | 'warning' | 'emergency'
  title: string // already localised where the source allows
  detail?: string
  until?: number
  source: 'JMA' | 'NWS'
}

export interface Scores {
  updated: string
  startDate: string
  daysCollected: number
  hoursScored: number
  models: Record<
    string,
    { rainHitRate: number | null; gustMae: number | null; tempMae: number | null; n: number; weight: number }
  >
}
