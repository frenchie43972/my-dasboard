// Readers for the two public archives the accuracy scoreboard is built from.
// - What happened: JMA's past-weather pages (HTML tables, no API) for the two stations nearest Zushi.
// - What was forecast: Open-Meteo's previous-runs archive, each hour as predicted about a day earlier.
// Parsing is strict on purpose: if JMA changes its pages, the collector must stop, not save bad numbers.
import type { ModelHour, Obs } from './score'

const H = 3600e3

/** Nearest JMA stations with rain, temperature and wind: Tsujido (12 km) and Miura (14 km). */
export const STATIONS = [
  { name: 'Tsujido', block: '1443' },
  { name: 'Miura', block: '0392' },
]
const PREFECTURE = '46' // Kanagawa

export class PageChanged extends Error {}

/**
 * One table cell as a number. Null for no data.
 * JMA marks: ")" slightly incomplete (usable), "]" too incomplete to use, "×" missing, "///" not measured, "--" none fell.
 */
export function cell(raw: string): number | null {
  const s = raw.trim()
  if (s === '--') return 0
  if (s === '' || s === '×' || s === '#' || s.startsWith('/') || s.endsWith(']')) return null
  const n = Number(s.replace(/\s*\)$/, ''))
  if (Number.isNaN(n)) throw new PageChanged(`unexpected value "${s}"`)
  return n
}

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()

function table(html: string, header: RegExp, columns: number): string[][] | null {
  // JMA answers with this sentence when the day has not been published yet.
  if (html.includes('閲覧可能な日')) return null
  const t = /id=["']tablefix1["'][^>]*>([\s\S]*?)<\/table>/.exec(html)?.[1]
  if (!t) throw new PageChanged('table not found')
  if (!header.test(text(t.split('<td')[0]).replace(/\s+/g, ''))) throw new PageChanged('table headings changed')
  const rows = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1])))
    .filter((r) => r.length)
  if (!rows.length || rows.some((r) => r.length !== columns)) throw new PageChanged('table columns changed')
  return rows
}

const within = (v: number | null, lo: number, hi: number, what: string) => {
  if (v != null && (v < lo || v > hi)) throw new PageChanged(`${what} out of range: ${v}`)
  return v
}

/** 24 rows for the hours ending 01:00–24:00 Japan time, or null if the day isn't published yet. */
export function parseHourly(html: string): Obs[] | null {
  const rows = table(html, /^時降水量\(mm\)気温\(℃\)露点温度\(℃\)蒸気圧\(hPa\)湿度\(％\)風速・風向.*平均風速\(m\/s\)/, 11)
  if (!rows) return null
  if (rows.length !== 24 || rows.some((r, i) => Number(r[0]) !== i + 1)) throw new PageChanged('expected 24 hours')
  return rows.map((r) => ({
    precip: within(cell(r[1]), 0, 200, 'rain'),
    temp: within(cell(r[2]), -25, 45, 'temperature'),
  }))
}

/** Peak gust in km/h by day of the month. */
export function parseDailyGust(html: string): Record<number, number | null> | null {
  const rows = table(html, /^日降水量気温湿度風向・風速.*最大瞬間/, 18)
  if (!rows) return null
  return Object.fromEntries(
    rows.map((r) => {
      const ms = within(cell(r[12]), 0, 100, 'gust')
      return [Number(r[0]), ms == null ? null : Math.round(ms * 36) / 10]
    }),
  )
}

async function getText(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'personal-dashboard-collector' }, signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`${url} → ${res.status}`)
      return await res.text()
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((r) => setTimeout(r, attempt * 5000))
    }
  }
}

const page = (kind: 'hourly' | 'daily', block: string, date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return (
    `https://www.data.jma.go.jp/stats/etrn/view/${kind}_a1.php?prec_no=${PREFECTURE}&block_no=${block}` +
    `&year=${y}&month=${m}&day=${kind === 'hourly' ? d : ''}&view=`
  )
}

/** One entry per station, in STATIONS order; null if the day isn't published yet. */
export async function fetchHourly(date: string): Promise<Obs[][] | null> {
  const days = await Promise.all(STATIONS.map(async (s) => parseHourly(await getText(page('hourly', s.block, date)))))
  return days.every((d) => d != null) ? (days as Obs[][]) : null
}

/** Daily peak gusts for a whole month, one entry per station. */
export async function fetchGusts(month: string): Promise<(Record<number, number | null> | null)[]> {
  return Promise.all(STATIONS.map(async (s) => parseDailyGust(await getText(page('daily', s.block, `${month}-01`)))))
}

/** Every hour from `from` up to `to` (YYYY-MM-DD, UTC days, inclusive) as each model saw it a day ahead. */
export async function fetchPastForecasts(
  place: { lat: number; lon: number },
  models: string[],
  from: string,
  to: string,
): Promise<Record<string, Record<string, ModelHour>>> {
  const j = JSON.parse(
    await getText(
      `https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
        `&hourly=precipitation_previous_day1,temperature_2m_previous_day1,wind_gusts_10m_previous_day1` +
        `&models=${models.join(',')}&start_date=${from}&end_date=${to}&timeformat=unixtime&wind_speed_unit=kmh`,
    ),
  ) as { hourly: Record<string, (number | null)[]> & { time: number[] } }
  const out: Record<string, Record<string, ModelHour>> = {}
  j.hourly.time.forEach((t, i) => {
    out[hourKey(t * 1000)] = Object.fromEntries(
      models.map((m) => {
        const v = (name: string) => j.hourly[`${name}_previous_day1_${m}`]?.[i] ?? null
        return [m, [v('precipitation'), v('temperature_2m'), v('wind_gusts_10m')]]
      }),
    )
  })
  return out
}

/** Key for an hour, by its end time in UTC: 2026-12-07T06:00:00Z */
export const hourKey = (ms: number) => new Date(Math.round(ms / H) * H).toISOString().replace('.000Z', 'Z')
