import { AnimatePresence, motion } from 'framer-motion'
import { Home, LocateFixed, MapPin, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { currentPosition, HOME, searchPlaces, type Place } from '../lib/location'
import { useSettings } from '../lib/settings'

async function placeFromPosition(lat: number, lon: number, lang: string): Promise<Place> {
  let name = `${lat.toFixed(2)}, ${lon.toFixed(2)}`
  let countryCode = ''
  let admin: string | undefined
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${lang}`,
    )
    if (res.ok) {
      const j = (await res.json()) as { city?: string; locality?: string; principalSubdivision?: string; countryCode?: string }
      name = j.city || j.locality || name
      admin = j.principalSubdivision
      countryCode = (j.countryCode ?? '').toUpperCase()
    }
  } catch {
    // Keep the coordinate label.
  }
  return {
    id: `here-${lat.toFixed(2)},${lon.toFixed(2)}`,
    name,
    admin,
    countryCode,
    lat,
    lon,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

export function PlaceSearch() {
  const { t, i18n } = useTranslation()
  const { settings, setPlace } = useSettings()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [status, setStatus] = useState<'' | 'locating' | 'failed'>('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (q.trim().length < 2) return setResults([])
    const id = window.setTimeout(() => {
      searchPlaces(q, i18n.language)
        .then(setResults)
        .catch(() => setResults([]))
    }, 300)
    return () => window.clearTimeout(id)
  }, [q, i18n.language])

  const choose = (p: Place) => {
    setPlace(p)
    setOpen(false)
    setQ('')
  }

  const locate = async () => {
    setStatus('locating')
    try {
      const { lat, lon } = await currentPosition()
      choose(await placeFromPosition(lat, lon, i18n.language))
      setStatus('')
    } catch {
      setStatus('failed')
    }
  }

  const p = settings.place
  const label = p.isHome ? t('search.home') : [p.name, p.admin].filter(Boolean).join(', ')

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex max-w-[60vw] items-center gap-1.5 rounded-full bg-white/40 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-white/60 sm:max-w-xs dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
      >
        {p.isHome ? <Home size={15} /> : <MapPin size={15} />}
        <span className="truncate">{label}</span>
        <Search size={14} className="opacity-60" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass absolute left-0 z-50 mt-2 w-[min(22rem,90vw)] p-3"
          >
            <div className="flex items-center gap-2 rounded-xl bg-white/70 px-3 py-2 dark:bg-white/10">
              <Search size={16} className="opacity-60" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('search.placeholder')}
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500"
              />
              <button onClick={() => setOpen(false)} aria-label="close">
                <X size={16} className="opacity-60" />
              </button>
            </div>
            <ul className="mt-2 max-h-72 space-y-0.5 overflow-y-auto text-sm">
              {results.map((r) => (
                <li key={r.id}>
                  <button onClick={() => choose(r)} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-white/50 dark:hover:bg-white/10">
                    <span className="font-medium">{r.name}</span>
                    <span className="ml-1 opacity-60">{[r.admin, r.country].filter(Boolean).join(', ')}</span>
                  </button>
                </li>
              ))}
              {q.trim().length >= 2 && results.length === 0 && <li className="px-2 py-1.5 opacity-60">{t('search.noResults')}</li>}
              {q.trim().length < 2 && (
                <>
                  <li>
                    <button onClick={() => choose(HOME)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/50 dark:hover:bg-white/10">
                      <Home size={15} /> {t('search.home')}
                    </button>
                  </li>
                  <li>
                    <button onClick={locate} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/50 dark:hover:bg-white/10">
                      <LocateFixed size={15} />
                      {status === 'locating' ? t('search.locating') : status === 'failed' ? t('search.locateFailed') : t('search.current')}
                    </button>
                  </li>
                  {settings.recentPlaces.length > 0 && (
                    <li className="px-2 pt-2 text-xs font-semibold uppercase opacity-60">{t('search.recent')}</li>
                  )}
                  {settings.recentPlaces.map((r) => (
                    <li key={r.id}>
                      <button onClick={() => choose(r)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/50 dark:hover:bg-white/10">
                        <MapPin size={15} /> {r.name}
                        <span className="opacity-60">{r.country ?? r.admin}</span>
                      </button>
                    </li>
                  ))}
                </>
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
