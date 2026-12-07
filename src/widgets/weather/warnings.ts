import { isUS, type Place } from '../../lib/location'
import type { Warning } from './types'

// JMA warnings for Zushi: Kanagawa prefecture file, Zushi city area code.
const JMA_PREF = '140000'
const JMA_CITY = '1420800'

/** JMA warning codes. Names come from i18n (`warning.jma.<code>`). */
export const JMA_EMERGENCY = new Set(['32', '33', '35', '36', '37', '38'])
export const JMA_WARNING = new Set(['02', '03', '04', '05', '06', '07', '08'])

interface JmaWarningFile {
  reportDatetime: string
  areaTypes: { areas: { code: string; warnings?: { code: string; status: string }[] }[] }[]
}

const INACTIVE = new Set(['解除', '発表警報・注意報はなし'])

async function fetchJma(signal: AbortSignal): Promise<Warning[]> {
  const res = await fetch(`https://www.jma.go.jp/bosai/warning/data/warning/${JMA_PREF}.json`, { signal })
  if (!res.ok) throw new Error(`JMA warnings ${res.status}`)
  const json = (await res.json()) as JmaWarningFile
  const city = json.areaTypes.flatMap((t) => t.areas).find((a) => a.code === JMA_CITY)
  return (city?.warnings ?? [])
    .filter((w) => w.code && !INACTIVE.has(w.status))
    .map((w) => ({
      code: w.code,
      level: JMA_EMERGENCY.has(w.code) ? 'emergency' : JMA_WARNING.has(w.code) ? 'warning' : 'advisory',
      title: '', // localised in the UI from the code
      source: 'JMA' as const,
    }))
}

interface NwsAlerts {
  features: { properties: { event: string; headline?: string; severity?: string; ends?: string; expires?: string } }[]
}

async function fetchNws(place: Place, signal: AbortSignal): Promise<Warning[]> {
  const res = await fetch(`https://api.weather.gov/alerts/active?point=${place.lat.toFixed(4)},${place.lon.toFixed(4)}`, {
    signal,
    headers: { Accept: 'application/geo+json' },
  })
  if (!res.ok) throw new Error(`NWS alerts ${res.status}`)
  const json = (await res.json()) as NwsAlerts
  return json.features.map(({ properties: p }) => {
    const until = p.ends ?? p.expires
    return {
      code: p.event,
      level: p.severity === 'Extreme' ? 'emergency' : p.severity === 'Severe' ? 'warning' : 'advisory',
      title: p.event,
      detail: p.headline,
      until: until ? Date.parse(until) : undefined,
      source: 'NWS' as const,
    }
  })
}

/** Official warnings where we have a source: JMA for Zushi, NWS for the US. Null means "no source here". */
export async function fetchWarnings(place: Place, signal: AbortSignal): Promise<Warning[] | null> {
  if (place.isHome) return fetchJma(signal)
  if (isUS(place)) return fetchNws(place, signal)
  return null
}
