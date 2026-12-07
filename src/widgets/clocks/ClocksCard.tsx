import { Clock3, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, type DragHandleProps } from '../../components/Card'
import { useSettings, type Lang } from '../../lib/settings'
import { useNow } from '../../lib/useNow'

export interface Zone {
  id: string
  tz: string
}

/** Home first, then England and the US from east to west. */
export const ZONES: Zone[] = [
  { id: 'zushi', tz: 'Asia/Tokyo' },
  { id: 'london', tz: 'Europe/London' },
  { id: 'eastern', tz: 'America/New_York' },
  { id: 'central', tz: 'America/Chicago' },
  { id: 'mountain', tz: 'America/Denver' },
  { id: 'pacific', tz: 'America/Los_Angeles' },
  { id: 'alaska', tz: 'America/Anchorage' },
  { id: 'hawaii', tz: 'Pacific/Honolulu' },
]

export interface ZoneTime {
  hour: number
  minute: number
  /** Calendar days ahead (+) or behind (−) the home zone. */
  dayDiff: number
  /** Hours relative to the home zone, e.g. −14. */
  offsetH: number
  abbr: string
}

function parts(t: number, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', timeZoneName: 'short',
  })
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]))
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, abbr: p.timeZoneName }
}

export function zoneTime(t: number, tz: string, homeTz: string): ZoneTime {
  const z = parts(t, tz)
  const h = parts(t, homeTz)
  const zMs = Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi)
  const hMs = Date.UTC(h.y, h.mo - 1, h.d, h.h, h.mi)
  const dayDiff = Math.round((Date.UTC(z.y, z.mo - 1, z.d) - Date.UTC(h.y, h.mo - 1, h.d)) / 86400e3)
  return { hour: z.h, minute: z.mi, dayDiff, offsetH: Math.round(((zMs - hMs) / 3600e3) * 2) / 2, abbr: z.abbr }
}

function Face({ hour, minute, night }: { hour: number; minute: number; night: boolean }) {
  const m = minute * 6
  const h = (hour % 12) * 30 + minute * 0.5
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0 @xl:h-14 @xl:w-14" aria-hidden>
      <circle cx="20" cy="20" r="18.5" className={night ? 'fill-indigo-950/50' : 'fill-white/50 dark:fill-white/10'} />
      <circle cx="20" cy="20" r="18.5" fill="none" className="stroke-white/60" strokeWidth="1" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="20" y1="3.5" x2="20" y2={i % 3 === 0 ? 6.5 : 5} className="stroke-current opacity-50" strokeWidth={i % 3 === 0 ? 1.4 : 0.8} transform={`rotate(${i * 30} 20 20)`} />
      ))}
      <line x1="20" y1="20" x2="20" y2="10.5" className="stroke-current" strokeWidth="2.2" strokeLinecap="round" transform={`rotate(${h} 20 20)`} />
      <line x1="20" y1="20" x2="20" y2="6.5" className="stroke-sky-500 dark:stroke-sky-300" strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${m} 20 20)`} />
      <circle cx="20" cy="20" r="1.6" className="fill-current" />
    </svg>
  )
}

const fmt = (hour: number, minute: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, hour, minute))

export function ClocksCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const now = useNow(15_000)
  const home = ZONES[0]

  return (
    <Card title={t('cards.clocks')} icon={<Clock3 size={18} />} handle={handle}>
      {/* Width-driven: 2 across on phones, 4 on tablets, one row of 8 on wide screens. */}
      <div className="@container">
        <ul className="grid grid-cols-2 gap-2 @xl:grid-cols-4 @5xl:grid-cols-8">
          {ZONES.map((z, i) => {
            const zt = zoneTime(now, z.tz, home.tz)
            const night = zt.hour < 6 || zt.hour >= 19
            const home0 = i === 0
            return (
              <li
                key={z.id}
                className={`glass-inset flex items-center gap-2 px-2 py-2 @xl:flex-col @xl:gap-1 @xl:py-3 @xl:text-center ${home0 ? 'ring-1 ring-sky-400/50' : ''}`}
              >
                <Face hour={zt.hour} minute={zt.minute} night={night} />
                <div className="min-w-0 @xl:contents">
                <p className="flex items-center gap-1 truncate text-xs font-semibold opacity-85 @xl:justify-center">
                  {night ? <Moon size={11} className="text-indigo-400 dark:text-indigo-300" /> : <Sun size={11} className="text-amber-500" />}
                  {t(`clocks.${z.id}`)}
                </p>
                <p className="text-base leading-tight font-semibold tabular-nums @xl:text-lg">{fmt(zt.hour, zt.minute, settings.lang)}</p>
                <p className="text-[11px] leading-tight opacity-70">
                  {home0
                    ? zt.abbr
                    : `${zt.dayDiff === 0 ? t('clocks.today') : zt.dayDiff < 0 ? t('clocks.yesterday') : t('clocks.tomorrow')} · ${t('clocks.offset', { h: zt.offsetH > 0 ? `+${zt.offsetH}` : zt.offsetH })}`}
                </p>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </Card>
  )
}
