import { motion } from 'framer-motion'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { fmtTime } from '../../lib/format'
import { useSettings } from '../../lib/settings'
import type { Warning } from './types'
import { useWeather } from './WeatherContext'

const STYLE: Record<Warning['level'], string> = {
  advisory: 'border-amber-300/60 bg-amber-100/80 text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-100',
  warning: 'border-orange-400/60 bg-orange-200/85 text-orange-950 dark:border-orange-400/40 dark:bg-orange-600/30 dark:text-orange-50',
  emergency: 'border-fuchsia-500/60 bg-fuchsia-300/85 text-fuchsia-950 dark:border-fuchsia-400/50 dark:bg-fuchsia-700/40 dark:text-white',
}

const ORDER = { emergency: 0, warning: 1, advisory: 2 }

/** Official warnings, shown at the top of the page only while any are in effect. */
export function WarningsBanner() {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { warnings, forecast } = useWeather()
  const list = [...(warnings.data ?? [])].sort((a, b) => ORDER[a.level] - ORDER[b.level])
  if (!list.length) return null
  const tz = forecast.data?.timezone ?? settings.place.timezone
  const top = list[0].level

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-3 backdrop-blur-xl ${STYLE[top]}`}
      role="alert"
    >
      <span className="flex items-center gap-2 font-semibold">
        <TriangleAlert size={18} className={top === 'emergency' ? 'animate-pulse' : ''} />
        {t('warnings.title')}
      </span>
      {list.map((w) => {
        const title =
          w.source === 'JMA'
            ? t(`warnings.jma.${w.code}`, { defaultValue: t('warnings.jma.unknown', { code: w.code }) })
            : w.title
        return (
          <span key={w.source + w.code} className="text-sm" title={w.detail}>
            <strong>{title}</strong>
            {w.until && <span className="opacity-75"> · {t('warnings.until', { time: fmtTime(w.until, tz, settings.lang) })}</span>}
          </span>
        )
      })}
    </motion.div>
  )
}
