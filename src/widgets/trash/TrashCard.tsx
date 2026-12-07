import {
  Apple, BatteryWarning, BottleWine, Coffee, CookingPot, CupSoda, Flame, Leaf, Milk, Newspaper, Plug, Recycle,
  ShoppingBag, Soup, TriangleAlert, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, type DragHandleProps } from '../../components/Card'
import { DATA_BASE } from '../weather/api'
import { useSettings } from '../../lib/settings'
import { useCachedData } from '../../lib/useCachedData'
import { useNow } from '../../lib/useNow'
import { addDays, calendarStatus, collectionsOn, iso, jdateOf, KIND_COLOR, TRASH, weekday, type JDate, type TrashKind } from './schedule'

interface TrashCheck {
  checked: string
  found: boolean
  url?: string
}

async function fetchCheck(signal: AbortSignal): Promise<TrashCheck | null> {
  try {
    const res = await fetch(`${DATA_BASE}/trash-check.json`, { signal })
    return res.ok ? ((await res.json()) as TrashCheck) : null
  } catch {
    return null
  }
}

const ICON: Record<TrashKind, LucideIcon> = {
  burnable: Flame,
  food: Apple,
  plastic: ShoppingBag,
  nonburnable: Coffee, // ceramics and other non-burnables
  pet: Milk,
  glass: BottleWine,
  garden: Leaf,
  hazardous: BatteryWarning,
  appliance: Plug,
  paper: Newspaper,
  aluminum: CupSoda,
  steel: Soup,
  metal: CookingPot,
}

/** Small colour-coded tag with the category's picture. */
function Tag({ kind }: { kind: TrashKind }) {
  const { t } = useTranslation()
  const Icon = ICON[kind]
  const c = KIND_COLOR[kind]
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs font-semibold"
      style={{ background: `${c}26`, boxShadow: `inset 0 0 0 1px ${c}55`, color: 'inherit' }}
    >
      <span className="grid h-5 w-5 place-items-center rounded-full text-white shadow-sm" style={{ background: `linear-gradient(145deg, ${c}, ${c}cc)` }}>
        <Icon size={12} strokeWidth={2.4} />
      </span>
      {t(`trash.kind.${kind}`)}
    </span>
  )
}

/** Larger picture tile for today / tomorrow. */
function Tile({ kind }: { kind: TrashKind }) {
  const { t } = useTranslation()
  const Icon = ICON[kind]
  const c = KIND_COLOR[kind]
  return (
    <span className="flex w-16 flex-col items-center gap-1 text-center">
      <span
        className="grid h-11 w-11 place-items-center rounded-2xl text-white"
        style={{ background: `linear-gradient(150deg, ${c}, ${c}b3)`, boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.45), 0 6px 14px -6px ${c}` }}
      >
        <Icon size={22} strokeWidth={2.1} />
      </span>
      <span className="text-[11px] leading-tight font-semibold">{t(`trash.kind.${kind}`)}</span>
    </span>
  )
}

export function TrashCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const now = useNow()
  const check = useCachedData('trash-check', fetchCheck, 12 * 3600e3)
  const today = jdateOf(now)
  const tomorrow = addDays(today, 1)
  const jstHour = new Date(now + 9 * 3600e3).getUTCHours()
  // After 3 pm the useful question is "what goes out tomorrow morning?"
  const evening = jstHour >= 15
  const status = calendarStatus(today)
  const dayName = (j: JDate) =>
    new Intl.DateTimeFormat(settings.lang === 'ja' ? 'ja-JP' : 'en-US', { weekday: 'short', month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(
      Date.UTC(j.y, j.m - 1, j.d),
    )

  const todayKinds = collectionsOn(today)
  const tomorrowKinds = collectionsOn(tomorrow)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i + 2))

  const block = (label: string, kinds: TrashKind[], highlight: boolean, past: boolean) => (
    <div className={`glass-inset space-y-2 p-3 ${highlight ? 'ring-2 ring-sky-400/60' : ''} ${past ? 'opacity-60' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{label}</p>
      {kinds.length ? (
        <div className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <Tile key={k} kind={k} />
          ))}
        </div>
      ) : (
        <p className="py-3 text-sm opacity-60">{t('trash.nothing')}</p>
      )}
    </div>
  )

  return (
    <Card title={t('cards.trash')} icon={<Recycle size={18} />} handle={handle}>
      <div className="space-y-3">
        {check.data?.found && (
          <p className="flex items-start gap-2 rounded-2xl bg-sky-500/15 p-3 text-sm">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {t('trash.newCalendar')}
          </p>
        )}
        {!check.data?.found && status !== 'ok' && (
          <p className="flex items-start gap-2 rounded-2xl bg-amber-500/15 p-3 text-sm">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            {status === 'expired' ? t('trash.expired') : t('trash.endingSoon', { date: TRASH.validTo })}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {block(`${t('trash.today')} · ${dayName(today)}`, todayKinds, !evening && todayKinds.length > 0, evening)}
          {block(`${t('trash.tomorrow')} · ${dayName(tomorrow)}`, tomorrowKinds, evening && tomorrowKinds.length > 0, false)}
        </div>
        <p className="text-xs opacity-75">
          {evening && tomorrowKinds.length > 0 ? t('trash.tonightReminder', { time: TRASH.collectBy }) : t('trash.outBy', { time: TRASH.collectBy })}
        </p>
        <ul className="divide-y divide-slate-500/15 text-sm">
          {week.map((d) => {
            const kinds = collectionsOn(d)
            return (
              <li key={iso(d)} className={`flex items-center gap-3 py-1.5 ${weekday(d) === 0 ? 'opacity-60' : ''}`}>
                <span className="w-20 shrink-0 text-xs font-medium opacity-80">{dayName(d)}</span>
                {kinds.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {kinds.map((k) => (
                      <Tag key={k} kind={k} />
                    ))}
                  </span>
                ) : (
                  <span className="text-xs opacity-50">—</span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="text-[11px] opacity-60">{t('trash.groupNote')}</p>
      </div>
    </Card>
  )
}
