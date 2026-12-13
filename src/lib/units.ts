// All data is stored in metric (°C, km/h, mm). Convert only when displaying.
// Metric wind is shown in m/s, as the Japan Meteorological Agency and Japanese forecasts do.
export type Units = 'us' | 'metric'

export const cToF = (c: number) => (c * 9) / 5 + 32
export const kmhToMph = (k: number) => k * 0.621371
export const kmhToMs = (k: number) => k / 3.6
export const mmToIn = (mm: number) => mm / 25.4

export function temp(c: number | null | undefined, units: Units, withUnit = true): string {
  if (c == null || Number.isNaN(c)) return '–'
  const v = units === 'us' ? cToF(c) : c
  return `${Math.round(v)}°${withUnit ? (units === 'us' ? 'F' : 'C') : ''}`
}

export function speed(kmh: number | null | undefined, units: Units, withUnit = true): string {
  if (kmh == null || Number.isNaN(kmh)) return '–'
  const v = units === 'us' ? kmhToMph(kmh) : kmhToMs(kmh)
  return `${Math.round(v)}${withUnit ? ` ${speedUnit(units)}` : ''}`
}

export const speedUnit = (units: Units) => (units === 'us' ? 'mph' : 'm/s')

export function precip(mm: number | null | undefined, units: Units, withUnit = true): string {
  if (mm == null || Number.isNaN(mm)) return '–'
  if (units === 'us') {
    const v = mmToIn(mm)
    const s = v === 0 ? '0' : v < 0.01 ? '<0.01' : v.toFixed(2)
    return `${s}${withUnit ? ' in' : ''}`
  }
  const s = mm === 0 ? '0' : mm < 0.1 ? '<0.1' : mm < 10 ? mm.toFixed(1) : Math.round(mm).toString()
  return `${s}${withUnit ? ' mm' : ''}`
}

export function rate(mmh: number | null | undefined, units: Units): string {
  if (mmh == null) return '–'
  return units === 'us' ? `${mmToIn(mmh).toFixed(2)} in/h` : `${mmh < 10 ? mmh.toFixed(1) : Math.round(mmh)} mm/h`
}
