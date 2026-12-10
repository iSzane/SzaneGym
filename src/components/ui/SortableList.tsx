import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToVerticalAxis } from './dndModifiers'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

interface Props<T extends { id: string }> {
  items: T[]
  onReorder: (orderedIds: string[]) => void
  renderItem: (item: T, handle: ReactNode) => ReactNode
  className?: string
}

/** Sortierbare Liste mit Griff (⋮⋮) – Drag & Drop per Finger, Maus oder Tastatur. */
export function SortableList<T extends { id: string }>({ items, onReorder, renderItem, className }: Props<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Optimistische Reihenfolge, bis die Datenbank die neue Reihenfolge liefert (kein Zurückspringen)
  const [pending, setPending] = useState<string[] | null>(null)
  useEffect(() => {
    setPending(null)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- neue Einträge aus der Datenbank → optimistische Reihenfolge verwerfen
  }, [items])
  const byId = new Map(items.map((i) => [i.id, i]))
  const shown = pending ? pending.map((id) => byId.get(id)).filter((i): i is T => !!i) : items

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = shown.map((i) => i.id)
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    setPending(next)
    onReorder(next)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
      <SortableContext items={shown.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {shown.map((item) => (
            <SortableRow key={item.id} id={item.id}>
              {(handle) => renderItem(item, handle)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function SortableRow({ id, children }: { id: string; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const handle = (
    <button
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      className="flex size-11 shrink-0 touch-none items-center justify-center text-muted"
      aria-label="Verschieben"
    >
      <GripVertical className="size-5" />
    </button>
  )
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10 opacity-90 shadow-xl' : undefined}
    >
      {children(handle)}
    </li>
  )
}
