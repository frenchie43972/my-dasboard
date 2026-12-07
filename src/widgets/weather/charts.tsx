import { useTranslation } from 'react-i18next'
import { fmtHour, fmtTime, fmtWeekday, hourIn, sameDay } from '../../lib/format'
import { useSettings } from '../../lib/settings'
import { useNow } from '../../lib/useNow'
import { precip, rate, speed, temp } from '../../lib/units'
import { gustLevel, hourIsWet, WET_MMH } from './outlook'
import type { DayPoint, HourPoint, NowPoint } from './types'
import { ConfidenceDot, GUST_COLORS, WeatherIcon, WindArrow } from './ui'

/** Bar height for a rain rate: log-ish so drizzle is visible and downpours don't clip. */
const barH = (mmh: number) => (mmh <= 0 ? 0 : Math.min(1, Math.log10(1 + mmh) / Math.log10(51)))

const rainColor = (mmh: number) =>
  mmh >= 30 ? '#ef4444' : mmh >= 10 ? '#f59e0b' : mmh >= 3 ? '#2563eb' : mmh >= 1 ? '#3b82f6' : '#7dd3fc'

export function NowChart({ radar, model, tz }: { radar: NowPoint[]; model: NowPoint[]; tz: string }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const now = useNow()
  const start = now - 60 * 60e3
  const end = now + 120 * 60e3
  const lastRadar = radar.at(-1)?.t ?? now
  const pts = [
    ...radar.map((p) => ({ ...p, dur: 5 * 60e3 })),
    ...model.filter((p) => p.t >= lastRadar + 5 * 60e3 - 1 && p.t < end).map((p) => ({ ...p, dur: 15 * 60e3 })),
  ].filter((p) => p.t + p.dur > start && p.t < end)
  const W = 600
  const H = 140
  const x = (ms: number) => ((ms - start) / (end - start)) * W
  const anyRain = pts.some((p) => p.t >= now - 5 * 60e3 && p.mmh >= WET_MMH)
  const peak = pts.filter((p) => p.t >= now - 5 * 60e3).reduce((m, p) => Math.max(m, p.mmh), 0)
  const ticks = [start, now, now + 60 * 60e3, end]

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{anyRain ? `${t('forecast.rain')}: ${rate(peak, settings.units)} max` : t('forecast.noRain')}</p>
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full" role="img" aria-label={t('views.now')}>
        <rect x={0} y={0} width={x(now)} height={H} className="fill-slate-500/10" />
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={0} x2={W} y1={H - g * H} y2={H - g * H} className="stroke-slate-500/15" />
        ))}
        {pts.map((p, i) => {
          const h = barH(p.mmh) * H
          return (
            <rect
              key={i}
              x={x(p.t) + 0.5}
              y={H - h}
              width={Math.max(1, x(p.t + p.dur) - x(p.t) - 1)}
              height={h}
              rx={1.5}
              fill={rainColor(p.mmh)}
              opacity={p.observed ? 0.55 : p.source === 'model' ? 0.75 : 1}
            >
              <title>{`${fmtTime(p.t, tz, settings.lang)} · ${rate(p.mmh, settings.units)}`}</title>
            </rect>
          )
        })}
        <line x1={x(now)} x2={x(now)} y1={0} y2={H} className="stroke-slate-900 dark:stroke-white" strokeWidth={1.5} strokeDasharray="3 3" />
        {ticks.map((tk, i) => (
          <text key={i} x={x(tk)} y={H + 16} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} className="fill-current text-[11px] opacity-70">
            {i === 1 ? t('outlook.now') : fmtTime(tk, tz, settings.lang)}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-75">
        {radar.length > 0 ? (
          <>
            <span>{t('forecast.radarSource')}</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-sky-400/55" />{t('forecast.observed')}</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-sky-400" />{t('forecast.forecast')}</span>
          </>
        ) : (
          <span>{t('forecast.modelSource')}</span>
        )}
      </div>
    </div>
  )
}

export function HourlyStrip({ hours, tz }: { hours: HourPoint[]; tz: string }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const u = settings.units
  const temps = hours.map((h) => h.temp ?? 0)
  const lo = Math.min(...temps)
  const hi = Math.max(...temps)
  const COL = 56
  const LINE_H = 40
  const y = (v: number) => (hi === lo ? LINE_H / 2 : LINE_H - ((v - lo) / (hi - lo)) * (LINE_H - 8) - 4)
  const maxMm = Math.max(2, ...hours.map((h) => h.precip))

  return (
    <div className="scroll-x -mx-1 pb-2">
      <div className="relative px-1" style={{ width: hours.length * COL + 8 }}>
        <div className="flex">
          {hours.map((h, i) => {
            const lvl = gustLevel(h.gust, settings.gust)
            const midnight = i > 0 && hourIn(h.t, tz) === 0
            return (
              <div
                key={h.t}
                style={{ width: COL }}
                className={`flex shrink-0 flex-col items-center gap-1 rounded-xl py-1 text-xs ${h.confidence === 'low' ? 'bg-rose-500/10' : ''} ${midnight ? 'border-l border-slate-500/30' : ''}`}
              >
                <span className="font-medium opacity-80">{i === 0 ? t('outlook.now') : midnight ? fmtWeekday(h.t, tz, settings.lang) : fmtHour(h.t, tz, settings.lang)}</span>
                <WeatherIcon code={h.code} isDay={h.isDay} size={22} />
                <span className="text-sm font-semibold tabular-nums">{temp(h.temp, u, false)}</span>
                <div style={{ height: LINE_H }} />
                <div className="flex h-12 w-5 items-end overflow-hidden rounded bg-slate-500/10" title={precip(h.precip, u)}>
                  <div className="w-full rounded" style={{ height: `${(h.precip / maxMm) * 100}%`, background: hourIsWet(h) ? '#3b82f6' : '#93c5fd' }} />
                </div>
                <span className={`tabular-nums ${h.prob >= 50 ? 'font-semibold text-sky-700 dark:text-sky-300' : 'opacity-70'}`}>{h.prob}%</span>
                <span className={`chip px-1.5 py-0.5 tabular-nums ${GUST_COLORS[lvl]}`} title={`${t('forecast.gust')} ${speed(h.gust, u)}`}>
                  {speed(h.gust, u, false)}
                </span>
                <WindArrow dir={h.dir} size={12} />
                <ConfidenceDot c={h.confidence} />
              </div>
            )
          })}
        </div>
        <svg className="pointer-events-none absolute left-1 top-[74px]" width={hours.length * COL} height={LINE_H} aria-hidden>
          <polyline
            fill="none"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-amber-500 dark:stroke-amber-300"
            points={hours.map((h, i) => `${i * COL + COL / 2},${y(h.temp ?? lo)}`).join(' ')}
          />
        </svg>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] opacity-70">
        <span>{t('forecast.rain')} ({u === 'us' ? 'in' : 'mm'}) · {t('forecast.chance')}</span>
        <span>{t('forecast.gust')} ({u === 'us' ? 'mph' : 'km/h'})</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2 w-3 rounded-sm bg-rose-500/30" />{t('confidence.low')}</span>
      </div>
    </div>
  )
}

export function DailyList({ days, tz, showRanges }: { days: DayPoint[]; tz: string; showRanges: boolean }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const u = settings.units
  const lows = days.map((d) => (showRanges && d.range ? d.range.tMinLo : d.tMin ?? 0))
  const highs = days.map((d) => (showRanges && d.range ? d.range.tMaxHi : d.tMax ?? 0))
  const lo = Math.min(...lows)
  const hi = Math.max(...highs)
  const pct = (v: number) => ((v - lo) / (hi - lo || 1)) * 100
  const today = useNow()

  return (
    <ul className="divide-y divide-slate-500/15">
      {days.map((d, i) => {
        const lvl = gustLevel(d.gust, settings.gust)
        const far = i >= 5
        return (
          <li key={d.date} className={`grid grid-cols-[2.6rem_1.6rem_3.2rem_1fr_3.6rem] items-center gap-1.5 sm:gap-2 py-2 text-sm sm:grid-cols-[3.5rem_2rem_4.5rem_1fr_5rem_1rem] ${far ? 'opacity-90' : ''}`}>
            <span className="font-medium">{sameDay(d.date, today, tz) ? t('views.today') : fmtWeekday(d.date, tz, settings.lang)}</span>
            <WeatherIcon code={d.code} size={22} />
            <span className={`text-xs tabular-nums ${d.prob >= 50 ? 'font-semibold text-sky-700 dark:text-sky-300' : 'opacity-75'}`}>
              {d.prob}%{d.precip >= 0.1 && <span className="block opacity-80">{precip(d.precip, u)}</span>}
            </span>
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="w-7 text-right tabular-nums opacity-75 sm:w-9">{temp(d.tMin, u, false)}</span>
              <div className="relative h-2 min-w-6 flex-1 rounded-full bg-slate-500/15">
                {showRanges && d.range && (
                  <div
                    className="absolute inset-y-0 rounded-full bg-amber-400/30"
                    style={{ left: `${pct(d.range.tMinLo)}%`, right: `${100 - pct(d.range.tMaxHi)}%` }}
                    title={`${t('forecast.range')}: ${temp(d.range.tMinLo, u)}–${temp(d.range.tMaxHi, u)}`}
                  />
                )}
                <div
                  className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 to-amber-400"
                  style={{ left: `${pct(d.tMin ?? lo)}%`, right: `${100 - pct(d.tMax ?? hi)}%` }}
                />
              </div>
              <span className="w-7 tabular-nums font-semibold sm:w-9">{temp(d.tMax, u, false)}</span>
            </div>
            <span className={`chip justify-center tabular-nums ${GUST_COLORS[lvl]}`} title={t('forecast.gust')}>
              <WindArrow dir={d.dir} size={11} />
              {speed(d.gust, u, false)}
            </span>
            <span className="hidden sm:inline">
              <ConfidenceDot c={d.confidence} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}
