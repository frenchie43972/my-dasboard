import { CalendarRange, ChevronLeft, ChevronRight, LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, Unavailable, type DragHandleProps } from '../../components/Card'
import { Segmented } from '../../components/Segmented'
import { useRefresh } from '../../lib/refresh'
import { useSettings } from '../../lib/settings'
import { useCachedData } from '../../lib/useCachedData'
import { useNow } from '../../lib/useNow'
import { AuthExpired, fetchEvents, getToken, isConfigured, isConnected, preloadGis, signIn, signOut, type CalEvent } from './google'

type View = 'week' | 'month'

const startOfDay = (ms: number) => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
const addDays = (ms: number, n: number) => {
  const d = new Date(ms)
  d.setDate(d.getDate() + n)
  return d.getTime()
}
const startOfWeek = (ms: number) => addDays(startOfDay(ms), -new Date(ms).getDay())

/** Visible range: the week, or the month padded to whole weeks. */
function range(view: View, anchor: number): { from: number; to: number; days: number[] } {
  if (view === 'week') {
    const from = startOfWeek(anchor)
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    return { from, to: addDays(from, 7), days }
  }
  const a = new Date(anchor)
  const first = new Date(a.getFullYear(), a.getMonth(), 1).getTime()
  const from = startOfWeek(first)
  const last = new Date(a.getFullYear(), a.getMonth() + 1, 0).getTime()
  const to = addDays(startOfWeek(last), 7)
  const days: number[] = []
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d)
  return { from, to, days }
}

const onDay = (e: CalEvent, day: number) => e.start < addDays(day, 1) && e.end > day

export function CalendarCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { refresh } = useRefresh()
  const now = useNow()
  const [view, setView] = useState<View>(() => (localStorage.getItem('dash.calView') as View) || 'week')
  const [anchor, setAnchor] = useState(() => Date.now())
  const [signedIn, setSignedIn] = useState(() => isConnected() || !!getToken())
  const [busy, setBusy] = useState(false)
  const loc = settings.lang === 'ja' ? 'ja-JP' : 'en-US'
  const { from, to, days } = range(view, anchor)
  const today = startOfDay(now)

  const events = useCachedData(signedIn ? `gcal:${view}:${from}` : null, (s) => fetchEvents(from, to, s), 10 * 60e3, 30 * 60e3)
  const expired = events.error instanceof AuthExpired
  useEffect(preloadGis, [])

  const connect = async () => {
    setBusy(true)
    try {
      await signIn()
      setSignedIn(true)
      refresh()
    } catch {
      // Popup closed or blocked: stay signed out.
    } finally {
      setBusy(false)
    }
  }

  const pickView = (v: View) => {
    setView(v)
    localStorage.setItem('dash.calView', v)
  }
  const step = (dir: number) => {
    if (view === 'week') setAnchor((a) => addDays(a, dir * 7))
    else setAnchor((a) => new Date(new Date(a).getFullYear(), new Date(a).getMonth() + dir, 1).getTime())
  }

  const time = (ms: number) => new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit' }).format(ms)
  const title =
    view === 'week'
      ? `${new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(from)} – ${new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(addDays(to, -1))}`
      : new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'long' }).format(anchor)
  const weekdayLabels = days.slice(0, 7).map((d) => new Intl.DateTimeFormat(loc, { weekday: 'short' }).format(d))

  const actions = signedIn ? (
    <Segmented
      label={t('cards.calendar')}
      role="tablist"
      value={view}
      onChange={pickView}
      options={[
        { value: 'week', label: t('calendar.week') },
        { value: 'month', label: t('calendar.month') },
      ]}
    />
  ) : undefined

  let body
  if (!isConfigured()) {
    body = <p className="glass-inset p-3 text-sm opacity-90">{t('calendar.notConfigured')}</p>
  } else if (!signedIn || (expired && !events.data)) {
    body = (
      <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm opacity-80">{expired ? t('calendar.expired') : t('calendar.connectHelp')}</p>
        <button onClick={connect} disabled={busy} className="glass-pill px-4 py-2 text-sm font-semibold transition-transform hover:scale-[1.03] active:scale-95">
          {expired ? t('calendar.reconnect') : t('calendar.connect')}
        </button>
      </div>
    )
  } else if (!events.data) {
    body = events.error ? <Unavailable onRetry={refresh} detail={events.error.message} /> : <Skeleton className="h-64" />
  } else {
    const list = events.data
    const chip = (e: CalEvent, compact = false) => (
      <li key={e.id} className="flex min-w-0 items-start gap-1.5 text-xs" title={`${e.title} · ${e.calendar}`}>
        <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: e.color }} />
        <span className="min-w-0 truncate">
          {!e.allDay && !compact && <span className="mr-1 tabular-nums opacity-70">{time(e.start)}</span>}
          {e.title}
        </span>
      </li>
    )
    body =
      view === 'week' ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
          {days.map((d) => {
            const evs = list.filter((e) => onDay(e, d))
            const isToday = d === today
            return (
              <div key={d} className={`glass-inset min-h-20 p-2 ${isToday ? 'ring-2 ring-sky-400/60' : ''} ${d < today ? 'opacity-60' : ''}`}>
                <p className={`mb-1 text-xs font-semibold ${isToday ? 'text-sky-700 dark:text-sky-300' : 'opacity-80'}`}>
                  {new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric' }).format(d)}
                </p>
                <ul className="space-y-1">{evs.length ? evs.map((e) => chip(e)) : <li className="text-xs opacity-40">—</li>}</ul>
              </div>
            )
          })}
        </div>
      ) : (
        <div>
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold opacity-70">
            {weekdayLabels.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const evs = list.filter((e) => onDay(e, d))
              const inMonth = new Date(d).getMonth() === new Date(anchor).getMonth()
              const isToday = d === today
              return (
                <div key={d} className={`glass-inset min-h-14 p-1 sm:min-h-20 sm:p-1.5 ${inMonth ? '' : 'opacity-40'} ${isToday ? 'ring-2 ring-sky-400/60' : ''}`}>
                  <p className={`text-[11px] font-semibold ${isToday ? 'text-sky-700 dark:text-sky-300' : 'opacity-80'}`}>{new Date(d).getDate()}</p>
                  {/* Phones: coloured dots. Larger screens: titles. */}
                  <div className="mt-0.5 flex flex-wrap gap-0.5 sm:hidden">
                    {evs.slice(0, 4).map((e) => (
                      <span key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: e.color }} />
                    ))}
                  </div>
                  <ul className="hidden space-y-0.5 sm:block">
                    {evs.slice(0, 3).map((e) => chip(e, true))}
                    {evs.length > 3 && <li className="text-[10px] opacity-60">{t('calendar.more', { n: evs.length - 3 })}</li>}
                  </ul>
                </div>
              )
            })}
          </div>
        </div>
      )
  }

  return (
    <Card title={t('cards.calendar')} icon={<CalendarRange size={18} />} handle={handle} actions={actions}>
      {signedIn && (!expired || events.data) && isConfigured() && (
        <div className="mb-3 flex items-center gap-2">
          <button className="glass-pill icon-btn h-8 w-8" onClick={() => step(-1)} aria-label={t('calendar.prev')}>
            <ChevronLeft size={16} />
          </button>
          <button className="glass-pill px-3 py-1 text-xs font-semibold" onClick={() => setAnchor(Date.now())}>
            {t('calendar.today')}
          </button>
          <button className="glass-pill icon-btn h-8 w-8" onClick={() => step(1)} aria-label={t('calendar.next')}>
            <ChevronRight size={16} />
          </button>
          <p className="flex-1 text-sm font-semibold">{title}</p>
          <button
            className="rounded-full p-1.5 opacity-60 hover:opacity-100"
            onClick={() => {
              signOut()
              setSignedIn(false)
            }}
            aria-label={t('calendar.signOut')}
            title={t('calendar.signOut')}
          >
            <LogOut size={15} />
          </button>
        </div>
      )}
      {signedIn && expired && events.data && (
        <div className="glass-inset mb-3 flex items-center gap-3 px-3 py-2 text-xs">
          <span className="flex-1 opacity-80">{t('calendar.expired')}</span>
          <button onClick={connect} disabled={busy} className="glass-pill px-3 py-1 font-semibold">
            {t('calendar.reconnect')}
          </button>
        </div>
      )}
      {body}
    </Card>
  )
}
