import { CalendarDays, Sunrise, Sunset } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, Unavailable, type DragHandleProps } from '../../components/Card'
import { fmtTime } from '../../lib/format'
import { useRefresh } from '../../lib/refresh'
import { useSettings } from '../../lib/settings'
import { useNow } from '../../lib/useNow'
import { DailyList, HourlyStrip, NowChart } from './charts'
import { modelLabel } from './models'
import { useWeather } from './WeatherContext'

type View = 'now' | 'today' | 'five' | 'ten'
const VIEWS: View[] = ['now', 'today', 'five', 'ten']

export function ForecastCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { refresh } = useRefresh()
  const { forecast, nowcast } = useWeather()
  const now = useNow()
  const [view, setView] = useState<View>(() => (localStorage.getItem('dash.fcView') as View) || 'today')
  const pick = (v: View) => {
    setView(v)
    localStorage.setItem('dash.fcView', v)
  }
  const f = forecast.data
  const tz = f?.timezone ?? settings.place.timezone

  const tabs = (
    <div className="seg" role="tablist">
      {VIEWS.map((v) => (
        <button key={v} role="tab" aria-pressed={view === v} aria-selected={view === v} onClick={() => pick(v)}>
          {t(`views.${v}`)}
        </button>
      ))}
    </div>
  )

  let body
  if (!f) {
    body = forecast.error ? <Unavailable onRetry={refresh} detail={forecast.error.message} /> : <Skeleton className="h-64" />
  } else {
    const today = f.daily[0]
    if (view === 'now') {
      body = <NowChart radar={nowcast.data?.points ?? []} model={f.minutely} tz={tz} />
    } else if (view === 'today') {
      const start = f.hourly.findIndex((h) => h.t + 3600e3 > now)
      body = (
        <div className="space-y-3">
          <HourlyStrip hours={f.hourly.slice(Math.max(0, start), Math.max(0, start) + 25)} tz={tz} />
          {today?.sunrise && today?.sunset && (
            <div className="flex gap-4 text-xs opacity-75">
              <span className="flex items-center gap-1"><Sunrise size={14} />{t('forecast.sunrise')} {fmtTime(today.sunrise, tz, settings.lang)}</span>
              <span className="flex items-center gap-1"><Sunset size={14} />{t('forecast.sunset')} {fmtTime(today.sunset, tz, settings.lang)}</span>
            </div>
          )}
        </div>
      )
    } else {
      const n = view === 'five' ? 5 : 10
      body = (
        <div className="space-y-2">
          <DailyList days={f.daily.slice(0, n)} tz={tz} showRanges={view === 'ten'} />
          {view === 'ten' && <p className="text-xs opacity-70">{t('forecast.lessCertain')}</p>}
        </div>
      )
    }
    body = (
      <div className="space-y-3">
        {body}
        <details className="text-xs opacity-75">
          <summary className="cursor-pointer select-none">
            {t('forecast.models')}: {f.models.map(modelLabel).join(' · ')}
          </summary>
          <p className="mt-1">{f.weightSource === 'scores' ? t('forecast.weightsScores') : t('forecast.weightsPrior')}</p>
          <ul className="mt-1 grid grid-cols-2 gap-x-4">
            {f.models.map((m) => (
              <li key={m} className="flex justify-between">
                <span>{modelLabel(m)}</span>
                <span className="tabular-nums">×{f.weights[m].toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    )
  }

  return (
    <Card title={t('cards.weather-forecast')} icon={<CalendarDays size={18} />} handle={handle} actions={tabs}>
      {body}
    </Card>
  )
}
