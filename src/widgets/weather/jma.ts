// JMA high-resolution precipitation nowcast (高解像度降水ナウキャスト).
// No official API: these are the public JSON and tile files behind jma.go.jp/bosai.
// Shared by the browser app and the scheduled scoring script, so no DOM code here.

export const JMA_BASE = 'https://www.jma.go.jp/bosai/jmatile/data/nowc'
export const NOWCAST_ZOOM = 10

export interface TargetTime {
  basetime: string // yyyyMMddHHmmss, UTC
  validtime: string
  elements: string[]
}

/** JMA's rain-rate colour scale (mm/h) with the representative value used for each band. */
export const JMA_SCALE: { rgb: [number, number, number]; mmh: number; band: string }[] = [
  { rgb: [242, 242, 255], mmh: 0.5, band: '<1' },
  { rgb: [160, 210, 255], mmh: 3, band: '1–5' },
  { rgb: [33, 140, 255], mmh: 7.5, band: '5–10' },
  { rgb: [0, 65, 255], mmh: 15, band: '10–20' },
  { rgb: [250, 245, 0], mmh: 25, band: '20–30' },
  { rgb: [255, 153, 0], mmh: 40, band: '30–50' },
  { rgb: [255, 40, 0], mmh: 65, band: '50–80' },
  { rgb: [180, 0, 104], mmh: 90, band: '80+' },
]

/** Rain rate for one RGBA pixel; 0 for transparent or unrecognised colours. */
export function mmhFromPixel(r: number, g: number, b: number, a: number): number {
  if (a < 40) return 0
  let best = 0
  let bestD = Infinity
  for (const s of JMA_SCALE) {
    const d = (s.rgb[0] - r) ** 2 + (s.rgb[1] - g) ** 2 + (s.rgb[2] - b) ** 2
    if (d < bestD) [bestD, best] = [d, s.mmh]
  }
  return bestD < 60 ** 2 ? best : 0
}

export function parseJmaTime(s: string): number {
  return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12), +s.slice(12, 14))
}

/** Slippy-map tile and pixel position for a coordinate. */
export function tilePixel(lat: number, lon: number, z: number) {
  const n = 2 ** z
  const x = ((lon + 180) / 360) * n
  const latR = (lat * Math.PI) / 180
  const y = ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n
  return { tx: Math.floor(x), ty: Math.floor(y), px: Math.floor((x % 1) * 256), py: Math.floor((y % 1) * 256) }
}

export const tileUrl = (t: Pick<TargetTime, 'basetime' | 'validtime'>, z: number | string, x: number | string, y: number | string) =>
  `${JMA_BASE}/${t.basetime}/none/${t.validtime}/surf/hrpns/${z}/${x}/${y}.png`

/** Past hour of radar analyses (N1) followed by the next hour of forecasts (N2), oldest first. */
export async function fetchTargetTimes(signal?: AbortSignal): Promise<{ past: TargetTime[]; future: TargetTime[] }> {
  const [n1, n2] = await Promise.all(
    ['N1', 'N2'].map(async (n) => {
      const res = await fetch(`${JMA_BASE}/targetTimes_${n}.json`, { signal })
      if (!res.ok) throw new Error(`JMA nowcast ${res.status}`)
      return (await res.json()) as TargetTime[]
    }),
  )
  const byValid = (a: TargetTime, b: TargetTime) => a.validtime.localeCompare(b.validtime)
  const past = n1.filter((t) => t.elements.includes('hrpns')).sort(byValid).slice(-12)
  const latestBase = n2.map((t) => t.basetime).sort().at(-1)
  const future = n2.filter((t) => t.basetime === latestBase && t.elements.includes('hrpns')).sort(byValid)
  return { past, future }
}

/** Mean rain rate over the 3×3 pixels around a point (about 375 m across at zoom 10). */
export function sampleArea(data: Uint8ClampedArray | Uint8Array, width: number, px: number, py: number): number {
  let sum = 0
  let n = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = Math.min(255, Math.max(0, px + dx))
      const y = Math.min(255, Math.max(0, py + dy))
      const i = (y * width + x) * 4
      sum += mmhFromPixel(data[i], data[i + 1], data[i + 2], data[i + 3])
      n++
    }
  }
  return sum / n
}
