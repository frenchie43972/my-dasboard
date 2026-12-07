// Zushi north/east area (北・東地区) collection rules, from the city's
// 2026-10 → 2027-09 calendar PDF (checked month by month on 2026-12-07).
// Only rules live here: no address or neighbourhood.
// Update every autumn when the city publishes the next calendar.

export type TrashKind =
  | 'burnable'
  | 'food'
  | 'plastic'
  | 'nonburnable'
  | 'pet'
  | 'glass'
  | 'garden'
  | 'hazardous'
  | 'appliance'
  | 'paper'
  | 'aluminum'
  | 'steel'
  | 'metal'

export interface Rule {
  kind: TrashKind
  weekdays: number[] // 0 = Sunday … 6 = Saturday
  nth?: number[] // only the Nth weekday of the month (1–5)
  /** Neighbourhood group collection (集団資源回収), not the city truck. */
  group?: boolean
}

export const TRASH = {
  calendarFile: '26-27kita', // name of the city PDF these rules came from
  validFrom: '2026-10-01',
  validTo: '2027-09-30',
  collectBy: '8:30',
  rules: [
    { kind: 'burnable', weekdays: [2, 5] },
    { kind: 'food', weekdays: [2, 5] },
    { kind: 'plastic', weekdays: [3] },
    { kind: 'nonburnable', weekdays: [4] },
    { kind: 'pet', weekdays: [4] },
    { kind: 'glass', weekdays: [3], nth: [2, 4] },
    { kind: 'garden', weekdays: [1], nth: [1, 3, 5] },
    { kind: 'hazardous', weekdays: [1], nth: [2, 4] },
    { kind: 'appliance', weekdays: [1], nth: [2, 4] },
    { kind: 'paper', weekdays: [6], group: true },
    { kind: 'aluminum', weekdays: [6], group: true },
    { kind: 'steel', weekdays: [6], group: true },
    { kind: 'metal', weekdays: [6], group: true },
  ] as Rule[],
  /** Days the city truck does not come (national holidays are normal collection days). */
  noCollection: ['2026-12-31', '2027-01-01'],
}

/** Colours match the city calendar's labels. */
export const KIND_COLOR: Record<TrashKind, string> = {
  burnable: '#e11d48',
  food: '#2563eb',
  plastic: '#16a34a',
  nonburnable: '#0d9488',
  pet: '#f97316',
  glass: '#9333ea',
  garden: '#0ea5e9',
  hazardous: '#db2777',
  appliance: '#78716c',
  paper: '#a16207',
  aluminum: '#64748b',
  steel: '#475569',
  metal: '#334155',
}

/** A calendar date in Japan, independent of the device's time zone. */
export interface JDate {
  y: number
  m: number // 1–12
  d: number
}

export const jdateOf = (ms: number): JDate => {
  const x = new Date(ms + 9 * 3600e3)
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }
}
export const iso = (j: JDate) => `${j.y}-${String(j.m).padStart(2, '0')}-${String(j.d).padStart(2, '0')}`
export const addDays = (j: JDate, n: number): JDate => {
  const x = new Date(Date.UTC(j.y, j.m - 1, j.d + n))
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }
}
export const weekday = (j: JDate) => new Date(Date.UTC(j.y, j.m - 1, j.d)).getUTCDay()

export function collectionsOn(j: JDate, schedule = TRASH): TrashKind[] {
  const wd = weekday(j)
  const nth = Math.ceil(j.d / 7)
  const closed = schedule.noCollection.includes(iso(j))
  return schedule.rules
    .filter((r) => r.weekdays.includes(wd) && (!r.nth || r.nth.includes(nth)) && (r.group || !closed))
    .map((r) => r.kind)
}

export type CalendarStatus = 'ok' | 'endingSoon' | 'expired'

/** Remind from September 1 of the calendar's final year; after the end date, rules may be out of date. */
export function calendarStatus(j: JDate, schedule = TRASH): CalendarStatus {
  const today = iso(j)
  if (today > schedule.validTo) return 'expired'
  if (today >= `${schedule.validTo.slice(0, 4)}-09-01`) return 'endingSoon'
  return 'ok'
}
