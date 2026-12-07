import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef } from 'react'
import { useSettings } from '../lib/settings'
import { useNow } from '../lib/useNow'
import { useWeather } from '../widgets/weather/WeatherContext'

type Phase = 'night' | 'dawn' | 'day' | 'dusk'
type Sky = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog'

const GRADIENTS: Record<Phase, Record<'clear' | 'cloudy' | 'wet', string[]>> = {
  day: {
    clear: ['#1767d0', '#3d9bf0', '#9bd8ff'],
    cloudy: ['#44566c', '#6f8299', '#a5b4c6'],
    wet: ['#26364a', '#3f5268', '#6c7d92'],
  },
  dawn: {
    clear: ['#27306f', '#b8668c', '#f5b36f'],
    cloudy: ['#2f3550', '#7b6479', '#c09a8c'],
    wet: ['#1f2738', '#4b4f63', '#7d7787'],
  },
  dusk: {
    clear: ['#1c1a4b', '#8b3a6c', '#f08a4b'],
    cloudy: ['#242338', '#5e4561', '#a07a74'],
    wet: ['#161a26', '#363a4d', '#5d5f70'],
  },
  night: {
    clear: ['#040714', '#0c1736', '#1b2a5a'],
    cloudy: ['#070a12', '#141a28', '#262e40'],
    wet: ['#05070c', '#0f141e', '#1c2230'],
  },
}

function skyFromCode(code: number | null, cloud: number | null, rainNow: number | null): Sky {
  if (rainNow != null && rainNow >= 0.3) return code != null && code >= 95 ? 'storm' : 'rain'
  if (code == null) return 'clear'
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  // Radar says dry right now in Japan: don't draw rain from the hourly model.
  if (code >= 51 && rainNow == null) return 'rain'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 3 || (cloud ?? 0) >= 70) return 'cloudy'
  return 'clear'
}

function phaseAt(now: number, sunrise: number | null, sunset: number | null): Phase {
  if (sunrise == null || sunset == null) return 'day'
  const W = 45 * 60e3
  if (Math.abs(now - sunrise) < W) return 'dawn'
  if (Math.abs(now - sunset) < W) return 'dusk'
  return now > sunrise && now < sunset ? 'day' : 'night'
}

function RainCanvas({ intensity, wind, snow }: { intensity: number; wind: number; snow: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let w = 0
    let h = 0
    const resize = () => {
      w = canvas.width = window.innerWidth * devicePixelRatio
      h = canvas.height = window.innerHeight * devicePixelRatio
    }
    resize()
    window.addEventListener('resize', resize)
    const count = Math.round(60 + intensity * 400)
    const slant = Math.max(-0.5, Math.min(0.5, wind / 80))
    const drops = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      len: (snow ? 2 + Math.random() * 3 : 10 + Math.random() * 18) * devicePixelRatio,
      v: (snow ? 1 + Math.random() * 1.5 : 12 + Math.random() * 10) * devicePixelRatio,
    }))
    let raf = 0
    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.strokeStyle = snow ? 'rgba(255,255,255,0.8)' : 'rgba(200,225,255,0.35)'
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = devicePixelRatio
      ctx.beginPath()
      for (const d of drops) {
        if (snow) {
          ctx.moveTo(d.x + d.len, d.y)
          ctx.arc(d.x, d.y, d.len, 0, Math.PI * 2)
        } else {
          ctx.moveTo(d.x, d.y)
          ctx.lineTo(d.x + slant * d.len, d.y + d.len)
        }
        d.y += d.v
        d.x += slant * d.v * (snow ? 0.5 : 1)
        if (d.y > h) {
          d.y = -d.len
          d.x = Math.random() * w
        }
        if (d.x > w) d.x = 0
        if (d.x < 0) d.x = w
      }
      if (snow) ctx.fill()
      else ctx.stroke()
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [intensity, wind, snow])
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />
}

export function Background() {
  const { settings } = useSettings()
  const { forecast, current, rainNow } = useWeather()
  const today = forecast.data?.daily[0]
  const now = useNow()
  const phase = phaseAt(now, today?.sunrise ?? null, today?.sunset ?? null)
  const sky = skyFromCode(current?.code ?? null, current?.cloud ?? null, rainNow)
  const set = sky === 'clear' ? 'clear' : sky === 'cloudy' || sky === 'fog' ? 'cloudy' : 'wet'
  const [a, b, c] = GRADIENTS[phase][set]
  const rainRate = rainNow ?? current?.precip ?? 0
  const cloudCover = sky === 'clear' ? Math.min(current?.cloud ?? 0, 40) : Math.max(current?.cloud ?? 70, 60)

  // Sun position across the sky (0 at sunrise, 1 at sunset).
  const sunT =
    today?.sunrise && today?.sunset ? Math.min(1, Math.max(0, (now - today.sunrise) / (today.sunset - today.sunrise))) : 0.5

  const stars = useMemo(
    () => Array.from({ length: 90 }, () => ({ x: Math.random() * 100, y: Math.random() * 65, s: Math.random() * 1.6 + 0.4, d: Math.random() * 4 })),
    [],
  )
  const clouds = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({ y: 5 + i * 9 + Math.random() * 6, w: 30 + Math.random() * 30, dur: 90 + Math.random() * 80, delay: -Math.random() * 120 })),
    [],
  )

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div
        className="absolute inset-0 transition-[background] duration-[2000ms]"
        style={{ background: `linear-gradient(180deg, ${a} 0%, ${b} 55%, ${c} 100%)` }}
      />
      {(phase === 'day' || phase === 'dawn' || phase === 'dusk') && sky === 'clear' && (
        <div
          className="absolute h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${10 + sunT * 80}%`,
            top: `${30 - Math.sin(sunT * Math.PI) * 22}%`,
            background: 'radial-gradient(circle, rgba(255,240,200,0.55) 0%, rgba(255,220,150,0.15) 30%, transparent 60%)',
          }}
        />
      )}
      {phase === 'night' && (sky === 'clear' || sky === 'cloudy') && (
        <div className="absolute inset-0" style={{ opacity: sky === 'clear' ? 1 : 0.25 }}>
          {stars.map((s, i) => (
            <motion.span
              key={i}
              className="absolute rounded-full bg-white"
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s }}
              animate={{ opacity: [0.2, 0.9, 0.2] }}
              transition={{ duration: 3 + s.d, repeat: Infinity, delay: s.d }}
            />
          ))}
        </div>
      )}
      <div className="absolute inset-0" style={{ opacity: cloudCover / 100 }}>
        {clouds.map((c, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full bg-white/30 blur-3xl"
            style={{ top: `${c.y}%`, width: `${c.w}vw`, height: `${c.w / 3}vw` }}
            initial={{ x: '-40vw' }}
            animate={{ x: '110vw' }}
            transition={{ duration: c.dur, repeat: Infinity, ease: 'linear', delay: c.delay }}
          />
        ))}
      </div>
      {sky === 'fog' && <div className="absolute inset-0 bg-slate-200/30 backdrop-blur-[2px]" />}
      {(sky === 'rain' || sky === 'storm' || sky === 'snow') && (
        <RainCanvas intensity={Math.min(1, rainRate / 10)} wind={current?.wind ?? 0} snow={sky === 'snow'} />
      )}
      {sky === 'storm' && (
        <motion.div
          className="absolute inset-0 bg-white"
          animate={{ opacity: [0, 0, 0.35, 0, 0.2, 0] }}
          transition={{ duration: 7, repeat: Infinity, times: [0, 0.9, 0.92, 0.94, 0.96, 1] }}
        />
      )}
      {settings.theme === 'light' && <div className="absolute inset-0 bg-white/35" />}
    </div>
  )
}
