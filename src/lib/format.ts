import type { Lang } from './settings'

const locale = (lang: Lang) => (lang === 'ja' ? 'ja-JP' : 'en-US')

export function fmtTime(t: number, tz: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(t)
}

export function fmtHour(t: number, tz: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { hour: 'numeric', timeZone: tz }).format(t)
}

export function fmtDay(t: number, tz: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', timeZone: tz }).format(t)
}

export function fmtWeekday(t: number, tz: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'short', timeZone: tz }).format(t)
}

export function fmtDateLong(t: number, tz: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz }).format(t)
}

/** Same calendar day in the given time zone. */
export function sameDay(a: number, b: number, tz: string): boolean {
  const f = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz })
  return f.format(a) === f.format(b)
}

/** Local hour of day (0–23) in a time zone. */
export function hourIn(t: number, tz: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(t))
}
