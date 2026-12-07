import { isJapan, type Place } from '../../lib/location'
import { fetchTargetTimes, NOWCAST_ZOOM, parseJmaTime, sampleArea, tilePixel, tileUrl, type TargetTime } from './jma'
import type { NowPoint } from './types'

export interface Nowcast {
  points: NowPoint[] // radar, 5-minute steps, past hour + next hour
  frames: TargetTime[] // for the radar map animation
  fetchedAt: number
}

async function sampleTile(url: string, px: number, py: number, signal: AbortSignal): Promise<number> {
  const res = await fetch(url, { signal })
  if (res.status === 404) return 0 // JMA omits tiles with no rain at all.
  if (!res.ok) throw new Error(`JMA tile ${res.status}`)
  const bmp = await createImageBitmap(await res.blob())
  const canvas = new OffscreenCanvas(bmp.width, bmp.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2d context')
  ctx.drawImage(bmp, 0, 0)
  const { data, width } = ctx.getImageData(0, 0, bmp.width, bmp.height)
  return sampleArea(data, width, px, py)
}

/** Radar-based rain for the point, Japan only. Returns null elsewhere. */
export async function fetchNowcast(place: Place, signal: AbortSignal): Promise<Nowcast | null> {
  if (!isJapan(place)) return null
  const { past, future } = await fetchTargetTimes(signal)
  const { tx, ty, px, py } = tilePixel(place.lat, place.lon, NOWCAST_ZOOM)
  const frames = [...past, ...future]
  const values = await Promise.all(frames.map((f) => sampleTile(tileUrl(f, NOWCAST_ZOOM, tx, ty), px, py, signal)))
  return {
    points: frames.map((f, i) => ({
      t: parseJmaTime(f.validtime),
      mmh: values[i],
      source: 'radar',
      observed: f.basetime === f.validtime,
    })),
    frames,
    fetchedAt: Date.now(),
  }
}
