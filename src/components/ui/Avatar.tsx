import { User } from 'lucide-react'

/** Rundes Profilbild – ohne Bild die Initiale des Namens bzw. ein Symbol */
export function Avatar({ src, name, size = 44 }: { src?: string; name?: string; size?: number }) {
  const initial = name?.trim()[0]?.toUpperCase()
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 font-extrabold text-muted"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initial ?? <User style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  )
}
