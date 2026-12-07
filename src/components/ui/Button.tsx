import { Link, type LinkProps } from 'react-router'
import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary'

const base =
  'inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 text-base font-semibold active:scale-[0.98] transition'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-bg',
  secondary: 'bg-surface-2 text-text border border-border',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />
}

export function ButtonLink({ variant = 'primary', className = '', ...props }: LinkProps & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />
}
