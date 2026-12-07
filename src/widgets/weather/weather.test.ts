import { describe, expect, it } from 'vitest'
import { combineHourly, confidenceOf, ensembleRanges, wdir, wmean, wmode } from './consensus'
import { mmhFromPixel, parseJmaTime, tilePixel } from './jma'
import { buildOutlook, gustLevel, rainTimeline } from './outlook'
import type { HourPoint, NowPoint } from './types'

const GUST = { breezy: 20, strong: 40, dangerous: 60 }

function hour(t: number, patch: Partial<HourPoint> = {}): HourPoint {
  return {
    t, temp: 20, feels: 20, precip: 0, prob: 0, code: 0, wind: 10, gust: 15, gustMax: 18, dir: 0, cloud: 0,
    sw: 0, uv: 0, isDay: true, tempSpread: 0, wetShare: 0, confidence: 'high', perModel: {}, ...patch,
  }
}

describe('consensus helpers', () => {
  it('weighted mean skips missing models', () => {
    expect(wmean([[10, 1], [null, 5], [20, 1]])).toBe(15)
    expect(wmean([[null, 1]])).toBeNull()
  })
  it('wind direction averages across north', () => {
    expect(Math.round(wdir([[350, 1], [10, 1]])!) % 360).toBe(0)
  })
  it('weather code follows the most weight', () => {
    expect(wmode([[61, 1.5], [3, 1], [61, 0.2]])).toBe(61)
  })
  it('split models mean low confidence', () => {
    expect(confidenceOf(0.5, 1, 5)).toBe('low')
    expect(confidenceOf(1, 1, 5)).toBe('high')
    expect(confidenceOf(0, 6, 5)).toBe('low')
    expect(confidenceOf(0, 0, 1)).toBe('low')
  })
  it('combines models and uses rain amount when a model has no probability', () => {
    const s = {
      temperature_2m_a: [10], temperature_2m_b: [14],
      precipitation_a: [1.2], precipitation_b: [0],
      precipitation_probability_a: [null], precipitation_probability_b: [20],
      wind_gusts_10m_a: [null], wind_gusts_10m_b: [50],
    }
    const [h] = combineHourly([1000], s, ['a', 'b'], { a: 1, b: 1 })
    expect(h.t).toBe(1_000_000)
    expect(h.temp).toBe(12)
    expect(h.prob).toBe(50) // (80 + 20) / 2
    expect(h.wetShare).toBe(0.5)
    expect(h.gust).toBe(50)
    expect(h.confidence).toBe('low')
  })
  it('ensemble ranges use every member', () => {
    const daily: Record<string, number[]> = {}
    for (let m = 0; m < 10; m++) {
      daily[`temperature_2m_max_member${m}_x_ensemble`] = [10 + m]
      daily[`temperature_2m_min_member${m}_x_ensemble`] = [m]
      daily[`precipitation_sum_member${m}_x_ensemble`] = [m < 3 ? 5 : 0]
      daily[`wind_gusts_10m_max_member${m}_x_ensemble`] = [30]
    }
    const [r] = ensembleRanges(daily, 1)
    expect(r!.rainChance).toBe(30)
    expect(r!.tMaxLo).toBeCloseTo(10.9)
    expect(r!.tMaxHi).toBeCloseTo(18.1)
  })
})

describe('JMA radar', () => {
  it('maps the colour scale to rain rates', () => {
    expect(mmhFromPixel(0, 0, 0, 0)).toBe(0)
    expect(mmhFromPixel(160, 210, 255, 255)).toBe(3)
    expect(mmhFromPixel(180, 0, 104, 255)).toBe(90)
    expect(mmhFromPixel(20, 200, 20, 255)).toBe(0) // not a radar colour
  })
  it('parses times as UTC', () => {
    expect(new Date(parseJmaTime('20261207045000')).toISOString()).toBe('2026-12-07T04:50:00.000Z')
  })
  it('finds the Zushi tile', () => {
    const p = tilePixel(35.2956, 139.5803, 10)
    expect([p.tx, p.ty]).toEqual([909, 404])
  })
})

describe('outlook', () => {
  const now = Date.UTC(2026, 11, 7, 3, 0)
  const H = 3600e3

  it('dry now, rain starts from radar', () => {
    const radar: NowPoint[] = Array.from({ length: 12 }, (_, i) => ({
      t: now + i * 5 * 60e3, mmh: i >= 6 ? 3 : 0, source: 'radar', observed: false,
    }))
    const o = buildOutlook(now, radar, [], [hour(now), hour(now + H)], GUST, 30)
    expect(o.wetNow).toBe(false)
    expect(o.changeAt).toBe(now + 30 * 60e3)
    expect(o.nextDry).toEqual({ start: now, end: now + 30 * 60e3 })
  })

  it('rain now, finds next dry window long enough', () => {
    const hourly = [
      hour(now, { precip: 2, prob: 90 }),
      hour(now + H, { precip: 0, prob: 10 }),
      hour(now + 2 * H, { precip: 0, prob: 10 }),
      hour(now + 3 * H, { precip: 3, prob: 90 }),
    ]
    const o = buildOutlook(now, [], [], hourly, GUST, 30)
    expect(o.wetNow).toBe(true)
    expect(o.changeAt).toBe(now + H)
    expect(o.nextDry).toEqual({ start: now + H, end: now + 3 * H })
  })

  it('merges segments and reports peak gust and hot pavement', () => {
    const hourly = [hour(now, { gust: 30 }), hour(now + H, { gust: 65, gustMax: 80, temp: 34, sw: 900 })]
    expect(rainTimeline(now, [], [], hourly)).toHaveLength(1)
    const o = buildOutlook(now, [], [], hourly, GUST, 30)
    expect(o.peakGust).toMatchObject({ kmh: 65, level: 'dangerous', anyModelMax: 80 })
    expect(o.pavement?.from).toBe(now + H)
    expect(gustLevel(25, GUST)).toBe('breezy')
  })
})
