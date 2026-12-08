import { Link, useNavigate } from 'react-router'
import { canGoBack } from '@/platform/backButton'
import { ChevronLeft, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { useSettings } from '@/db/settings'
import { Avatar } from './Avatar'

interface Props {
  title: ReactNode
  /** Kleine Zeile über dem Titel (z. B. Datum oder Planname) */
  eyebrow?: string
  /** Zurück-Ziel; ohne Angabe ist es eine Hauptseite mit großem Titel und Zahnrad */
  backTo?: string
  action?: ReactNode
  /** Hinweis-Symbol links neben dem Zahnrad (nur Hauptseiten) */
  alert?: ReactNode
}

export const headerButton = 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-muted active:bg-surface-2'

export function PageHeader({ title, eyebrow, backTo, action, alert }: Props) {
  const main = !backTo
  const settings = useSettings()
  const navigate = useNavigate()
  return (
    <header className={`sticky top-0 z-10 flex items-center gap-2.5 bg-bg/95 px-4 backdrop-blur ${main ? 'pt-4 pb-2.5' : 'pt-3.5 pb-2'}`}>
      {backTo && (
        <Link
          to={backTo}
          className={headerButton}
          aria-label="Zurück"
          // Wie die Android-Zurück-Taste: einen Schritt im Verlauf zurück (behält Filter, Tabs usw.).
          // Nur wenn die Seite direkt geöffnet wurde, führt der Link zu backTo.
          onClick={(e) => {
            if (!canGoBack()) return
            e.preventDefault()
            navigate(-1)
          }}
        >
          <ChevronLeft className="size-5" />
        </Link>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {eyebrow && <span className="truncate text-xs font-medium text-muted">{eyebrow}</span>}
        <h1 className={`truncate font-extrabold ${main ? 'text-[26px] tracking-tight' : 'text-[19px]'}`}>{title}</h1>
      </div>
      {action}
      {main && !action && alert}
      {main && !action && (
        settings?.avatar ? (
          <Link to="/settings" className="rounded-full active:opacity-80" aria-label="Einstellungen">
            <Avatar src={settings.avatar} name={settings.userName} size={44} />
          </Link>
        ) : (
          <Link to="/settings" className={headerButton.replace('text-muted', 'text-accent')} aria-label="Einstellungen">
            <Settings className="size-5" />
          </Link>
        )
      )}
    </header>
  )
}
