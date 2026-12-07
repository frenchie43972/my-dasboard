// Hourly data collector for the Zushi accuracy scoreboard (run by .github/workflows/collect.yml).
// Usage: npx tsx scripts/collect.ts <data-dir>
// Writes into <data-dir> (the `data` branch):
//   obs/YYYY-MM.json     observed hours (radar at Zushi + nearby JMA stations)
//   gust/YYYY-MM.json    observed daily peak gust (km/h), JST dates
//   fc/YYYY-MM-DD.json   model forecasts, one issue every 3 hours
//   scores.json          the scoreboard the dashboard reads
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { HOME } from '../src/lib/location'
import { fetchTargetTimes, NOWCAST_ZOOM, parseJmaTime, sampleArea, tilePixel, tileUrl } from '../src/widgets/weather/jma'
import { modelsFor } from '../src/widgets/weather/models'
import { jstDate, score, type FcIssue, type Obs } from './score'

const dir = process.argv[2]
if (!dir) throw new Error('usage: collect.ts <data-dir>')

// Nearest JMA AMeDAS stations to Zushi: Tsujido (12 km) and Miura (14 km).
const STATIONS = ['46141', '46211']
const MODELS = modelsFor(HOME)
const H = 3600e3
const KEEP_FC_DAYS = 35

const readJson = <T>(path: string, fallback: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback)
const writeJson = (path: string, data: unknown) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify(data))
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': 'personal-dashboard-collector' } })
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  return (await res.json()) as T
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Radar rain at Zushi averaged over the frames in (end − 1 h, end]. */
async function radarHour(end: number): Promise<number | null> {
  const { past } = await fetchTargetTimes()
  const { tx, ty, px, py } = tilePixel(HOME.lat, HOME.lon, NOWCAST_ZOOM)
  const frames = past.filter((f) => {
    const t = parseJmaTime(f.validtime)
    return t > end - H && t <= end
  })
  if (frames.length < 6) return null
  const vals = await Promise.all(
    frames.map(async (f) => {
      const res = await fetch(tileUrl(f, NOWCAST_ZOOM, tx, ty))
      if (res.status === 404) return 0
      if (!res.ok) throw new Error(`tile ${res.status}`)
      const png = PNG.sync.read(Buffer.from(await res.arrayBuffer()))
      return sampleArea(png.data, png.width, px, py)
    }),
  )
  return mean(vals)
}

type AmedasEntry = Record<string, [number | null, number] | unknown>

/** JST yyyymmddHHMMss key and the 3-hour block file holding it. */
function amedasKey(ms: number) {
  const d = new Date(ms + 9 * H)
  const p = (n: number) => String(n).padStart(2, '0')
  const date = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`
  const block = p(Math.floor(d.getUTCHours() / 3) * 3)
  return { key: `${date}${p(d.getUTCHours())}0000`, file: `${date}_${block}`, date: jstDate(ms) }
}

const val = (e: AmedasEntry | undefined, k: string) => {
  const v = e?.[k] as [number | null, number] | undefined
  return Array.isArray(v) && v[0] != null ? v[0] : null
}

async function stations(end: number) {
  const { key, file } = amedasKey(end)
  const results = await Promise.all(
    STATIONS.map((s) =>
      getJson<Record<string, AmedasEntry>>(`https://www.jma.go.jp/bosai/amedas/data/point/${s}/${file}.json`).catch(() => null),
    ),
  )
  const at = results.map((r) => r?.[key])
  const ms = (x: number | null) => (x == null ? null : x * 3.6)
  // Running daily peak gust (m/s → km/h) per JST date, from every entry we can see.
  const gustByDate: Record<string, number> = {}
  for (const r of results) {
    for (const [k, e] of Object.entries(r ?? {})) {
      if (k.endsWith('000000')) continue // 00:00 belongs to the previous day's statistics
      const g = val(e, 'gust')
      if (g == null) continue
      const date = `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`
      gustByDate[date] = Math.max(gustByDate[date] ?? 0, g * 3.6)
    }
  }
  return {
    precip: mean(at.map((e) => val(e, 'precipitation1h')).filter((x): x is number => x != null)),
    temp: mean(at.map((e) => val(e, 'temp')).filter((x): x is number => x != null)),
    wind: ms(mean(at.map((e) => val(e, 'wind')).filter((x): x is number => x != null))),
    gustByDate,
  }
}

interface OMHourly {
  hourly: Record<string, (number | null)[]> & { time: number[] }
}

async function forecastIssue(): Promise<FcIssue> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${HOME.lat}&longitude=${HOME.lon}` +
    `&hourly=precipitation,temperature_2m,wind_gusts_10m&models=${MODELS.join(',')}` +
    `&forecast_hours=48&timeformat=unixtime&wind_speed_unit=kmh`
  const j = await getJson<OMHourly>(url)
  const models: FcIssue['models'] = {}
  for (const m of MODELS) {
    models[m] = {
      p: j.hourly[`precipitation_${m}`] ?? [],
      t: j.hourly[`temperature_2m_${m}`] ?? [],
      g: j.hourly[`wind_gusts_10m_${m}`] ?? [],
    }
  }
  return { times: j.hourly.time, models }
}

async function main() {
  const now = Date.now()
  const end = Math.floor(now / H) * H // the hour that just finished
  const endIso = new Date(end).toISOString().replace('.000Z', 'Z')
  const month = endIso.slice(0, 7)
  const log: string[] = []

  // 1. Observations for the hour that just ended.
  const obsPath = join(dir, 'obs', `${month}.json`)
  const obs = readJson<Record<string, Obs>>(obsPath, {})
  const [radar, st] = await Promise.all([
    radarHour(end).catch((e) => (log.push(`radar failed: ${e}`), null)),
    stations(end).catch((e) => (log.push(`stations failed: ${e}`), null)),
  ])
  obs[endIso] = { radar, precip: st?.precip ?? null, temp: st?.temp ?? null, wind: st?.wind ?? null }
  writeJson(obsPath, obs)
  log.push(`obs ${endIso}: ${JSON.stringify(obs[endIso])}`)

  if (st) {
    for (const [date, g] of Object.entries(st.gustByDate)) {
      const path = join(dir, 'gust', `${date.slice(0, 7)}.json`)
      const gust = readJson<Record<string, number>>(path, {})
      gust[date] = Math.max(gust[date] ?? 0, g)
      writeJson(path, gust)
    }
  }

  // 2. A forecast issue every 3 hours.
  const fcPath = join(dir, 'fc', `${endIso.slice(0, 10)}.json`)
  const today = readJson<Record<string, FcIssue>>(fcPath, {})
  if (new Date(end).getUTCHours() % 3 === 0 || Object.keys(today).length === 0) {
    try {
      today[endIso] = await forecastIssue()
      writeJson(fcPath, today)
      log.push(`forecast issue ${endIso} saved`)
    } catch (e) {
      log.push(`forecast failed: ${e}`)
    }
  }

  // 3. Prune old forecasts, then score everything we have.
  const fcDir = join(dir, 'fc')
  const cutoff = new Date(now - KEEP_FC_DAYS * 24 * H).toISOString().slice(0, 10)
  const issues: Record<string, FcIssue> = {}
  for (const f of existsSync(fcDir) ? readdirSync(fcDir) : []) {
    if (f.slice(0, 10) < cutoff) rmSync(join(fcDir, f))
    else Object.assign(issues, readJson<Record<string, FcIssue>>(join(fcDir, f), {}))
  }
  const allObs: Record<string, Obs> = {}
  const obsDir = join(dir, 'obs')
  for (const f of readdirSync(obsDir)) Object.assign(allObs, readJson<Record<string, Obs>>(join(obsDir, f), {}))
  const allGust: Record<string, number> = {}
  const gustDir = join(dir, 'gust')
  for (const f of existsSync(gustDir) ? readdirSync(gustDir) : []) Object.assign(allGust, readJson(join(gustDir, f), {}))

  const scores = score(allObs, allGust, issues, MODELS, now)
  writeJson(join(dir, 'scores.json'), scores)
  log.push(`scores: ${scores.daysCollected} days, ${scores.hoursScored} hours scored`)
  console.log(log.join('\n'))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
