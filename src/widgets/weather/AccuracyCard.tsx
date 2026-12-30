import { Target } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, type DragHandleProps } from '../../components/Card'
import { useSettings } from '../../lib/settings'
import { speed } from '../../lib/units'
import { MIN_SCORE_HOURS } from './api'
import { modelLabel } from './models'
import { useWeather } from './WeatherContext'

/** Hours scored before the rankings are considered reliable (four full weeks). */
const TARGET_HOURS = 28 * 24

export function AccuracyCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { scores } = useWeather()
  const s = scores.data
  const u = settings.units
  const tempErr = (c: number | null) => (c == null ? '–' : `${(u === 'us' ? (c * 9) / 5 : c).toFixed(1)}°`)

  const rows = s
    ? Object.entries(s.models)
        .map(([id, m]) => ({ id, ...m }))
        .sort((a, b) => b.weight - a.weight)
    : []

  return (
    <Card title={t('cards.weather-accuracy')} icon={<Target size={18} />} handle={handle}>
      <div className="space-y-3 text-sm">
        {!s && <p className="glass-inset p-3 opacity-90">{t('accuracy.notStarted')}</p>}
        {s && s.hoursScored < MIN_SCORE_HOURS && (
          <div className="glass-inset space-y-2 p-3">
            <p>{t('accuracy.learning', { hours: s.hoursScored, target: TARGET_HOURS })}</p>
            <div className="h-2 overflow-hidden rounded-full bg-slate-500/20">
              <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400" style={{ width: `${Math.min(100, (s.hoursScored / TARGET_HOURS) * 100)}%` }} />
            </div>
          </div>
        )}
        {s && s.hoursScored >= MIN_SCORE_HOURS && s.hoursScored < TARGET_HOURS && (
          <p className="text-xs opacity-75">{t('accuracy.learning', { hours: s.hoursScored, target: TARGET_HOURS })}</p>
        )}
        {rows.length > 0 && (s?.hoursScored ?? 0) > 0 && (
          <table className="w-full text-xs">
            <thead className="opacity-70">
              <tr className="text-left">
                <th className="py-1 font-medium">{t('accuracy.model')}</th>
                <th className="py-1 text-right font-medium">{t('accuracy.rain')}</th>
                <th className="py-1 text-right font-medium">{t('accuracy.gust')}</th>
                <th className="py-1 text-right font-medium">{t('accuracy.temp')}</th>
                <th className="py-1 text-right font-medium">{t('accuracy.weight')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {rows.map((r, i) => (
                <tr key={r.id} className={i === 0 && s!.hoursScored >= MIN_SCORE_HOURS ? 'font-semibold' : ''}>
                  <td className="py-1.5">{modelLabel(r.id)}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.rainHitRate == null ? '–' : `${Math.round(r.rainHitRate * 100)}%`}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.gustMae == null ? '–' : `±${speed(r.gustMae, u)}`}</td>
                  <td className="py-1.5 text-right tabular-nums">{tempErr(r.tempMae)}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.weight.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {s && <p className="text-xs opacity-70">{t('accuracy.ready', { days: s.daysCollected, hours: s.hoursScored })} {t('accuracy.homeOnly')}</p>}
      </div>
    </Card>
  )
}
