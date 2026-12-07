import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettings } from '../lib/settings'
import type { DragHandleProps } from './Card'
import { layoutMasonry, type CardSize } from './masonry'

export interface CardDef {
  id: string
  /** normal = one column, wide = two columns, full = the whole row. */
  size: CardSize
  Component: ComponentType<{ handle: DragHandleProps }>
}

const GAP = 16

/** Columns by container width: phones 1, tablets/laptops 2, wide screens 3. */
const columnsFor = (w: number) => (w >= 1100 ? 3 : w >= 700 ? 2 : 1)

// Pointer first (stable while cards move), then overlap as a fallback.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  return hits.length ? hits : rectIntersection(args)
}

const noMove = () => null

function SortableCard({ def, style, ghost }: { def: CardDef; style: React.CSSProperties; ghost: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef } = useSortable({ id: def.id, strategy: noMove })
  return (
    <div ref={setNodeRef} data-card={def.id} style={style} className={ghost ? 'opacity-30' : ''}>
      <def.Component handle={{ attributes, listeners, setActivatorNodeRef }} />
    </div>
  )
}

export function Dashboard({ cards }: { cards: CardDef[] }) {
  const { t } = useTranslation()
  const { settings, update } = useSettings()
  const byId = new Map(cards.map((c) => [c.id, c]))
  const [dragOrder, setDragOrder] = useState<string[] | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const order = (dragOrder ?? settings.cardOrder).filter((id) => byId.has(id))
  const ordered = order.map((id) => byId.get(id)!)

  // Measure the container width and each card's natural height.
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [animate, setAnimate] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const next: Record<string, number> = {}
      let w: number | null = null
      for (const e of entries) {
        if (e.target === el) w = e.contentRect.width
        else {
          const id = (e.target as HTMLElement).dataset.card
          if (id) next[id] = (e.target as HTMLElement).offsetHeight
        }
      }
      if (w != null) setWidth(w)
      if (Object.keys(next).length) setHeights((h) => ({ ...h, ...next }))
    })
    ro.observe(el)
    el.querySelectorAll<HTMLElement>('[data-card]').forEach((c) => ro.observe(c))
    return () => ro.disconnect()
  }, [cards.length])

  const cols = columnsFor(width)
  const measured = width > 0 && ordered.every((c) => heights[c.id] != null)
  const layout = layoutMasonry(
    ordered.map((c) => ({ id: c.id, size: c.size, height: heights[c.id] ?? 0 })),
    cols,
    width,
    GAP,
  )

  // Turn on position animation only after the first real layout, so cards don't fly in from the corner.
  useLayoutEffect(() => {
    if (measured && !animate) requestAnimationFrame(() => setAnimate(true))
  }, [measured, animate])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id))
    setDragOrder(order)
  }
  // Reorder live while dragging; the masonry layout moves the other cards out of the way.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || active.id === over.id) return
    setDragOrder((o) => {
      const cur = o ?? order
      const from = cur.indexOf(String(active.id))
      const to = cur.indexOf(String(over.id))
      return from < 0 || to < 0 ? cur : arrayMove(cur, from, to)
    })
  }
  const finish = (save: boolean) => {
    if (save && dragOrder) update({ cardOrder: dragOrder })
    setDragOrder(null)
    setActiveId(null)
  }

  const active = activeId ? byId.get(activeId) : undefined
  const activeRect = activeId ? layout.rects[activeId] : undefined

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={() => finish(true)}
      onDragCancel={() => finish(false)}
    >
      <SortableContext items={order}>
        <div ref={box} className="relative" style={{ height: layout.height, opacity: measured ? 1 : 0 }}>
          {ordered.map((def) => {
            const r = layout.rects[def.id]
            return (
              <SortableCard
                key={def.id}
                def={def}
                ghost={def.id === activeId}
                style={{
                  position: 'absolute',
                  // left/top rather than transform: the drag library measures cards ignoring transforms.
                  left: r?.x ?? 0,
                  top: r?.y ?? 0,
                  width: r?.width ?? '100%',
                  transition: animate ? ['left', 'top', 'width'].map((p) => `${p} 380ms cubic-bezier(0.22, 1, 0.36, 1)`).join(', ') : undefined,
                }}
              />
            )
          })}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={{ duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
        {active && (
          // A light stand-in follows the pointer; the real card waits (faded) where it will land.
          <div
            style={{ width: activeRect?.width, height: heights[active.id] }}
            className="glass flex items-start p-5 text-sm font-semibold tracking-wide text-slate-700 uppercase shadow-2xl dark:text-slate-200"
          >
            {t(`cards.${active.id}`)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
