import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Navigation,
  Sun,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GustLevel } from './outlook'
import type { Confidence } from './types'

export function WeatherIcon({ code, isDay = true, size = 24 }: { code: number | null; isDay?: boolean; size?: number }) {
  const c = code ?? 0
  const p = { size, strokeWidth: 1.8 }
  if (c >= 95) return <CloudLightning {...p} className="text-violet-500 dark:text-violet-300" />
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return <CloudSnow {...p} className="text-sky-300" />
  if (c >= 61) return <CloudRain {...p} className="text-sky-600 dark:text-sky-300" />
  if (c >= 51) return <CloudDrizzle {...p} className="text-sky-500 dark:text-sky-300" />
  if (c === 45 || c === 48) return <CloudFog {...p} className="text-slate-400" />
  if (c === 3) return <Cloud {...p} className="text-slate-500 dark:text-slate-300" />
  if (c === 2 || c === 1)
    return isDay ? <CloudSun {...p} className="text-amber-500 dark:text-amber-300" /> : <CloudMoon {...p} className="text-indigo-300" />
  return isDay ? <Sun {...p} className="text-amber-500 dark:text-amber-300" /> : <Moon {...p} className="text-indigo-200" />
}

export const GUST_COLORS: Record<GustLevel, string> = {
  calm: 'text-emerald-700 bg-emerald-500/15 dark:text-emerald-300',
  breezy: 'text-sky-700 bg-sky-500/15 dark:text-sky-300',
  strong: 'text-amber-700 bg-amber-500/20 dark:text-amber-300',
  dangerous: 'text-red-700 bg-red-500/20 dark:text-red-300',
}

export const GUST_FILL: Record<GustLevel, string> = {
  calm: '#10b981',
  breezy: '#0ea5e9',
  strong: '#f59e0b',
  dangerous: '#ef4444',
}

export function GustChip({ level, children }: { level: GustLevel; children: React.ReactNode }) {
  return <span className={`chip ${GUST_COLORS[level]}`}>{children}</span>
}

/** Arrow pointing where the wind blows to (meteorological direction + 180°). */
export function WindArrow({ dir, size = 14 }: { dir: number | null; size?: number }) {
  if (dir == null) return null
  return <Navigation size={size} style={{ transform: `rotate(${dir + 180 - 45}deg)` }} className="inline shrink-0" fill="currentColor" />
}

const CONF_STYLE: Record<Confidence, string> = {
  high: 'bg-emerald-500',
  medium: 'bg-amber-400',
  low: 'bg-rose-500',
}

export function ConfidenceDot({ c, withLabel = false }: { c: Confidence; withLabel?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1.5 text-xs" title={t(`confidence.${c}`)}>
      <span className={`inline-block h-2 w-2 rounded-full ${CONF_STYLE[c]}`} />
      {withLabel && <span className="opacity-80">{t(`confidence.${c}`)}</span>}
    </span>
  )
}

export function useWx() {
  const { t } = useTranslation()
  return (code: number | null) => (code == null ? '' : t(`wx.${code}`, { defaultValue: '' }))
}
