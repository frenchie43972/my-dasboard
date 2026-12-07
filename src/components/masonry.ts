// Masonry layout: each card keeps its natural height and drops into the shortest column.
// Pure so it can be tested; Dashboard.tsx measures and positions.

export type CardSize = 'normal' | 'wide' | 'full'

export interface Rect {
  x: number
  y: number
  width: number
}

export function layoutMasonry(
  items: { id: string; size: CardSize; height: number }[],
  cols: number,
  width: number,
  gap: number,
): { rects: Record<string, Rect>; height: number } {
  const colW = (width - gap * (cols - 1)) / cols
  const tops = Array<number>(cols).fill(0)
  const rects: Record<string, Rect> = {}
  for (const it of items) {
    const span = it.size === 'full' ? cols : it.size === 'wide' ? Math.min(2, cols) : 1
    // Pick the start column whose spanned columns are lowest (leftmost on ties).
    let best = 0
    let bestTop = Infinity
    for (let c = 0; c + span <= cols; c++) {
      const top = Math.max(...tops.slice(c, c + span))
      if (top < bestTop - 0.5) {
        best = c
        bestTop = top
      }
    }
    rects[it.id] = { x: best * (colW + gap), y: bestTop, width: colW * span + gap * (span - 1) }
    for (let c = best; c < best + span; c++) tops[c] = bestTop + it.height + gap
  }
  return { rects, height: Math.max(0, Math.max(...tops) - gap) }
}
