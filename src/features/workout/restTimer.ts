import { useEffect, useState } from 'react'
import { create } from 'zustand'

interface RestState {
  /** Zeitpunkt (ms), an dem die Pause endet – null = keine Pause */
  endsAt: number | null
  total: number
  start: (seconds: number) => void
  add: (seconds: number) => void
  stop: () => void
}

const KEY = 'szanegym.rest'

function load(): Pick<RestState, 'endsAt' | 'total'> {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const v = JSON.parse(raw) as { endsAt: number; total: number }
      if (v.endsAt > Date.now()) return v
    }
  } catch {
    /* ignorieren */
  }
  return { endsAt: null, total: 0 }
}

function save(endsAt: number | null, total: number) {
  try {
    if (endsAt) localStorage.setItem(KEY, JSON.stringify({ endsAt, total }))
    else localStorage.removeItem(KEY)
  } catch {
    /* ignorieren */
  }
}

/** Pausentimer – überlebt Neuladen/App-Wechsel, weil nur der Endzeitpunkt gespeichert wird. */
export const useRestTimer = create<RestState>((set, get) => ({
  ...load(),
  start: (seconds) => {
    const endsAt = Date.now() + seconds * 1000
    save(endsAt, seconds)
    set({ endsAt, total: seconds })
  },
  add: (seconds) => {
    const { endsAt, total } = get()
    if (!endsAt) return
    const next = Math.max(Date.now(), endsAt + seconds * 1000)
    save(next, total + seconds)
    set({ endsAt: next, total: Math.max(1, total + seconds) })
  },
  stop: () => {
    save(null, 0)
    set({ endsAt: null, total: 0 })
  },
}))

/** Aktuelle Uhrzeit, aktualisiert im angegebenen Intervall */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** Bildschirm während des Trainings anlassen. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
        if (cancelled) void lock.release()
      } catch {
        /* z. B. Akku-Sparmodus */
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}
