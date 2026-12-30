// Data collector for the Zushi accuracy scoreboard (run twice a day by .github/workflows/collect.yml).
// Usage: npx tsx scripts/collect.ts <data-dir>
// Everything comes from public archives, so a skipped run costs nothing: the next one fills in the gap.
// Writes into <data-dir> (the `data` branch):
//   obs/YYYY-MM.json     what happened each hour (mean of two nearby JMA stations)
//   gust/YYYY-MM.json    peak gust per day (km/h, the windier station), JST dates
//   fc/YYYY-MM.json      what each model had forecast for that hour a day earlier: [rain, temperature, gust]
//   scores.json          the scoreboard the dashboard reads
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOME } from '../src/lib/location'
import { modelsFor } from '../src/widgets/weather/models'
import { fetchGusts, fetchHourly, fetchPastForecasts, hourKey } from './archive'
import { jstDate, jstDayStart, score, type ModelHour, type Obs } from './score'

const dir = process.argv[2]
if (!dir) throw new Error('usage: collect.ts <data-dir>')

const MODELS = modelsFor(HOME)
const H = 3600e3
const DAY = 24 * H
/** How far back the record goes; older gaps are filled on the first run. */
const HISTORY_DAYS = 365
/**
 * Scores (and so the forecast's weights) use the last 90 days, so summer doesn't steer winter.
 * Tested on 2026: 30 to 180 days made almost no difference, so this favours a steady ranking.
 */
const SCORE_DAYS = 90
/** Recent days are fetched again in case a source revised or completed them. */
const RECHECK_DAYS = 3
/** Observations normally appear the next morning; no new day for this long means something is wrong. */
const MAX_STALE_DAYS = 5

type Month<T> = Record<string, T>
const path = (kind: string, month: string) => join(dir, kind, `${month}.json`)
const read = <T>(kind: string, month: string): Month<T> =>
  existsSync(path(kind, month)) ? (JSON.parse(readFileSync(path(kind, month), 'utf8')) as Month<T>) : {}
function merge<T>(kind: string, entries: Month<T>) {
  const byMonth: Record<string, Month<T>> = {}
  for (const [k, v] of Object.entries(entries)) (byMonth[k.slice(0, 7)] ??= {})[k] = v
  for (const [month, add] of Object.entries(byMonth)) {
    const all = { ...read<T>(kind, month), ...add }
    mkdirSync(join(dir, kind), { recursive: true })
    writeFileSync(path(kind, month), JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)))))
  }
}
function readAll<T>(kind: string): Month<T> {
  const d = join(dir, kind)
  return Object.assign({}, ...(existsSync(d) ? readdirSync(d) : []).map((f) => read<T>(kind, f.slice(0, 7)))) as Month<T>
}

const mean = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null
}

/** Keys of a Japan day's 24 hours, by the end of each hour. */
const dayHours = (date: string) => Array.from({ length: 24 }, (_, i) => hourKey(jstDayStart(date) + (i + 1) * H))

async function main() {
  const now = Date.now()
  const today = jstDate(now)
  const start = jstDayStart(today)
  const days = Array.from({ length: HISTORY_DAYS }, (_, i) => jstDate(start - (HISTORY_DAYS - i) * DAY + H))

  // 1. What happened. A day counts as recorded when its peak gust and all 24 hours are there.
  const gustDays = readAll<number | null>('gust')
  const obsHours = readAll<Obs>('obs')
  const recorded = (d: string) => d in gustDays && dayHours(d).every((h) => h in obsHours)
  const recent = new Set(days.slice(-RECHECK_DAYS))
  const wanted = days.filter((d) => !recorded(d) || recent.has(d))
  console.log(`${wanted.length} day(s) to fetch`)
  for (const month of [...new Set(wanted.map((d) => d.slice(0, 7)))]) {
    const gusts = await fetchGusts(month)
    const obs: Month<Obs> = {}
    const gust: Month<number | null> = {}
    for (const date of wanted.filter((d) => d.startsWith(month))) {
      const stations = await fetchHourly(date)
      if (!stations) {
        console.log(`${date}: not published yet`)
        continue
      }
      dayHours(date).forEach((h, i) => {
        obs[h] = {
          precip: mean(stations.map((s) => s[i].precip)),
          temp: mean(stations.map((s) => s[i].temp)),
        }
      })
      const peaks = gusts.map((g) => g?.[Number(date.slice(8))]).filter((x): x is number => x != null)
      gust[date] = peaks.length ? Math.max(...peaks) : null
      await new Promise((r) => setTimeout(r, 1000)) // be gentle with JMA's site
    }
    merge('obs', obs)
    merge('gust', gust)
    if (Object.keys(gust).length) console.log(`${month}: ${Object.keys(gust).length} day(s) recorded`)
  }

  // 2. What was forecast for those hours.
  const obs = readAll<Obs>('obs')
  const hours = Object.keys(obs).sort()
  const newest = hours.at(-1)
  if (!newest || now - Date.parse(newest) > MAX_STALE_DAYS * DAY) throw new Error(`no new observations since ${newest}`)
  const have = readAll<Record<string, ModelHour>>('fc')
  const recheckFrom = Date.parse(newest) - RECHECK_DAYS * DAY
  const need = hours.filter((h) => !(h in have) || Date.parse(h) > recheckFrom)
  if (need.length) {
    const got = await fetchPastForecasts(HOME, MODELS, need[0].slice(0, 10), newest.slice(0, 10))
    const wantedHours = new Set(need)
    const keep = Object.fromEntries(Object.entries(got).filter(([h]) => wantedHours.has(h)))
    if (!Object.values(keep).some((f) => Object.values(f).some(([p]) => p != null))) throw new Error('forecast archive returned no values')
    merge('fc', keep)
    console.log(`${Object.keys(keep).length} forecast hour(s) saved`)
  }

  // 3. Score.
  const scores = score(obs, readAll<number | null>('gust'), readAll<Record<string, ModelHour>>('fc'), MODELS, now, SCORE_DAYS)
  writeFileSync(join(dir, 'scores.json'), JSON.stringify(scores))
  console.log(`scores: ${scores.daysCollected} days, ${scores.hoursScored} hours scored`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
