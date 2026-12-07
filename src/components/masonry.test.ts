import { describe, expect, it } from 'vitest'
import { layoutMasonry } from './masonry'

describe('masonry layout', () => {
  it('drops cards into the shortest column', () => {
    const { rects, height } = layoutMasonry(
      [
        { id: 'a', size: 'normal', height: 300 },
        { id: 'b', size: 'normal', height: 100 },
        { id: 'c', size: 'normal', height: 100 },
      ],
      2,
      1000,
      20,
    )
    expect(rects.a).toEqual({ x: 0, y: 0, width: 490 })
    expect(rects.b).toEqual({ x: 510, y: 0, width: 490 })
    expect(rects.c).toEqual({ x: 510, y: 120, width: 490 }) // under b, not under the tall a
    expect(height).toBe(300)
  })
  it('places full-width cards below everything above them', () => {
    const { rects } = layoutMasonry(
      [
        { id: 'a', size: 'normal', height: 300 },
        { id: 'b', size: 'normal', height: 100 },
        { id: 'w', size: 'full', height: 50 },
      ],
      3,
      320,
      10,
    )
    expect(rects.w).toEqual({ x: 0, y: 310, width: 320 })
  })
  it('stacks everything in one column on phones', () => {
    const { rects } = layoutMasonry(
      [
        { id: 'a', size: 'wide', height: 100 },
        { id: 'b', size: 'normal', height: 100 },
      ],
      1,
      360,
      16,
    )
    expect(rects.a.width).toBe(360)
    expect(rects.b).toEqual({ x: 0, y: 116, width: 360 })
  })
})
