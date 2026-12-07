import type { GustThresholds } from '../../lib/settings'
import type { Confidence, HourPoint, NowPoint } from './types'

export type GustLevel = 'calm' | 'breezy' | 'strong' | 'dangerous'

export const gustLevel = (kmh: number | null | undefined, th: GustThresholds): GustLevel =>
  kmh == null ? 'calm' : kmh >= th.dangerous ? 'dangerous' : kmh >= th.strong ? 'strong' : kmh >= th.breezy ? 'breezy' : 'calm'

/** Radar and 15-minute model rain count as "raining" at this rate (mm/h). */
export const WET_MMH = 0.3

export const hourIsWet = (h: HourPoint) => (h.prob >= 50 && h.precip >= 0.1) || h.precip >= 0.5

interface Segment {
  start: number
  end: number
  wet: boolean
  confidence: Confidence
}

/**
 * One rain timeline for the next 24 hours: radar nowcast first (most accurate),
 * then 15-minute model rain, then hourly consensus.
 */
export function rainTimeline(now: number, radar: NowPoint[], minutely: NowPoint[], hourly: HourPoint[]): Segment[] {
  const out: Segment[] = []
  const horizon = now + 24 * 3600e3
  let cursor = now

  const radarAhead = radar.filter((p) => p.t >= now - 5 * 60e3)
  for (let i = 0; i < radarAhead.length; i++) {
    const p = radarAhead[i]
    const end = radarAhead[i + 1]?.t ?? p.t + 5 * 60e3
    if (end <= cursor) continue
    out.push({ start: Math.max(p.t, cursor), end, wet: p.mmh >= WET_MMH, confidence: 'high' })
    cursor = end
  }
  for (const p of minutely) {
    const end = p.t + 15 * 60e3
    if (end <= cursor || p.t > now + 2 * 3600e3) continue
    out.push({ start: Math.max(p.t, cursor), end, wet: p.mmh >= WET_MMH, confidence: 'medium' })
    cursor = end
  }
  for (const h of hourly) {
    const end = h.t + 3600e3
    if (end <= cursor || h.t >= horizon) continue
    out.push({ start: Math.max(h.t, cursor), end: Math.min(end, horizon), wet: hourIsWet(h), confidence: h.confidence })
    cursor = end
  }
  // Merge neighbours with the same state.
  const merged: Segment[] = []
  for (const s of out) {
    const last = merged.at(-1)
    if (last && last.wet === s.wet && last.end >= s.start) {
      last.end = s.end
      last.confidence = last.confidence === 'low' || s.confidence === 'low' ? 'low' : last.confidence === 'high' ? s.confidence : last.confidence
    } else merged.push({ ...s })
  }
  return merged
}

export interface Outlook {
  wetNow: boolean
  /** Dry now: when rain starts (null = dry for 24 h). Wet now: when it stops (null = wet for 24 h). */
  changeAt: number | null
  changeConfidence: Confidence
  nextDry: { start: number; end: number } | null
  peakGust: { kmh: number; at: number; level: GustLevel; anyModelMax: number } | null
  pavement: { peakC: number; from: number; to: number } | null
}

/** Rough asphalt surface temperature from air temperature, sunshine and wind. */
export function pavementTemp(h: HourPoint): number | null {
  if (h.temp == null) return null
  if (!h.isDay || h.sw == null) return h.temp
  const windDamp = 1 - Math.min(h.wind ?? 0, 40) / 100
  return h.temp + h.sw * 0.025 * windDamp
}

/** Pavement this hot burns paws and bare feet within about a minute. */
export const PAVEMENT_CAUTION_C = 52

export function buildOutlook(
  now: number,
  radar: NowPoint[],
  minutely: NowPoint[],
  hourly: HourPoint[],
  gust: GustThresholds,
  dryWindowMin: number,
): Outlook {
  const segs = rainTimeline(now, radar, minutely, hourly)
  const wetNow = segs[0]?.wet ?? false
  const change = segs[1] ?? null

  const minLen = dryWindowMin * 60e3
  const dry = segs.find((s) => !s.wet && s.end - Math.max(s.start, now) >= minLen) ?? null

  const next24 = hourly.filter((h) => h.t + 3600e3 > now && h.t < now + 24 * 3600e3)
  let peak: Outlook['peakGust'] = null
  for (const h of next24) {
    if (h.gust != null && (!peak || h.gust > peak.kmh)) {
      peak = { kmh: h.gust, at: h.t, level: gustLevel(h.gust, gust), anyModelMax: h.gustMax ?? h.gust }
    }
  }
  if (peak) peak.anyModelMax = Math.max(peak.anyModelMax, ...next24.map((h) => h.gustMax ?? 0))

  let pavement: Outlook['pavement'] = null
  for (const h of next24) {
    const p = pavementTemp(h)
    if (p == null || p < PAVEMENT_CAUTION_C) continue
    if (!pavement) pavement = { peakC: p, from: h.t, to: h.t + 3600e3 }
    else {
      pavement.peakC = Math.max(pavement.peakC, p)
      pavement.to = h.t + 3600e3
    }
  }

  return {
    wetNow,
    changeAt: change ? change.start : null,
    changeConfidence: change?.confidence ?? segs[0]?.confidence ?? 'medium',
    nextDry: dry ? { start: Math.max(dry.start, now), end: dry.end } : null,
    peakGust: peak,
    pavement,
  }
}
