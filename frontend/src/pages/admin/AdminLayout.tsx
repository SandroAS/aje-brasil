import clsx from 'clsx'
import { BookOpen, ExternalLink, Home, Landmark, LogOut, MapPinned, Menu, Newspaper, Settings, UserCircle, Users, UsersRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router'
import { Logo } from '../../components/Layout'
import { Avatar, Spinner } from '../../components/ui'
import type { Role } from '../../lib/api'
import { hasRole, useLogout, useMe } from '../../lib/auth'
import { ROLES } from '../../lib/format'

const NAV: { to: string; label: string; icon: typeof Home; min: Role; end?: boolean }[] = [
  { to: '/painel', label: 'Visão geral', icon: Home, min: 'MEMBER', end: true },
  { to: '/painel/publicacoes', label: 'Publicações', icon: Newspaper, min: 'MEMBER' },
  { to: '/painel/acervo', label: 'Acervo', icon: BookOpen, min: 'ADMIN' },
  { to: '/painel/pessoas', label: 'Pessoas e mandatos', icon: UsersRound, min: 'ADMIN' },
  { to: '/painel/estados', label: 'Estados', icon: MapPinned, min: 'MEMBER' },
  { to: '/painel/usuarios', label: 'Usuários e convites', icon: Users, min: 'SUPER_ADMIN' },
  { to: '/painel/institucional', label: 'Institucional', icon: Landmark, min: 'ADMIN' },
  { to: '/painel/perfil', label: 'Meu perfil', icon: UserCircle, min: 'MEMBER' },
]

export default function AdminLayout() {
  const { data: me, isLoading } = useMe()
  const logout = useLogout()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])

  if (isLoading) return <Spinner className="py-40" />
  if (!me) return <Navigate to="/entrar" replace />

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 py-6">
        <Logo light sub="Painel administrativo" />
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.filter((n) => hasRole(me, n.min)).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive ? 'bg-white/10 text-white' : 'text-ink-100/60 hover:bg-white/5 hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <n.icon className={clsx('size-[18px]', isActive && 'text-gold-400')} />
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3">
        <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-100/60 hover:bg-white/5 hover:text-white">
          <ExternalLink className="size-[18px]" /> Ver portal
        </Link>
        <div className="flex items-center gap-3 rounded-xl px-3 py-3">
          <Avatar name={me.name} src={me.photo_url} size={36} className="!ring-white/20" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{me.name}</p>
            <p className="text-[11px] text-gold-300">{ROLES[me.role]}</p>
          </div>
          <button onClick={logout} title="Sair" className="rounded-lg p-2 text-ink-100/60 hover:bg-white/10 hover:text-white">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-paper lg:flex">
      <aside className="z-30 hidden w-64 shrink-0 bg-ink-950 lg:block">
        <div className="sticky top-0 h-screen">{sidebar}</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 bg-ink-950/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-72 bg-ink-950" onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-2" aria-label="Menu">
          <Menu className="size-5" />
        </button>
        <span className="font-serif text-lg">Painel AJE</span>
      </div>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
        <Outlet />
      </main>
    </div>
  )
}

export function AdminHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl text-ink-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function RequireRole({ min, children }: { min: Role; children: ReactNode }) {
  const { data: me } = useMe()
  if (!hasRole(me, min))
    return (
      <div className="card flex flex-col items-center p-14 text-center">
        <Settings className="size-8 text-gold-600" />
        <p className="mt-3 font-serif text-xl">Acesso restrito</p>
        <p className="mt-1 text-sm text-slate-500">Seu perfil não tem permissão para esta área.</p>
      </div>
    )
  return <>{children}</>
}
