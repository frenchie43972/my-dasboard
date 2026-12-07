import { describe, expect, it } from 'vitest'
import { DEFAULT_CARDS, mergeCardOrder } from '../lib/settings'
import { zoneTime } from './clocks/ClocksCard'
import { calendarStatus, collectionsOn, jdateOf, type JDate } from './trash/schedule'

const on = (y: number, m: number, d: number) => collectionsOn({ y, m, d }).sort()

describe('trash schedule', () => {
  it('follows weekly rules', () => {
    expect(on(2026, 12, 8)).toEqual(['burnable', 'food']) // Tuesday
    expect(on(2026, 12, 10)).toEqual(['nonburnable', 'pet']) // Thursday
  })
  it('follows nth-weekday rules', () => {
    expect(on(2026, 12, 2)).toEqual(['plastic']) // 1st Wednesday: no glass
    expect(on(2026, 12, 9)).toEqual(['glass', 'plastic']) // 2nd Wednesday
    expect(on(2026, 12, 7)).toEqual(['garden']) // 1st Monday
    expect(on(2026, 12, 14)).toEqual(['appliance', 'hazardous']) // 2nd Monday
  })
  it('skips the new-year break but keeps group collection', () => {
    expect(on(2026, 12, 31)).toEqual([])
    expect(on(2027, 1, 1)).toEqual([])
    expect(on(2027, 1, 2)).toEqual(['aluminum', 'metal', 'paper', 'steel'])
  })
  it('uses the Japanese date, not the device date', () => {
    // 2026-12-07 20:00 UTC is already 12-08 in Japan.
    expect(jdateOf(Date.UTC(2026, 11, 7, 20))).toEqual<JDate>({ y: 2026, m: 12, d: 8 })
  })
  it('warns before the calendar ends', () => {
    expect(calendarStatus({ y: 2027, m: 8, d: 31 })).toBe('ok')
    expect(calendarStatus({ y: 2027, m: 9, d: 1 })).toBe('endingSoon')
    expect(calendarStatus({ y: 2027, m: 10, d: 1 })).toBe('expired')
  })
})

describe('world clocks', () => {
  it('shows day and hour difference from Zushi', () => {
    const t = Date.UTC(2026, 11, 7, 1, 30) // 10:30 Mon in Zushi
    expect(zoneTime(t, 'America/New_York', 'Asia/Tokyo')).toMatchObject({ hour: 20, minute: 30, dayDiff: -1, offsetH: -14 })
    expect(zoneTime(t, 'Pacific/Honolulu', 'Asia/Tokyo')).toMatchObject({ hour: 15, dayDiff: -1, offsetH: -19 })
    expect(zoneTime(t, 'Europe/London', 'Asia/Tokyo')).toMatchObject({ hour: 1, dayDiff: 0, offsetH: -9 })
  })
})

describe('card order', () => {
  it('keeps the saved order and slots new cards next to their default neighbour', () => {
    const merged = mergeCardOrder(['trash', 'calendar', 'weather-outlook'])
    expect(merged.slice(0, 2)).toEqual(['weather', 'clocks'])
    expect(merged).not.toContain('weather-outlook')
    expect(merged.indexOf('trash')).toBeLessThan(merged.indexOf('calendar'))
    expect([...merged].sort()).toEqual([...DEFAULT_CARDS].sort())
  })
})
