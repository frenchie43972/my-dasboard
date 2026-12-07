import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { ComponentType } from 'react'
import { useSettings } from '../lib/settings'
import type { DragHandleProps } from './Card'

export interface CardDef {
  id: string
  /** Tailwind classes for how many grid columns the card spans. */
  span: string
  Component: ComponentType<{ handle: DragHandleProps }>
}

function SortableCard({ def }: { def: CardDef }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: def.id,
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 30 : undefined }}
      className={`${def.span} ${isDragging ? 'opacity-80 drop-shadow-2xl' : ''}`}
    >
      <def.Component handle={{ attributes, listeners, setActivatorNodeRef }} />
    </div>
  )
}

export function Dashboard({ cards }: { cards: CardDef[] }) {
  const { settings, update } = useSettings()
  const byId = new Map(cards.map((c) => [c.id, c]))
  const ordered = settings.cardOrder.map((id) => byId.get(id)).filter((c): c is CardDef => !!c)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = settings.cardOrder.indexOf(String(active.id))
    const to = settings.cardOrder.indexOf(String(over.id))
    update({ cardOrder: arrayMove(settings.cardOrder, from, to) })
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ordered.map((c) => c.id)} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ordered.map((def) => (
            <SortableCard key={def.id} def={def} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
