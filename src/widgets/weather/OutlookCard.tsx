import { Flame, Umbrella, Wind } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, Unavailable, type DragHandleProps } from '../../components/Card'
import { fmtTime, sameDay } from '../../lib/format'
import { useRefresh } from '../../lib/refresh'
import { useSettings } from '../../lib/settings'
import { speed, temp } from '../../lib/units'
import { useNow } from '../../lib/useNow'
import { buildOutlook, gustLevel } from './outlook'
import { GustChip, GUST_FILL, WeatherIcon, WindArrow, useWx } from './ui'
import { useWeather } from './WeatherContext'

export function OutlookCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { refresh } = useRefresh()
  const { forecast, nowcast, current, warnings } = useWeather()
  const wx = useWx()
  const now = useNow()
  const u = settings.units
  const f = forecast.data
  const tz = f?.timezone ?? settings.place.timezone
  const clock = (ms: number) => fmtTime(ms, tz, settings.lang)
  // Times that fall tomorrow say so: "tomorrow 9:00 PM".
  const time = (ms: number) => (sameDay(ms, now, tz) ? clock(ms) : t('outlook.tomorrow', { time: clock(ms) }))

  let body
  if (!f) {
    body = forecast.error ? <Unavailable onRetry={refresh} detail={forecast.error.message} /> : <Skeleton className="h-56" />
  } else {
    const o = buildOutlook(now, nowcast.data?.points ?? [], f.minutely, f.hourly, settings.gust, settings.dryWindowMin)
    const minsTo = (ms: number) => Math.max(1, Math.round((ms - now) / 60e3))

    let rainLine: string
    if (o.changeAt == null) rainLine = o.wetNow ? t('outlook.wetAllDay') : t('outlook.dryAllDay')
    else if (o.wetNow)
      rainLine = o.changeAt - now < 90 * 60e3 ? t('outlook.rainUntilSoon', { min: minsTo(o.changeAt) }) : t('outlook.rainUntil', { time: time(o.changeAt) })
    else
      rainLine = o.changeAt - now < 90 * 60e3 ? t('outlook.dryUntilSoon', { min: minsTo(o.changeAt) }) : t('outlook.dryUntil', { time: time(o.changeAt) })

    // When it's dry now and stays dry long enough, the rain line already says everything.
    const dryNowCovered = !o.wetNow && o.nextDry != null && o.nextDry.start <= now + 60e3
    const dryLine = dryNowCovered
      ? null
      : o.nextDry
        ? o.nextDry.start <= now + 60e3
          ? t('outlook.nextDryNow', { to: time(o.nextDry.end) })
          : t('outlook.nextDry', { from: time(o.nextDry.start), to: time(o.nextDry.end) })
        : t('outlook.noDry', { min: settings.dryWindowMin })

    const peak = o.peakGust
    const level = gustLevel(peak?.kmh, settings.gust)
    const nowLevel = gustLevel(current?.gust, settings.gust)
    const maxScale = Math.max(settings.gust.dangerous * 1.25, peak?.anyModelMax ?? 0)

    body = (
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-center gap-4">
          <WeatherIcon code={current?.code ?? null} isDay={current?.isDay} size={56} />
          <div className="min-w-0">
            <p className="text-5xl font-light tracking-tight tabular-nums">{temp(current?.temp, u)}</p>
            <p className="truncate text-sm opacity-80">
              {wx(current?.code ?? null)} · {t('outlook.feelsLike', { temp: temp(current?.feels, u) })}
            </p>
          </div>
        </div>

        <div className="glass-inset space-y-1.5 p-3">
          <p className="flex items-start gap-2 text-base font-medium">
            <Umbrella size={18} className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-300" />
            <span>{rainLine}</span>
          </p>
          {dryLine && <p className="pl-7 text-sm opacity-80">{dryLine}</p>}
          {o.changeAt != null && o.changeConfidence === 'low' && <p className="pl-7 text-xs text-rose-700 dark:text-rose-300">{t('outlook.uncertain')}</p>}
        </div>

        <div className="glass-inset space-y-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Wind size={18} className="text-sky-600 dark:text-sky-300" />
            <span className="text-sm opacity-80">{t('outlook.now')}</span>
            <GustChip level={nowLevel}>
              <WindArrow dir={current?.dir ?? null} /> {speed(current?.gust, u)} · {t(`gust.${nowLevel}`)}
            </GustChip>
          </div>
          {peak && (
            <>
              <p className="text-sm font-medium">
                {level === 'calm'
                  ? t('outlook.gustsCalm', { speed: speed(settings.gust.breezy, u) })
                  : t('outlook.gusts', { speed: speed(peak.kmh, u), time: time(peak.at) })}
              </p>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-500/20" aria-hidden>
                <div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ width: `${Math.min(100, (peak.kmh / maxScale) * 100)}%`, background: GUST_FILL[level] }}
                />
                <div
                  className="absolute inset-y-0 w-0.5 bg-current opacity-50"
                  style={{ left: `${Math.min(100, (peak.anyModelMax / maxScale) * 100)}%` }}
                />
              </div>
              {gustLevel(peak.anyModelMax, settings.gust) !== level && peak.anyModelMax > peak.kmh + 5 && (
                <p className="text-xs opacity-70">{t('outlook.gustsAnyModel', { speed: speed(peak.anyModelMax, u) })}</p>
              )}
            </>
          )}
        </div>

        {o.pavement && (
          <div className="flex items-start gap-2 rounded-2xl bg-orange-500/15 p-3 text-sm text-orange-900 dark:text-orange-200">
            <Flame size={18} className="mt-0.5 shrink-0" />
            <span>
              {t('outlook.pavement', { from: time(o.pavement.from), to: time(o.pavement.to), temp: temp(o.pavement.peakC, u) })}
            </span>
          </div>
        )}

        <div className="mt-auto flex items-center justify-end text-xs opacity-75">
          <span>
            {t('app.updated', { time: clock(forecast.updatedAt ?? f.fetchedAt) })}
            {warnings.data && warnings.data.length === 0 && settings.place.isHome ? ` · ${t('warnings.none')}` : ''}
          </span>
        </div>
      </div>
    )
  }

  return (
    <Card title={t('cards.weather-outlook')} icon={<Umbrella size={18} />} handle={handle}>
      {body}
    </Card>
  )
}
