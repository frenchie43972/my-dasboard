import { useEffect, useId, useRef, type RefObject } from 'react'

/**
 * Makes a card behave like the surface of clear water: moving the pointer (or a finger) through
 * it leaves a wake of ripples. The card's content wobbles under the ripples as if seen through
 * water, and light glints off the wave crests.
 *
 * - A small height-field wave simulation (one cell every 7px) runs only while there are ripples.
 * - Glints: drawn on a low-resolution canvas over the card, scaled up smoothly (every browser).
 * - Wobble: the same waves become an SVG displacement map on the card's content (`filter: url()`).
 *   The filter is removed when the water is still, so text stays crisp.
 */

const CELL = 7
// Strong damping: the wake stays close to the pointer and settles within about half a second.
const DAMPING = 0.9
/** Highest a wave may get, so fast strokes don't saturate into noise. */
const MAX = 20

export function WaterSurface({ host, content }: { host: RefObject<HTMLElement | null>; content: RefObject<HTMLElement | null> }) {
  const fid = `water${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const glint = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = host.current
    const inner = content.current
    const canvas = glint.current
    if (!el || !inner || !canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    const mapCanvas = document.createElement('canvas')
    const mctx = mapCanvas.getContext('2d')
    const feImage = document.getElementById(`${fid}-i`)
    const feDisp = document.getElementById(`${fid}-d`)
    if (!ctx || !mctx) return

    let W = 0
    let H = 0
    let cur = new Float32Array(0)
    let prev = new Float32Array(0)
    let shade: ImageData | null = null
    let map: ImageData | null = null
    let raf = 0
    let frameNo = 0
    let last: { x: number; y: number; t: number } | null = null

    const size = () => {
      const w = Math.max(1, Math.ceil(el.clientWidth / CELL) + 2)
      const h = Math.max(1, Math.ceil(el.clientHeight / CELL) + 2)
      if (w === W && h === H) return
      W = w
      H = h
      cur = new Float32Array(W * H)
      prev = new Float32Array(W * H)
      canvas.width = mapCanvas.width = W
      canvas.height = mapCanvas.height = H
      canvas.style.width = `${W * CELL}px`
      canvas.style.height = `${H * CELL}px`
      shade = ctx.createImageData(W, H)
      map = mctx.createImageData(W, H)
    }

    const drop = (px: number, py: number, amount: number) => {
      const cx = Math.round(px / CELL) + 1
      const cy = Math.round(py / CELL) + 1
      // A smooth dimple (cosine falloff) avoids grid-sized noise in the waves.
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx
          const y = cy + dy
          const r = Math.hypot(dx, dy) / 2.5
          if (r >= 1 || x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue
          const i = y * W + x
          cur[i] = Math.max(-MAX, Math.min(MAX, cur[i] - amount * 0.5 * (1 + Math.cos(Math.PI * r))))
        }
      }
    }

    const render = () => {
      if (!shade || !map) return
      const s = shade.data
      const m = map.data
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x
          // Slopes over two cells each way: smoother light than neighbour-only differences.
          const dx = ((cur[i + 1] ?? 0) - (cur[i - 1] ?? 0) + ((cur[i + 2] ?? 0) - (cur[i - 2] ?? 0)) * 0.5) * 0.5
          const dy = ((cur[i + W] ?? 0) - (cur[i - W] ?? 0) + ((cur[i + 2 * W] ?? 0) - (cur[i - 2 * W] ?? 0)) * 0.5) * 0.5
          // Light from the upper left: slopes facing it glint, slopes facing away darken slightly.
          const light = -dx * 0.6 - dy * 0.8
          const o = i * 4
          if (light > 0) {
            s[o] = s[o + 1] = s[o + 2] = 255
            s[o + 3] = Math.min(140, light * light * 3)
          } else {
            s[o] = 20
            s[o + 1] = 40
            s[o + 2] = 70
            s[o + 3] = Math.min(55, light * light * 0.6)
          }
          m[o] = 128 + Math.max(-127, Math.min(127, dx * 8))
          m[o + 1] = 128 + Math.max(-127, Math.min(127, dy * 8))
          m[o + 2] = 128
          m[o + 3] = 255
        }
      }
      ctx.putImageData(shade, 0, 0)
      // Refresh the wobble map every other frame; it is the costlier step.
      if (feImage && frameNo % 2 === 0) {
        mctx.putImageData(map, 0, 0)
        feImage.setAttribute('href', mapCanvas.toDataURL())
        feImage.setAttribute('width', String(W * CELL))
        feImage.setAttribute('height', String(H * CELL))
      }
    }

    const step = () => {
      frameNo++
      let energy = 0
      const next = prev
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x
          const v = ((cur[i - 1] + cur[i + 1] + cur[i - W] + cur[i + W]) / 2 - next[i]) * DAMPING
          next[i] = v
          energy += Math.abs(v)
        }
      }
      prev = cur
      cur = next
      render()
      if (energy > 2) raf = requestAnimationFrame(step)
      else stop()
    }

    const start = () => {
      if (raf) return
      inner.style.filter = feImage ? `url(#${fid})` : ''
      canvas.style.opacity = '1'
      raf = requestAnimationFrame(step)
    }
    const stop = () => {
      raf = 0
      cur.fill(0)
      prev.fill(0)
      ctx.clearRect(0, 0, W, H)
      canvas.style.opacity = '0'
      inner.style.filter = ''
      feDisp?.setAttribute('scale', '14')
    }

    // Drag a "finger" through the water from the last point to this one.
    const through = (clientX: number, clientY: number) => {
      size()
      const r = el.getBoundingClientRect()
      const x = clientX - r.left
      const y = clientY - r.top
      const now = performance.now()
      if (last && now - last.t < 120) {
        const dist = Math.hypot(x - last.x, y - last.y)
        const speed = dist / Math.max(8, now - last.t)
        const steps = Math.max(1, Math.round(dist / CELL))
        const amount = Math.min(9, 4 + speed * 5)
        for (let k = 1; k <= steps; k++) drop(last.x + ((x - last.x) * k) / steps, last.y + ((y - last.y) * k) / steps, amount / Math.sqrt(steps))
      } else {
        drop(x, y, 4)
      }
      last = { x, y, t: now }
      start()
    }

    const onPointer = (e: PointerEvent) => through(e.clientX, e.clientY)
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t) through(t.clientX, t.clientY)
    }
    const onLeave = () => {
      last = null
    }
    el.addEventListener('pointermove', onPointer, { passive: true })
    el.addEventListener('touchmove', onTouch, { passive: true })
    el.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      el.removeEventListener('pointermove', onPointer)
      el.removeEventListener('touchmove', onTouch)
      el.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(raf)
      inner.style.filter = ''
    }
  }, [host, content, fid])

  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        <defs>
          <filter id={fid} x="-2%" y="-2%" width="104%" height="104%" colorInterpolationFilters="sRGB">
            <feImage id={`${fid}-i`} x="-7" y="-7" width="1" height="1" preserveAspectRatio="none" result="map" />
            <feDisplacementMap id={`${fid}-d`} in="SourceGraphic" in2="map" scale="14" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <span className="water-clip" aria-hidden>
        <canvas ref={glint} className="water-glint" />
      </span>
    </>
  )
}
