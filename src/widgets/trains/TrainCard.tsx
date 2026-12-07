import { ExternalLink, TrainFront } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, Unavailable, type DragHandleProps } from '../../components/Card'
import { TRAIN_WORKER_URL } from '../../config'
import { useRefresh } from '../../lib/refresh'
import { useSettings } from '../../lib/settings'
import { useCachedData } from '../../lib/useCachedData'

type Status = 'normal' | 'delay' | 'suspended' | 'other' | 'unknown'

interface Line {
  id: string
  name: { en: string; ja: string }
  status: Status
  text: string
  detail?: string
  url: string
}

interface Resp {
  checked: number
  lines: Line[]
}

async function fetchTrains(signal: AbortSignal): Promise<Resp> {
  const res = await fetch(TRAIN_WORKER_URL, { signal })
  if (!res.ok) throw new Error(`Train status ${res.status}`)
  return (await res.json()) as Resp
}

const DOT: Record<Status, string> = {
  normal: 'bg-emerald-500',
  delay: 'bg-amber-500',
  suspended: 'bg-rose-500',
  other: 'bg-sky-500',
  unknown: 'bg-slate-400',
}

export function TrainCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { refresh } = useRefresh()
  const configured = TRAIN_WORKER_URL.length > 0
  // Status changes quickly: check every 5 minutes while the page is open.
  const trains = useCachedData(configured ? 'trains' : null, fetchTrains, 5 * 60e3, 5 * 60e3)
  const loc = settings.lang === 'ja' ? 'ja-JP' : 'en-US'
  const d = trains.data

  let body
  if (!configured) body = <p className="glass-inset p-3 text-sm opacity-90">{t('trains.notConfigured')}</p>
  else if (!d) body = trains.error ? <Unavailable onRetry={refresh} detail={trains.error.message} /> : <Skeleton className="h-24" />
  else
    body = (
      <div className="space-y-2">
        {d.lines.map((l) => (
          <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="glass-inset group flex items-start gap-3 p-3 transition-transform hover:scale-[1.01]">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[l.status]} ${l.status === 'normal' ? '' : 'animate-pulse'}`} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="font-semibold">{settings.lang === 'ja' ? l.name.ja : l.name.en}</span>
                <ExternalLink size={12} className="opacity-0 transition-opacity group-hover:opacity-60" />
              </span>
              <span className="block text-sm opacity-85">{t(`trains.status.${l.status}`)}</span>
              {l.status !== 'normal' && l.text && <span className="mt-0.5 block text-xs opacity-75" lang="ja">{l.text}</span>}
              {l.detail && <span className="mt-0.5 block text-xs opacity-75" lang="ja">{l.detail}</span>}
            </span>
          </a>
        ))}
        <p className="text-xs opacity-60">
          {t('trains.checked', { time: new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tokyo' }).format(d.checked) })}
        </p>
      </div>
    )

  return (
    <Card title={t('cards.trains')} icon={<TrainFront size={18} />} handle={handle}>
      {body}
    </Card>
  )
}
