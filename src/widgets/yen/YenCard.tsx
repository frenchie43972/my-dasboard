import { ArrowDownRight, ArrowUpRight, JapaneseYen, Minus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, Unavailable, type DragHandleProps } from '../../components/Card'
import { useRefresh } from '../../lib/refresh'
import { useSettings } from '../../lib/settings'
import { useCachedData } from '../../lib/useCachedData'

interface Point {
  date: string // YYYY-MM-DD
  rate: number
}

const DAYS = 30

async function fetchSeries(signal: AbortSignal): Promise<Point[]> {
  const from = new Date(Date.now() - DAYS * 86400e3).toISOString().slice(0, 10)
  const res = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=JPY&from=${from}`, { signal })
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`)
  const rows = (await res.json()) as { date: string; rate: number }[]
  if (!rows.length) throw new Error('No rates')
  return rows.map((r) => ({ date: r.date, rate: r.rate }))
}

function Sparkline({ points }: { points: Point[] }) {
  const id = useId()
  const W = 300
  const H = 70
  const rates = points.map((p) => p.rate)
  const lo = Math.min(...rates)
  const hi = Math.max(...rates)
  const pad = (hi - lo) * 0.15 || 0.5
  const x = (i: number) => (i / Math.max(1, points.length - 1)) * W
  const y = (r: number) => H - ((r - (lo - pad)) / (hi - lo + 2 * pad)) * H
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rate).toFixed(1)}`).join(' ')
  const last = points[points.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-16 w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgb(56 189 248)" stopOpacity="0.45" />
          <stop offset="1" stopColor="rgb(56 189 248)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="rgb(14 165 233)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(points.length - 1)} cy={y(last.rate)} r="4" fill="rgb(14 165 233)" stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Change({ diff, label }: { diff: number; label: string }) {
  const Icon = Math.abs(diff) < 0.005 ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="glass-inset inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold tabular-nums">
      <Icon size={13} className="text-sky-600 dark:text-sky-300" />
      {diff > 0 ? '+' : diff < 0 ? '−' : ''}
      {Math.abs(diff).toFixed(2)}
      <span className="font-normal opacity-70">{label}</span>
    </span>
  )
}

export function YenCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { refresh } = useRefresh()
  // Rates are published once a day; a few hours' cache is plenty.
  const series = useCachedData('fx:usdjpy:30d', fetchSeries, 3 * 3600e3)
  const pts = series.data
  const loc = settings.lang === 'ja' ? 'ja-JP' : 'en-US'

  let body
  if (!pts) body = series.error ? <Unavailable onRetry={refresh} detail={series.error.message} /> : <Skeleton className="h-40" />
  else {
    const now = pts[pts.length - 1]
    const prev = pts[pts.length - 2] ?? now
    const first = pts[0]
    const rates = pts.map((p) => p.rate)
    const date = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(Date.parse(now.date))
    const yen = (n: number) => new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }).format(n)
    body = (
      <div className="relative space-y-3">
        <span className="pointer-events-none absolute -top-4 right-0 text-[7rem] leading-none font-black opacity-[0.06] select-none" aria-hidden>
          ¥
        </span>
        <div>
          <p className="text-5xl font-light tracking-tight tabular-nums">
            ¥{now.rate.toFixed(2)}
            <span className="ml-2 text-base font-medium opacity-70">{t('yen.perDollar')}</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Change diff={now.rate - prev.rate} label={t('yen.vsYesterday')} />
            <Change diff={now.rate - first.rate} label={t('yen.vs30d')} />
          </div>
        </div>
        <div>
          <Sparkline points={pts} />
          <div className="mt-1 flex justify-between text-[11px] tabular-nums opacity-70">
            <span>{t('yen.low', { v: Math.min(...rates).toFixed(2) })}</span>
            <span>{t('yen.days', { n: DAYS })}</span>
            <span>{t('yen.high', { v: Math.max(...rates).toFixed(2) })}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="glass-inset px-3 py-2">
            <p className="text-[11px] opacity-70">$100</p>
            <p className="font-semibold tabular-nums">¥{yen(now.rate * 100)}</p>
          </div>
          <div className="glass-inset px-3 py-2">
            <p className="text-[11px] opacity-70">¥10,000</p>
            <p className="font-semibold tabular-nums">${(10000 / now.rate).toFixed(2)}</p>
          </div>
        </div>
        <p className="text-xs opacity-60">{t('yen.source', { date })}</p>
      </div>
    )
  }

  return (
    <Card title={t('cards.yen')} icon={<JapaneseYen size={18} />} handle={handle}>
      {body}
    </Card>
  )
}
