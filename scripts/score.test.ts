import { describe, expect, it } from 'vitest'
import { jstDate, observedWet, score, type FcIssue, type Obs } from './score'

const H = 3600e3
const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

describe('scoreboard', () => {
  const t0 = Date.parse('2026-12-07T00:00:00Z')
  const times = Array.from({ length: 48 }, (_, i) => (t0 + (i + 1) * H) / 1000)
  // Model "good" forecasts rain in hours 3–4 only; "bad" says rain all day and runs 3 °C warm.
  const issue: FcIssue = {
    times,
    models: {
      good: { p: times.map((_, i) => (i === 2 || i === 3 ? 1 : 0)), t: times.map(() => 10), g: times.map(() => 30) },
      bad: { p: times.map(() => 1), t: times.map(() => 13), g: times.map(() => 60) },
    },
  }
  const obs: Record<string, Obs> = {}
  for (let i = 1; i <= 6; i++) {
    obs[iso(t0 + (i + 1) * H)] = { radar: i === 2 || i === 3 ? 2 : 0, precip: null, temp: 10, wind: 10 }
  }

  it('ranks the model that got rain timing and temperature right', () => {
    const s = score(obs, {}, { [iso(t0)]: issue }, ['good', 'bad'], t0 + 12 * H)
    expect(s.models.good.rainHitRate).toBe(1)
    expect(s.models.bad.rainHitRate).toBeCloseTo(2 / 6)
    expect(s.models.good.tempMae).toBe(0)
    expect(s.models.bad.tempMae).toBe(3)
    expect(s.models.good.weight).toBeGreaterThan(s.models.bad.weight)
    expect(s.hoursScored).toBe(6)
    expect(s.daysCollected).toBe(1)
  })

  it('scores daily peak gusts only for complete days', () => {
    const day = jstDate(t0 + 20 * H) // the JST day that starts 15:00Z on Dec 7
    const issued = Date.parse(`${day}T00:00:00+09:00`) - 2 * H
    const fTimes = Array.from({ length: 48 }, (_, i) => (issued + (i + 1) * H) / 1000)
    const gIssue: FcIssue = {
      times: fTimes,
      models: { good: { p: [], t: [], g: fTimes.map(() => 40) }, bad: { p: [], t: [], g: fTimes.map(() => 70) } },
    }
    const later = Date.parse(`${day}T00:00:00+09:00`) + 30 * H
    const s = score({}, { [day]: 45 }, { [iso(issued)]: gIssue }, ['good', 'bad'], later)
    expect(s.models.good.gustMae).toBe(5)
    expect(s.models.bad.gustMae).toBe(25)
    const sameDay = score({}, { [day]: 45 }, { [iso(issued)]: gIssue }, ['good'], Date.parse(`${day}T12:00:00+09:00`))
    expect(sameDay.models.good.gustMae).toBeNull()
  })

  it('prefers radar over stations for observed rain', () => {
    expect(observedWet({ radar: 0.1, precip: 3, temp: null, wind: null })).toBe(false)
    expect(observedWet({ radar: null, precip: 0.5, temp: null, wind: null })).toBe(true)
    expect(observedWet({ radar: null, precip: null, temp: null, wind: null })).toBeNull()
  })
})
