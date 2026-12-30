// Pure scoring logic for the accuracy scoreboard. Used by collect.ts and its tests.
import type { Scores } from '../src/widgets/weather/types'

/** One observed hour (mean of nearby JMA stations), keyed by the hour's END time, as in Open-Meteo's rain totals. */
export interface Obs {
  precip: number | null // rain over the hour, mm
  temp: number | null // °C at the hour
}

/** One model's day-ahead forecast for an hour: rain (mm), temperature (°C), gust (km/h). */
export type ModelHour = [precip: number | null, temp: number | null, gust: number | null]

const H = 3600e3
export const OBS_WET = 0.5
export const FC_WET = 0.2

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Japan local date (YYYY-MM-DD) for an epoch ms. */
export const jstDate = (ms: number) => new Date(ms + 9 * H).toISOString().slice(0, 10)

/** Start of a JST day, as epoch ms. */
export const jstDayStart = (date: string) => Date.parse(`${date}T00:00:00+09:00`)

export function score(
  obs: Record<string, Obs>,
  dayGust: Record<string, number | null>,
  fc: Record<string, Record<string, ModelHour>>,
  models: string[],
  now: number,
  windowDays = Infinity,
): Scores {
  const cutoff = now - windowDays * 24 * H
  const hours = Object.keys(obs)
    .filter((h) => Date.parse(h) > cutoff)
    .sort()
  const dates = new Set<string>()
  let hoursScored = 0
  const perModel = Object.fromEntries(models.map((m) => [m, { hits: 0, miss: 0, fa: 0, tErr: [] as number[], gErr: [] as number[], n: 0 }]))
  /** Forecast peak gust per model and JST day, with how many hours it covers. */
  const peaks: Record<string, Record<string, { max: number; hours: number }>> = {}

  for (const h of hours) {
    const o = obs[h]
    const f = fc[h]
    if (!f) continue
    const date = jstDate(Date.parse(h) - 1)
    let any = false
    for (const m of models) {
      const [p, t, g] = f[m] ?? [null, null, null]
      const s = perModel[m]
      if (p != null && o.precip != null) {
        any = true
        s.n++
        const wet = o.precip >= OBS_WET
        const fWet = p >= FC_WET
        if (fWet && wet) s.hits++
        else if (!fWet && wet) s.miss++
        else if (fWet && !wet) s.fa++
      }
      if (t != null && o.temp != null) s.tErr.push(Math.abs(t - o.temp))
      if (g != null) {
        const d = ((peaks[date] ??= {})[m] ??= { max: 0, hours: 0 })
        d.max = Math.max(d.max, g)
        d.hours++
      }
    }
    if (any) {
      hoursScored++
      dates.add(date)
    }
  }

  for (const [date, byModel] of Object.entries(peaks)) {
    const observed = dayGust[date]
    if (observed == null) continue
    for (const [m, d] of Object.entries(byModel)) if (d.hours >= 20) perModel[m].gErr.push(Math.abs(d.max - observed))
  }

  const raw: Record<string, number> = {}
  const out: Scores['models'] = {}
  for (const m of models) {
    const s = perModel[m]
    const events = s.hits + s.miss + s.fa
    // Critical success index: share of rain events (forecast or observed) the model got right.
    const csi = events ? s.hits / events : null
    const tempMae = mean(s.tErr)
    const gustMae = mean(s.gErr)
    const comps: number[] = []
    if (csi != null) comps.push(csi)
    if (tempMae != null) comps.push(1 / (1 + tempMae))
    if (gustMae != null) comps.push(1 / (1 + gustMae / 10))
    raw[m] = mean(comps) ?? 0
    out[m] = { rainHitRate: csi, gustMae, tempMae, n: s.n, weight: 0 }
  }
  const avg = mean(Object.values(raw).filter((x) => x > 0)) ?? 1
  for (const m of models) out[m].weight = raw[m] > 0 ? raw[m] / avg : 0

  return {
    updated: new Date(now).toISOString(),
    startDate: [...dates].sort()[0] ?? jstDate(now),
    daysCollected: dates.size,
    hoursScored,
    models: out,
  }
}
