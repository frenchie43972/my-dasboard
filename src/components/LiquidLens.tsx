import { useEffect, useMemo, useRef } from 'react'
import { useSettings } from '../lib/settings'

/**
 * A drop of liquid glass that follows the pointer (or a finger) and bends the live page under it:
 * mild magnification in the middle, strong bending at the rim, colour fringing at the edge, and a
 * stretch in the direction of travel so it feels liquid.
 *
 * Bending needs `backdrop-filter: url(#…)` (Chrome, Edge, Android). Safari and Firefox get the same
 * drop as frosted glass without the bending.
 */

const SIZE = 150

/** Displacement map for a domed lens. Red = horizontal shift, green = vertical, 128 = none. */
function lensMap(): string {
  const n = 256
  const c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')
  if (!ctx) return ''
  const img = ctx.createImageData(n, n)
  const mid = (n - 1) / 2
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const nx = (x - mid) / mid
      const ny = (y - mid) / mid
      const r = Math.hypot(nx, ny)
      let dx = 0
      let dy = 0
      if (r < 1 && r > 0) {
        // Sample toward the centre (magnifies); gentle in the middle, steep near the rim.
        const rim = Math.min(1, Math.max(0, (r - 0.55) / 0.45))
        const m = 0.28 * r + 0.72 * rim * rim * rim
        dx = (-nx / r) * m
        dy = (-ny / r) * m
      }
      const i = (y * n + x) * 4
      img.data[i] = 128 + dx * 127
      img.data[i + 1] = 128 + dy * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL()
}

function canRefract(): boolean {
  const ua = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }
  const chromium = ua.userAgentData?.brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) ?? false
  return chromium && CSS.supports('backdrop-filter', 'url(#liquid-lens)')
}

/** SVG filter: the same displacement three times at slightly different strengths, one per colour channel. */
function LensFilter({ map }: { map: string }) {
  const channel = (scale: number, keep: 'r' | 'g' | 'b', name: string) => (
    <>
      <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" result={`${name}d`} />
      <feColorMatrix
        in={`${name}d`}
        type="matrix"
        values={
          keep === 'r'
            ? '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'
            : keep === 'g'
              ? '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'
              : '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'
        }
        result={name}
      />
    </>
  )
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id="liquid-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage href={map} x="0" y="0" width={SIZE} height={SIZE} preserveAspectRatio="none" result="map" />
          {channel(95, 'r', 'cr')}
          {channel(100, 'g', 'cg')}
          {channel(105, 'b', 'cb')}
          <feBlend in="cr" in2="cg" mode="screen" result="rg" />
          <feBlend in="rg" in2="cb" mode="screen" />
        </filter>
      </defs>
    </svg>
  )
}

export function LiquidLens() {
  const { settings } = useSettings()
  const mode = settings.lens
  const el = useRef<HTMLDivElement>(null)
  const map = useMemo(() => (mode === 'off' ? '' : lensMap()), [mode])
  const refract = useMemo(() => canRefract(), [])

  useEffect(() => {
    const node = el.current
    if (!node || mode === 'off') return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let tx = -500
    let ty = -500
    let x = tx
    let y = ty
    let vx = 0
    let vy = 0
    let shown = 0 // 0–1, eased
    let want = 0
    let pressed = false
    let idle = 0
    let raf = 0

    const frame = () => {
      // Spring toward the target: a little lag and overshoot reads as liquid.
      const k = reduce ? 1 : 0.22
      const d = reduce ? 0 : 0.62
      vx = (vx + (tx - x) * k) * d
      vy = (vy + (ty - y) * k) * d
      x += reduce ? tx - x : vx
      y += reduce ? ty - y : vy
      shown += (want - shown) * 0.18
      const speed = Math.hypot(vx, vy)
      const stretch = Math.min(0.28, speed * 0.012)
      const angle = Math.atan2(vy, vx)
      const s = 0.55 + 0.45 * shown
      node.style.opacity = shown.toFixed(3)
      node.style.transform =
        `translate(${x - SIZE / 2}px, ${y - SIZE / 2}px) rotate(${angle}rad) ` +
        `scale(${(s * (1 + stretch)).toFixed(3)}, ${(s * (1 - stretch * 0.55)).toFixed(3)}) rotate(${-angle}rad)`
      const moving = speed > 0.05 || Math.abs(want - shown) > 0.01
      raf = moving ? requestAnimationFrame(frame) : 0
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const show = (on: boolean) => {
      want = on ? 1 : 0
      kick()
    }
    const goIdle = () => {
      clearTimeout(idle)
      idle = window.setTimeout(() => !pressed && show(false), 1600)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      tx = e.clientX
      ty = e.clientY
      if (mode === 'hover' || pressed) {
        show(true)
        goIdle()
      }
      kick()
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      pressed = true
      if (mode === 'press') show(true)
    }
    const onUp = () => {
      pressed = false
      if (mode === 'press') show(false)
      else goIdle()
    }
    // Fingers: show the drop just above the finger so it isn't hidden, while touching.
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!t) return
      tx = t.clientX
      ty = t.clientY - SIZE * 0.75
      if (e.type === 'touchstart') {
        x = tx
        y = ty
      }
      pressed = true
      show(true)
    }
    const onTouchEnd = () => {
      pressed = false
      show(false)
    }
    const onLeave = () => show(false)

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    window.addEventListener('touchstart', onTouch, { passive: true })
    window.addEventListener('touchmove', onTouch, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('touchstart', onTouch)
      window.removeEventListener('touchmove', onTouch)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      cancelAnimationFrame(raf)
      clearTimeout(idle)
    }
  }, [mode])

  if (mode === 'off') return null
  return (
    <>
      {refract && <LensFilter map={map} />}
      <div ref={el} className={`liquid-lens ${refract ? 'liquid-lens-refract' : ''}`} style={{ width: SIZE, height: SIZE, opacity: 0 }} aria-hidden>
        <span className="liquid-lens-shine" />
      </div>
    </>
  )
}
