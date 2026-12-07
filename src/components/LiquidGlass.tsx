import { useEffect } from 'react'

/**
 * Liquid glass support: a single "light source" that follows
 * the pointer (or the phone's tilt), and detection of browsers that can refract the backdrop.
 *
 * - Refraction (bending the sky behind cards, see LiquidLens.tsx) needs `backdrop-filter: url(#…)`, which only
 *   Chromium supports. Other browsers keep blur, rim light, tint and motion.
 * - The light angle is shared through CSS variables so every card's highlight agrees.
 */

export function supportsRefraction(): boolean {
  const ua = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }
  const chromium = ua.userAgentData?.brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) ?? false
  return chromium && CSS.supports('backdrop-filter', 'url(#x)')
}

/** Sets --light-x/--light-y (0–1) and --light-angle on <html>, eased toward the pointer or tilt. */
export function useGlassLight() {
  useEffect(() => {
    const root = document.documentElement
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let tx = 0.3
    let ty = 0.1
    let x = tx
    let y = ty
    let raf = 0
    const apply = () => {
      x += (tx - x) * 0.08
      y += (ty - y) * 0.08
      root.style.setProperty('--light-x', x.toFixed(3))
      root.style.setProperty('--light-y', y.toFixed(3))
      // Highlight angle: light comes from the pointer's side of the screen.
      const angle = (Math.atan2(y - 0.5, x - 0.5) * 180) / Math.PI + 90
      root.style.setProperty('--light-angle', `${angle.toFixed(1)}deg`)
      if (Math.abs(tx - x) > 0.001 || Math.abs(ty - y) > 0.001) raf = requestAnimationFrame(apply)
      else raf = 0
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(apply)
    }
    apply()
    if (reduce) return

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      tx = e.clientX / window.innerWidth
      ty = e.clientY / window.innerHeight
      kick()
    }
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      tx = Math.min(1, Math.max(0, 0.5 + e.gamma / 60))
      ty = Math.min(1, Math.max(0, 0.5 + (e.beta - 45) / 60))
      kick()
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('deviceorientation', onTilt, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('deviceorientation', onTilt)
      cancelAnimationFrame(raf)
    }
  }, [])
}
