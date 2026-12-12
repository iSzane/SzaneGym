import { Check, X } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { DayBadge } from '@/components/DayBadge'
import { setDayIcon } from '@/db/plans'
import type { PlanDay } from '@/db/types'
import { DAY_ICON_GROUPS } from '@/lib/dayIcons'
import { DEFAULT_LABEL_COLOR } from '@/lib/labelColors'

/** Symbolkatalog: Fokus des Trainingstags auswählen */
export function DayIconSheet({ day, open, onClose }: { day: PlanDay; open: boolean; onClose: () => void }) {
  const color = day.labelColor ?? DEFAULT_LABEL_COLOR
  const choose = (icon: string | undefined) => {
    void setDayIcon(day.id, icon)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Symbol des Tags">
      <div className="mb-4 flex items-center gap-3">
        <DayBadge day={day} size={48} />
        <p className="flex-1 text-sm text-muted">Zeigt auf einen Blick, worauf der Tag zielt. Die Farbe kommt von „Farbe des Kürzels“.</p>
      </div>
      {DAY_ICON_GROUPS.map((group) => (
        <section key={group.title} className="mb-4">
          <h3 className="mb-2 px-1 text-[10px] font-bold tracking-wider text-muted uppercase">{group.title}</h3>
          <div className="grid grid-cols-4 gap-2">
            {group.icons.map(({ key, label, Icon }) => {
              const selected = day.icon === key
              return (
                <button
                  key={key}
                  onClick={() => choose(key)}
                  aria-pressed={selected}
                  aria-label={label}
                  className={`relative flex h-[74px] flex-col items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-1 active:opacity-80 ${selected ? 'shadow-[inset_0_0_0_2px_var(--color-text)]' : ''}`}
                >
                  <span style={{ color: selected ? color : undefined }} className={selected ? '' : 'text-text'}>
                    <Icon className="size-9" />
                  </span>
                  <span className="w-full truncate text-center text-[11px] font-semibold text-muted">{label}</span>
                  {selected && <Check className="absolute top-1 right-1 size-3.5" />}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {day.icon && (
        <button onClick={() => choose(undefined)} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 font-semibold text-muted">
          <X className="size-4" /> Kein Symbol (Kürzel zeigen)
        </button>
      )}
    </Sheet>
  )
}
