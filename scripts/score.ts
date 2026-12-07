// Pure scoring logic for the accuracy scoreboard. Used by collect.ts and its tests.
import type { Scores } from '../src/widgets/weather/types'

/** One observed hour, keyed by the hour's END time (matches Open-Meteo's "preceding hour" precipitation). */
export interface Obs {
  radar: number | null // mean radar rain rate at Zushi over the hour (mm/h ≈ mm)
  precip: number | null // mean of nearby JMA stations' 1-hour rain (mm)
  temp: number | null // °C, station mean at the hour
  wind: number | null // km/h, station mean
}

/** One forecast issue: hourly values per model, aligned with `times` (unix seconds, hour end). */
export interface FcIssue {
  times: number[]
  models: Record<string, { p: (number | null)[]; t: (number | null)[]; g: (number | null)[] }>
}

const H = 3600e3
export const OBS_WET_RADAR = 0.3
export const OBS_WET_STATION = 0.5
export const FC_WET = 0.2

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Japan local date (YYYY-MM-DD) for an epoch ms. */
export const jstDate = (ms: number) => new Date(ms + 9 * H).toISOString().slice(0, 10)

/** Start of a JST day, as epoch ms. */
export const jstDayStart = (date: string) => Date.parse(`${date}T00:00:00+09:00`)

export function observedWet(o: Obs): boolean | null {
  if (o.radar != null) return o.radar >= OBS_WET_RADAR
  if (o.precip != null) return o.precip >= OBS_WET_STATION
  return null
}

function predictions(issues: Record<string, FcIssue>, model: string, target: number, minLead: number, maxLead: number) {
  const p: number[] = []
  const t: number[] = []
  for (const [iso, issue] of Object.entries(issues)) {
    const lead = target - Date.parse(iso)
    if (lead < minLead || lead > maxLead) continue
    const idx = issue.times.indexOf(target / 1000)
    const m = issue.models[model]
    if (idx < 0 || !m) continue
    if (m.p[idx] != null) p.push(m.p[idx]!)
    if (m.t[idx] != null) t.push(m.t[idx]!)
  }
  return { p: mean(p), t: mean(t) }
}

/** Forecast peak gust for a JST day from issues made in the 24 hours before it began. */
function dayGustPrediction(issues: Record<string, FcIssue>, model: string, date: string): number | null {
  const start = jstDayStart(date)
  const end = start + 24 * H
  const peaks: number[] = []
  for (const [iso, issue] of Object.entries(issues)) {
    const issued = Date.parse(iso)
    if (issued < start - 24 * H || issued >= start) continue
    const m = issue.models[model]
    if (!m) continue
    let peak: number | null = null
    let covered = 0
    issue.times.forEach((ts, i) => {
      const ms = ts * 1000
      if (ms <= start || ms > end) return
      covered++
      const g = m.g[i]
      if (g != null) peak = peak == null ? g : Math.max(peak, g)
    })
    if (covered >= 20 && peak != null) peaks.push(peak)
  }
  return mean(peaks)
}

export function score(
  obs: Record<string, Obs>,
  dayGust: Record<string, number>,
  issues: Record<string, FcIssue>,
  models: string[],
  now: number,
): Scores {
  const hours = Object.keys(obs).sort()
  const today = jstDate(now)
  const dates = new Set(hours.map((h) => jstDate(Date.parse(h) - 1)))
  let hoursScored = 0
  const out: Scores['models'] = {}
  const raw: Record<string, number> = {}

  const perModel = Object.fromEntries(models.map((m) => [m, { hits: 0, miss: 0, fa: 0, tErr: [] as number[], gErr: [] as number[], n: 0 }]))

  for (const h of hours) {
    const target = Date.parse(h)
    const o = obs[h]
    const wet = observedWet(o)
    let any = false
    for (const m of models) {
      const pr = predictions(issues, m, target, H, 24 * H)
      const s = perModel[m]
      if (pr.p != null && wet != null) {
        any = true
        s.n++
        const fWet = pr.p >= FC_WET
        if (fWet && wet) s.hits++
        else if (!fWet && wet) s.miss++
        else if (fWet && !wet) s.fa++
      }
      if (pr.t != null && o.temp != null) s.tErr.push(Math.abs(pr.t - o.temp))
    }
    if (any) hoursScored++
  }

  for (const [date, observed] of Object.entries(dayGust)) {
    if (date >= today) continue // only complete days
    for (const m of models) {
      const g = dayGustPrediction(issues, m, date)
      if (g != null) perModel[m].gErr.push(Math.abs(g - observed))
    }
  }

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
  const positive = Object.values(raw).filter((x) => x > 0)
  const avg = mean(positive) ?? 1
  for (const m of models) out[m].weight = raw[m] > 0 ? raw[m] / avg : 0

  return {
    updated: new Date(now).toISOString(),
    startDate: hours.length ? jstDate(Date.parse(hours[0]) - 1) : jstDate(now),
    daysCollected: dates.size,
    hoursScored,
    models: out,
  }
}
