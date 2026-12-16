import clsx from 'clsx'
import { Loader2, X } from 'lucide-react'
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { initials } from '../lib/format'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold'

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: 'sm' | 'md' | 'lg' }
>(function Button({ variant = 'primary', loading, size = 'md', className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(btnClass(variant, size), className)}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
})

export function btnClass(variant: Variant = 'primary', size: 'sm' | 'md' | 'lg' = 'md') {
  return clsx(
    'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
    size === 'sm' && 'h-8 px-3.5 text-[13px]',
    size === 'md' && 'h-10 px-5 text-sm',
    size === 'lg' && 'h-12 px-7 text-[15px]',
    variant === 'primary' && 'bg-ink-900 text-white hover:bg-ink-800 shadow-sm shadow-ink-900/20',
    variant === 'gold' && 'bg-gold-400 text-ink-950 hover:bg-gold-500',
    variant === 'secondary' && 'border border-line bg-white text-ink-900 hover:border-ink-200 hover:bg-ink-50',
    variant === 'ghost' && 'text-ink-800 hover:bg-ink-50',
    variant === 'danger' && 'bg-red-50 text-red-700 hover:bg-red-100',
  )
}

const fieldBase =
  'w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink-950 placeholder:text-slate-400 transition focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-200/50'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={clsx(fieldBase, 'h-11', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={clsx(fieldBase, 'py-2.5 leading-relaxed', className)} {...rest} />
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={clsx(fieldBase, 'h-11 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27 fill=%27%2364748b%27%3E%3Cpath d=%27M5.5 7.5l4.5 4.5 4.5-4.5%27 stroke=%27%2364748b%27 stroke-width=%271.5%27 fill=%27none%27/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_12px_center] bg-no-repeat pr-10', className)} {...rest}>
      {children}
    </select>
  )
})

export function Field({
  label,
  hint,
  children,
  className,
  block,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  className?: string
  /** usa <div> em vez de <label> (para campos compostos com vários botões) */
  block?: boolean
}) {
  const Tag = block ? 'div' : 'label'
  return (
    <Tag className={clsx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-800">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </Tag>
  )
}

export function Badge({
  children,
  tone = 'ink',
  className,
}: {
  children: ReactNode
  tone?: 'ink' | 'gold' | 'green' | 'slate' | 'red' | 'blue'
  className?: string
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        tone === 'ink' && 'bg-ink-50 text-ink-800',
        tone === 'gold' && 'bg-gold-100 text-gold-700',
        tone === 'green' && 'bg-emerald-50 text-emerald-700',
        tone === 'slate' && 'bg-slate-100 text-slate-600',
        tone === 'red' && 'bg-red-50 text-red-700',
        tone === 'blue' && 'bg-sky-50 text-sky-700',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Avatar({
  name,
  src,
  size = 48,
  className,
}: {
  name: string
  src?: string | null
  size?: number
  className?: string
}) {
  if (src)
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={clsx('shrink-0 rounded-full object-cover ring-2 ring-white', className)}
      />
    )
  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={clsx(
        'flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-ink-800 to-ink-950 font-serif text-gold-200 ring-2 ring-white',
        className,
      )}
      aria-label={name}
    >
      {initials(name)}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={clsx('flex justify-center py-16', className)}>
      <Loader2 className="size-6 animate-spin text-gold-600" />
    </div>
  )
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-14 text-center">
      {icon && <div className="mb-3 text-gold-600">{icon}</div>}
      <p className="font-serif text-lg text-ink-900">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-950/40 p-4 backdrop-blur-sm sm:p-10" onMouseDown={onClose}>
      <div
        className={clsx('card w-full animate-fade-up p-6 sm:p-8', wide ? 'max-w-2xl' : 'max-w-lg')}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-2xl text-ink-900">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-ink-50" aria-label="Fechar">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Pagination({ page, total, perPage, onChange }: { page: number; total: number; perPage: number; onChange: (p: number) => void }) {
  const pages = Math.ceil(total / perPage)
  if (pages <= 1) return null
  return (
    <div className="mt-10 flex items-center justify-center gap-2">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Anterior
      </Button>
      <span className="px-3 text-sm text-slate-500">
        Página {page} de {pages}
      </span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Próxima
      </Button>
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm text-ink-800">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('relative h-6 w-11 rounded-full transition', checked ? 'bg-ink-900' : 'bg-slate-300')}
      >
        <span className={clsx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
      {label}
    </label>
  )
}
