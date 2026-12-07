import type { ComponentType, ReactNode } from 'react'

interface Props {
  icon: ComponentType<{ className?: string }>
  title: string
  text: string
  children?: ReactNode
}

export function EmptyState({ icon: Icon, title, text, children }: Props) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-surface-2">
        <Icon className="size-8 text-muted" />
      </div>
      <h2 className="mb-1 text-lg font-semibold">{title}</h2>
      <p className="mb-6 text-sm text-muted">{text}</p>
      {children}
    </div>
  )
}
