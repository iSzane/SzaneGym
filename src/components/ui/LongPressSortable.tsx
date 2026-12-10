import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { restrictToVerticalAxis } from './dndModifiers'

/** Props, die das Element bekommt, an dem man zum Verschieben gedrückt hält */
export type DragProps = { ref: (el: HTMLElement | null) => void; style: CSSProperties } & Record<string, unknown>

interface Props<T extends { id: string }> {
  items: T[]
  onReorder: (orderedIds: string[]) => void
  renderItem: (item: T, drag: DragProps) => ReactNode
  /** true, solange gerade eine Zeile gezogen wird (z. B. um große Karten kurz einzuklappen) */
  onDraggingChange?: (dragging: boolean) => void
  className?: string
}

/** Sortierbare Liste: Zeile ~0,3 s gedrückt halten, dann verschieben. Kurzes Tippen und Scrollen bleiben normal. */
export function LongPressSortable<T extends { id: string }>({ items, onReorder, renderItem, onDraggingChange, className }: Props<T>) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )
  const [pending, setPending] = useState<string[] | null>(null)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- neue Einträge aus der Datenbank → optimistische Reihenfolge verwerfen
  useEffect(() => setPending(null), [items])
  const byId = new Map(items.map((i) => [i.id, i]))
  const shown = pending ? pending.map((id) => byId.get(id)).filter((i): i is T => !!i) : items

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    onDraggingChange?.(false)
    if (!over || active.id === over.id) return
    const ids = shown.map((i) => i.id)
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    setPending(next)
    onReorder(next)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => {
        onDraggingChange?.(true)
      }}
      onDragEnd={onDragEnd}
      onDragCancel={() => onDraggingChange?.(false)}
      modifiers={[restrictToVerticalAxis]}
    >
      <SortableContext items={shown.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {shown.map((item) => (
            <Row key={item.id} id={item.id}>
              {(drag) => renderItem(item, drag)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function Row({ id, children }: { id: string; children: (drag: DragProps) => ReactNode }) {
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const drag = {
    ...listeners,
    ref: setActivatorNodeRef,
    style: { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as CSSProperties,
  } as DragProps
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10 opacity-90 shadow-xl' : undefined}
    >
      {children(drag)}
    </li>
  )
}
