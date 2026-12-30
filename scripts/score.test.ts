import { describe, expect, it } from 'vitest'
import { jstDate, score, type ModelHour, type Obs } from './score'

const H = 3600e3
const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

describe('scoreboard', () => {
  const t0 = Date.parse('2026-12-07T00:00:00+09:00')
  const obs: Record<string, Obs> = {}
  const fc: Record<string, Record<string, ModelHour>> = {}
  // It rains in hours 3–4. "good" says so; "bad" says rain all day, runs 3 °C warm and far too windy.
  for (let i = 1; i <= 24; i++) {
    const wet = i === 3 || i === 4
    obs[iso(t0 + i * H)] = { precip: wet ? 2 : 0, temp: 10 }
    fc[iso(t0 + i * H)] = { good: [wet ? 1 : 0, 10, i === 12 ? 40 : 20], bad: [1, 13, 70] }
  }
  const later = t0 + 30 * H

  it('ranks the model that got rain, temperature and gusts right', () => {
    const s = score(obs, { '2026-12-07': 45 }, fc, ['good', 'bad'], later)
    expect(s.models.good).toMatchObject({ rainHitRate: 1, tempMae: 0, gustMae: 5, n: 24 })
    expect(s.models.bad.rainHitRate).toBeCloseTo(2 / 24)
    expect(s.models.bad).toMatchObject({ tempMae: 3, gustMae: 25 })
    expect(s.models.good.weight).toBeGreaterThan(s.models.bad.weight)
    expect(s).toMatchObject({ hoursScored: 24, daysCollected: 1, startDate: '2026-12-07' })
  })

  it('skips gust scores for days it only partly covers', () => {
    const part = Object.fromEntries(Object.entries(fc).slice(0, 12))
    expect(score(obs, { '2026-12-07': 45 }, part, ['good'], later).models.good.gustMae).toBeNull()
  })

  it('only looks back as far as the window', () => {
    expect(score(obs, {}, fc, ['good'], t0 + 24 * H + 24 * H, 1.5).hoursScored).toBe(12)
  })

  it('counts hours without data as unscored, not as dry', () => {
    const gaps = { [iso(t0 + H)]: { precip: null, temp: null }, [iso(t0 + 2 * H)]: { precip: 0, temp: 10 } }
    expect(score(gaps, {}, fc, ['good'], later).models.good.n).toBe(1)
  })

  it('puts the hour ending at midnight in the day it belongs to', () => {
    expect(jstDate(t0 + 24 * H - 1)).toBe('2026-12-07')
  })
})
