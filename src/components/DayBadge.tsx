import { dayLabel } from '@/db/stats'
import { DayIcon, dayIconDef } from '@/lib/dayIcons'
import { labelStyle } from '@/lib/labelColors'

/**
 * Kennzeichen eines Trainingstags: das Symbol (falls gewählt), sonst das Kürzel – in der Farbe des Tags.
 * size: Kantenlänge in px (Symbol ≈ 60 % davon).
 */
export function DayBadge({
  day,
  size = 30,
  className = '',
}: {
  day: { name: string; shortLabel?: string; labelColor?: string; icon?: string }
  size?: number
  className?: string
}) {
  const hasIcon = !!dayIconDef(day.icon)
  return (
    <span
      className={`flex shrink-0 items-center justify-center font-extrabold ${className}`}
      style={{ ...labelStyle(day.labelColor), width: size, height: size, borderRadius: Math.round(size * 0.3), fontSize: Math.round(size * 0.37) }}
      aria-label={hasIcon ? `${dayIconDef(day.icon)!.label}` : undefined}
      role={hasIcon ? 'img' : undefined}
    >
      {hasIcon ? <DayIcon icon={day.icon} className="size-[62%]" /> : dayLabel(day)}
    </span>
  )
}
