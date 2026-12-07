export interface Place {
  id: string
  name: string
  admin?: string
  country?: string
  countryCode: string // ISO 3166-1 alpha-2, upper case
  lat: number
  lon: number
  timezone: string
  isHome?: boolean
}

export const HOME: Place = {
  id: 'home-zushi',
  name: 'Zushi',
  admin: 'Kanagawa',
  country: 'Japan',
  countryCode: 'JP',
  lat: 35.2956,
  lon: 139.5803,
  timezone: 'Asia/Tokyo',
  isHome: true,
}

export const isJapan = (p: Place) => p.countryCode === 'JP'
export const isUS = (p: Place) => p.countryCode === 'US'

interface GeoResult {
  id: number
  name: string
  latitude: number
  longitude: number
  country_code?: string
  country?: string
  admin1?: string
  timezone?: string
}

/** City search via Open-Meteo geocoding (free, no key). */
export async function searchPlaces(query: string, lang: string): Promise<Place[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=${lang}&format=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`geocoding ${res.status}`)
  const json = (await res.json()) as { results?: GeoResult[] }
  return (json.results ?? []).map((r) => ({
    id: `geo-${r.id}`,
    name: r.name,
    admin: r.admin1,
    country: r.country,
    countryCode: (r.country_code ?? '').toUpperCase(),
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone ?? 'UTC',
  }))
}

/** Current position, labelled by the nearest geocoded name when possible. */
export function currentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      reject,
      { timeout: 10000, maximumAge: 10 * 60 * 1000 },
    )
  })
}
