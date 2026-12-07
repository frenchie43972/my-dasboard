import type { Confidence, DayPoint, DayRange, HourPoint, NowPoint } from './types'

export type Series = Record<string, (number | null)[] | undefined>

/** Rain threshold for "this model says it rains this hour" (mm). */
export const WET_MM = 0.1

const get = (s: Series, v: string, m: string, i: number): number | null => {
  const x = s[`${v}_${m}`]?.[i]
  return x == null || Number.isNaN(x) ? null : x
}

export function wmean(pairs: [number | null, number][]): number | null {
  let sum = 0
  let wsum = 0
  for (const [v, w] of pairs) {
    if (v == null) continue
    sum += v * w
    wsum += w
  }
  return wsum > 0 ? sum / wsum : null
}

/** Weighted circular mean for wind directions (degrees). */
export function wdir(pairs: [number | null, number][]): number | null {
  let x = 0
  let y = 0
  let n = 0
  for (const [d, w] of pairs) {
    if (d == null) continue
    const r = (d * Math.PI) / 180
    x += Math.cos(r) * w
    y += Math.sin(r) * w
    n++
  }
  if (!n) return null
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** The weather code with the most model weight behind it. */
export function wmode(pairs: [number | null, number][]): number | null {
  const tally = new Map<number, number>()
  for (const [c, w] of pairs) if (c != null) tally.set(c, (tally.get(c) ?? 0) + w)
  let best: number | null = null
  let bestW = -1
  for (const [c, w] of tally) if (w > bestW || (w === bestW && best != null && c > best)) [best, bestW] = [c, w]
  return best
}

const RANK: Record<Confidence, number> = { high: 2, medium: 1, low: 0 }
export const worst = (...c: Confidence[]): Confidence => c.reduce((a, b) => (RANK[b] < RANK[a] ? b : a), 'high')

/** Confidence from how much the models agree on rain and temperature, and how many there are. */
export function confidenceOf(wetShare: number, tempSpread: number, modelCount: number): Confidence {
  const rain: Confidence = wetShare > 0.3 && wetShare < 0.7 ? 'low' : wetShare > 0.15 && wetShare < 0.85 ? 'medium' : 'high'
  const temp: Confidence = tempSpread > 5 ? 'low' : tempSpread > 3 ? 'medium' : 'high'
  const count: Confidence = modelCount <= 1 ? 'low' : modelCount === 2 ? 'medium' : 'high'
  return worst(rain, temp, count)
}

/** A model's rain probability, or a stand-in from its rain amount when it has none (JMA). */
function modelProb(s: Series, m: string, i: number, probVar: string, precipVar: string, wetMm: number) {
  const p = get(s, probVar, m, i)
  if (p != null) return p
  const mm = get(s, precipVar, m, i)
  return mm == null ? null : mm >= wetMm ? 80 : 5
}

export function combineHourly(times: number[], s: Series, models: string[], w: Record<string, number>): HourPoint[] {
  return times.map((t, i) => {
    const pick = (v: string) => models.map((m) => [get(s, v, m, i), w[m] ?? 1] as [number | null, number])
    const temps = models.map((m) => get(s, 'temperature_2m', m, i)).filter((x): x is number => x != null)
    const withRain = models.filter((m) => get(s, 'precipitation', m, i) != null)
    const wetW = withRain.filter((m) => (get(s, 'precipitation', m, i) ?? 0) >= WET_MM).reduce((a, m) => a + (w[m] ?? 1), 0)
    const allW = withRain.reduce((a, m) => a + (w[m] ?? 1), 0)
    const wetShare = allW ? wetW / allW : 0
    const tempSpread = temps.length ? Math.max(...temps) - Math.min(...temps) : 0
    const gusts = models.map((m) => get(s, 'wind_gusts_10m', m, i)).filter((x): x is number => x != null)
    const perModel: HourPoint['perModel'] = {}
    for (const m of models) {
      perModel[m] = {
        temp: get(s, 'temperature_2m', m, i),
        precip: get(s, 'precipitation', m, i),
        gust: get(s, 'wind_gusts_10m', m, i),
      }
    }
    return {
      t: t * 1000,
      temp: wmean(pick('temperature_2m')),
      feels: wmean(pick('apparent_temperature')),
      precip: wmean(pick('precipitation')) ?? 0,
      prob: Math.round(
        wmean(models.map((m) => [modelProb(s, m, i, 'precipitation_probability', 'precipitation', WET_MM), w[m] ?? 1])) ?? 0,
      ),
      code: wmode(pick('weather_code')),
      wind: wmean(pick('wind_speed_10m')),
      gust: wmean(pick('wind_gusts_10m')),
      gustMax: gusts.length ? Math.max(...gusts) : null,
      dir: wdir(pick('wind_direction_10m')),
      cloud: wmean(pick('cloud_cover')),
      sw: wmean(pick('shortwave_radiation')),
      uv: wmean(pick('uv_index')),
      isDay: (wmean(pick('is_day')) ?? 1) >= 0.5,
      tempSpread,
      wetShare,
      confidence: confidenceOf(wetShare, tempSpread, temps.length),
      perModel,
    }
  })
}

export function combineDaily(
  times: number[],
  s: Series,
  models: string[],
  w: Record<string, number>,
  ranges: (DayRange | undefined)[],
): DayPoint[] {
  return times.map((t, i) => {
    const pick = (v: string) => models.map((m) => [get(s, v, m, i), w[m] ?? 1] as [number | null, number])
    const maxes = models.map((m) => get(s, 'temperature_2m_max', m, i)).filter((x): x is number => x != null)
    const withRain = models.filter((m) => get(s, 'precipitation_sum', m, i) != null)
    const wetW = withRain.filter((m) => (get(s, 'precipitation_sum', m, i) ?? 0) >= 1).reduce((a, m) => a + (w[m] ?? 1), 0)
    const allW = withRain.reduce((a, m) => a + (w[m] ?? 1), 0)
    const first = (v: string) => models.map((m) => get(s, v, m, i)).find((x) => x != null) ?? null
    const sunrise = first('sunrise')
    const sunset = first('sunset')
    const range = ranges[i]
    let confidence = confidenceOf(allW ? wetW / allW : 0, maxes.length ? Math.max(...maxes) - Math.min(...maxes) : 0, maxes.length)
    // Far-out days: trust the ensemble spread rather than a handful of models.
    if (range && range.tMaxHi - range.tMaxLo > 6) confidence = worst(confidence, 'low')
    else if (range && range.tMaxHi - range.tMaxLo > 3.5) confidence = worst(confidence, 'medium')
    return {
      date: t * 1000,
      tMax: wmean(pick('temperature_2m_max')),
      tMin: wmean(pick('temperature_2m_min')),
      precip: wmean(pick('precipitation_sum')) ?? 0,
      prob: Math.round(
        wmean(models.map((m) => [modelProb(s, m, i, 'precipitation_probability_max', 'precipitation_sum', 1), w[m] ?? 1])) ??
          range?.rainChance ??
          0,
      ),
      gust: wmean(pick('wind_gusts_10m_max')),
      dir: wdir(pick('wind_direction_10m_dominant')),
      code: wmode(pick('weather_code')),
      sunrise: sunrise != null ? sunrise * 1000 : null,
      sunset: sunset != null ? sunset * 1000 : null,
      uvMax: first('uv_index_max'),
      confidence,
      range,
    }
  })
}

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

/** Ensemble daily ranges (10th–90th percentile across every member of every ensemble). */
export function ensembleRanges(daily: Series, days: number): (DayRange | undefined)[] {
  const membersOf = (v: string) =>
    Object.entries(daily)
      .filter(([k]) => k.startsWith(`${v}_`) && (k.includes('member') || k.endsWith('ensemble') || k.endsWith('gefs025')))
      .map(([, arr]) => arr ?? [])
  const tMax = membersOf('temperature_2m_max')
  const tMin = membersOf('temperature_2m_min')
  const rain = membersOf('precipitation_sum')
  const gust = membersOf('wind_gusts_10m_max')
  const out: (DayRange | undefined)[] = []
  for (let i = 0; i < days; i++) {
    const col = (arrs: (number | null)[][]) =>
      arrs.map((a) => a[i]).filter((x): x is number => x != null && !Number.isNaN(x)).sort((a, b) => a - b)
    const mx = col(tMax)
    const mn = col(tMin)
    const r = col(rain)
    const g = col(gust)
    if (mx.length < 5) {
      out.push(undefined)
      continue
    }
    out.push({
      tMaxLo: percentile(mx, 0.1),
      tMaxHi: percentile(mx, 0.9),
      tMinLo: percentile(mn, 0.1),
      tMinHi: percentile(mn, 0.9),
      precipHi: percentile(r, 0.9),
      gustHi: percentile(g, 0.9),
      rainChance: r.length ? Math.round((r.filter((x) => x >= 1).length / r.length) * 100) : 0,
      members: mx.length,
    })
  }
  return out
}

/** Model 15-minute rain (mm per 15 min) as a combined rain rate in mm/h. */
export function combineMinutely(times: number[], s: Series, models: string[], w: Record<string, number>): NowPoint[] {
  return times.map((t, i) => ({
    t: t * 1000,
    mmh: (wmean(models.map((m) => [get(s, 'precipitation', m, i), w[m] ?? 1])) ?? 0) * 4,
    source: 'model' as const,
    observed: false,
  }))
}
