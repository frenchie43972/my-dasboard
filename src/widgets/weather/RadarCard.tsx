import L from 'leaflet'
import { Pause, Play, Radar } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, type DragHandleProps } from '../../components/Card'
import { fmtTime } from '../../lib/format'
import { isJapan } from '../../lib/location'
import { useSettings } from '../../lib/settings'
import { JMA_SCALE, parseJmaTime, tileUrl } from './jma'
import { useWeather } from './WeatherContext'

interface Frame {
  t: number
  url: string
  observed: boolean
  maxNativeZoom: number
  minNativeZoom: number
}

interface RainViewerMaps {
  host: string
  radar: { past: { time: number; path: string }[]; nowcast?: { time: number; path: string }[] }
}

async function rainViewerFrames(): Promise<Frame[]> {
  const res = await fetch('https://api.rainviewer.com/public/weather-maps.json')
  if (!res.ok) throw new Error(`RainViewer ${res.status}`)
  const j = (await res.json()) as RainViewerMaps
  const toFrame = (f: { time: number; path: string }, observed: boolean): Frame => ({
    t: f.time * 1000,
    url: `${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,
    observed,
    maxNativeZoom: 7,
    minNativeZoom: 0,
  })
  return [...j.radar.past.map((f) => toFrame(f, true)), ...(j.radar.nowcast ?? []).map((f) => toFrame(f, false))]
}

export function RadarCard({ handle }: { handle: DragHandleProps }) {
  const { t } = useTranslation()
  const { settings } = useSettings()
  const { nowcast, forecast } = useWeather()
  const place = settings.place
  const japan = isJapan(place)
  const tz = forecast.data?.timezone ?? place.timezone
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const base = useRef<L.TileLayer | null>(null)
  const layers = useRef<L.TileLayer[]>([])
  const [frames, setFrames] = useState<Frame[]>([])
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [failed, setFailed] = useState(false)

  // Map setup and centring.
  useEffect(() => {
    if (!el.current) return
    if (!map.current) {
      map.current = L.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([place.lat, place.lon], 9)
    } else map.current.setView([place.lat, place.lon], japan ? 9 : 7)
    const marker = L.circleMarker([place.lat, place.lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#f43f5e', fillOpacity: 1 }).addTo(map.current)
    return () => {
      marker.remove()
    }
  }, [place.lat, place.lon, japan])

  // Base map follows the light/dark theme.
  useEffect(() => {
    if (!map.current) return
    base.current?.remove()
    // Esri grey canvas: keyless, worldwide, with dark and light versions.
    const style = settings.theme === 'dark' ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base'
    base.current = L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${style}/MapServer/tile/{z}/{y}/{x}`, {
      attribution: 'Base map © Esri, HERE, Garmin, © OpenStreetMap contributors',
      maxNativeZoom: 16,
      maxZoom: 12,
    }).addTo(map.current)
    base.current.bringToBack()
  }, [settings.theme])

  // Frames: JMA nowcast in Japan, RainViewer elsewhere.
  useEffect(() => {
    setFailed(false)
    if (japan) {
      const fs = nowcast.data?.frames ?? []
      setFrames(
        fs.map((f) => ({
          t: parseJmaTime(f.validtime),
          url: tileUrl(f, '{z}', '{x}', '{y}'),
          observed: f.basetime === f.validtime,
          maxNativeZoom: 10,
          minNativeZoom: 4,
        })),
      )
      return
    }
    let cancelled = false
    rainViewerFrames()
      .then((fs) => !cancelled && setFrames(fs))
      .catch(() => !cancelled && (setFrames([]), setFailed(true)))
    return () => {
      cancelled = true
    }
  }, [japan, nowcast.data, place.id])

  // One tile layer per frame, preloaded and hidden; animation only flips opacity.
  useEffect(() => {
    const m = map.current
    if (!m) return
    layers.current.forEach((l) => l.remove())
    layers.current = frames.map((f) =>
      L.tileLayer(f.url, { opacity: 0, maxNativeZoom: f.maxNativeZoom, minNativeZoom: f.minNativeZoom, maxZoom: 12, zIndex: 5 }).addTo(m),
    )
    const nowIdx = frames.findIndex((f) => !f.observed)
    setIdx(Math.max(0, nowIdx > 0 ? nowIdx - 1 : frames.length - 1))
    return () => {
      layers.current.forEach((l) => l.remove())
      layers.current = []
    }
  }, [frames])

  useEffect(() => {
    layers.current.forEach((l, i) => l.setOpacity(i === idx ? 0.75 : 0))
  }, [idx, frames])

  useEffect(() => {
    if (!playing || frames.length < 2) return
    const id = window.setInterval(() => setIdx((i) => (i + 1) % frames.length), 600)
    return () => window.clearInterval(id)
  }, [playing, frames.length])

  useEffect(() => {
    // Cards animate and can be dragged: keep Leaflet's idea of the map size current.
    const ro = new ResizeObserver(() => map.current?.invalidateSize())
    if (el.current) ro.observe(el.current)
    return () => {
      ro.disconnect()
      map.current?.remove()
      map.current = null
    }
  }, [])

  const frame = frames[idx]

  return (
    <Card title={t('cards.weather-radar')} icon={<Radar size={18} />} handle={handle}>
      <div className="flex h-full flex-col gap-2">
        <div className="relative overflow-hidden rounded-2xl">
          <div ref={el} className="h-72 w-full" />
          {failed && (
            <div className="absolute inset-0 z-[500] flex items-center justify-center bg-slate-900/40 text-sm text-white">{t('radar.unavailable')}</div>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs">
          <button className="glass-pill icon-btn h-8 w-8" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t('radar.pause') : t('radar.play')}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={idx}
            onChange={(e) => {
              setPlaying(false)
              setIdx(Number(e.target.value))
            }}
            className="flex-1 accent-sky-500"
            aria-label="frame"
          />
          <span className="w-24 text-right tabular-nums">
            {frame ? `${fmtTime(frame.t, tz, settings.lang)} ${frame.observed ? '' : '▸'}` : '–'}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
          {japan ? (
            <div className="flex items-center gap-0.5">
              {JMA_SCALE.map((s) => (
                <span key={s.band} className="flex flex-col items-center">
                  <span className="h-2 w-6" style={{ background: `rgb(${s.rgb.join(',')})` }} />
                  <span>{s.band}</span>
                </span>
              ))}
              <span className="ml-1">{t('radar.legend')}</span>
            </div>
          ) : (
            <span />
          )}
          <span>{japan ? t('radar.jma') : t('radar.global')}</span>
        </div>
      </div>
    </Card>
  )
}
