import { NavLink, Outlet, useLocation } from 'react-router'
import { ClipboardList, Dumbbell, HeartPulse, History, TrendingUp } from 'lucide-react'
import { useEffect, useRef, type ComponentType } from 'react'
import { MuscleIcon } from '@/components/MuscleIcon'
import { UpdatePrompt } from './UpdatePrompt'
import { ShareRetryHost } from '@/components/ui/ShareRetryHost'
import { ToastHost } from '@/components/ui/Toast'
import { useIncomingShare } from '@/platform/incoming'
import { useAndroidBackButton } from '@/platform/backButton'
import { useSettings } from '@/db/settings'
import { Tutorial } from '@/features/onboarding/Tutorial'
import { BackupReminder } from '@/features/onboarding/BackupReminder'
import { useWhatsNew, WhatsNewSheet } from '@/features/onboarding/WhatsNew'
import { startTutorial, useTutorial } from '@/features/onboarding/tutorialStore'

const TABS: { to: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { to: '/', label: 'Training', icon: Dumbbell },
  { to: '/history', label: 'Historie', icon: History },
  { to: '/plans', label: 'Pläne', icon: ClipboardList },
  { to: '/muscles', label: 'Muskeln', icon: MuscleIcon },
  { to: '/progress', label: 'Fortschritt', icon: TrendingUp },
]
const CARDIO_TAB = { to: '/cardio', label: 'Ausdauer', icon: HeartPulse }

export function AppLayout() {
  useIncomingShare()
  useAndroidBackButton()
  const { pathname } = useLocation()
  const settings = useSettings()
  const tabs = settings?.showCardio ? [...TABS, CARDIO_TAB] : TABS
  const mainRef = useRef<HTMLElement>(null)
  // Gym-Modus ist Vollbild – ohne Tab-Leiste
  const fullscreen = pathname.startsWith('/workout')
  const tutorialOpen = useTutorial((s) => s.open)
  const tutorialPending = !!settings && settings.tutorialDone !== true
  // Fenster auf der Startseite nacheinander: Rundgang, dann Neuerungen, dann Backup-Erinnerung
  const home = pathname === '/' && !tutorialOpen && !tutorialPending
  const whatsNew = useWhatsNew()
  // Erster Start: Rundgang anbieten (nicht mitten im Training)
  useEffect(() => {
    if (tutorialPending && !fullscreen) startTutorial()
  }, [tutorialPending, fullscreen])
  // Beim Seitenwechsel nach oben scrollen
  // (Block statt Ausdruck: scrollTo() liefert in neuen Browsern ein Promise – das darf ein Effect nicht zurückgeben)
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- bei jedem Seitenwechsel nach oben scrollen
  }, [pathname])

  return (
    <div className="flex h-full flex-col">
      <main ref={mainRef} className="pt-safe flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-lg flex-col">
          <Outlet />
        </div>
      </main>
      <ToastHost />
      <ShareRetryHost />
      <UpdatePrompt />
      <Tutorial />
      <WhatsNewSheet notes={whatsNew.notes} open={home && !!settings} onClose={whatsNew.close} />
      <BackupReminder enabled={home && whatsNew.notes.length === 0} />
      {!fullscreen && (
        <nav className="pb-safe border-t border-surface-2 bg-[#0f1215]">
          <ul className="mx-auto flex max-w-lg">
            {tabs.map(({ to, label, icon: Icon }) => (
              <li key={to} className="flex-1">
                <NavLink
                  to={to}
                  end={to === '/'}
                  // Tab-Wechsel ersetzen den Verlaufseintrag – „Zurück“ wandert so nicht durch alle Tabs
                  replace
                  className={({ isActive }) =>
                    `flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-accent' : 'text-muted'}`
                  }
                >
                  <Icon className="size-[22px]" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
