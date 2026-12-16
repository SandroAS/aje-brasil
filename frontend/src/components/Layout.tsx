import clsx from 'clsx'
import { LayoutDashboard, LogIn, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { api, type SiteSettings } from '../lib/api'
import { useMe } from '../lib/auth'
import { externalLink, instagramLink } from '../lib/format'

export function Logo({ light, className, sub = 'Associação Jurídico-Espírita' }: { light?: boolean; className?: string; sub?: string }) {
  return (
    <Link to="/" className={clsx('flex items-center gap-3', className)}>
      <svg viewBox="0 0 64 64" className="size-10 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="16" fill={light ? '#faf7f0' : '#14213d'} />
        <g fill="none" stroke="#c8a45c" strokeWidth="3" strokeLinecap="round">
          <path d="M32 16v32M21 48h22M17 25h30" />
          <path d="M17 25l-6 11a6 6 0 0 0 12 0zM47 25l-6 11a6 6 0 0 0 12 0z" />
        </g>
        <circle cx="32" cy="13" r="3" fill="#c8a45c" />
      </svg>
      <span className="leading-none">
        <span className={clsx('block font-serif text-xl tracking-tight', light ? 'text-white' : 'text-ink-900')}>
          AJE<span className="text-gold-500">·</span>Brasil
        </span>
        <span className={clsx('mt-1 block whitespace-nowrap text-[10px] uppercase tracking-[0.16em]', light ? 'text-ink-100/60' : 'text-slate-500')}>
          {sub}
        </span>
      </span>
    </Link>
  )
}

const NAV = [
  { to: '/noticias', label: 'Notícias' },
  { to: '/acervo', label: 'Acervo' },
  { to: '/estados', label: 'Representações' },
  { to: '/sobre', label: 'Sobre' },
]

export function useSite() {
  return useQuery({ queryKey: ['site'], queryFn: () => api.get<SiteSettings>('/site'), staleTime: 5 * 60_000 })
}

export function PublicLayout() {
  const { data: me } = useMe()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const loc = useLocation()

  useEffect(() => {
    setOpen(false)
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 8)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={clsx(
          'sticky top-0 z-40 border-b transition-all duration-300',
          scrolled ? 'border-line bg-paper/85 backdrop-blur-xl' : 'border-transparent bg-paper',
        )}
      >
        <div className="container-page flex h-[72px] items-center justify-between gap-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  clsx(
                    'relative rounded-full px-4 py-2 text-sm font-medium transition',
                    isActive ? 'text-ink-900' : 'text-slate-600 hover:text-ink-900',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {n.label}
                    {isActive && <span className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-gold-500" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {me ? (
              <Link to="/painel" className="hidden items-center gap-2 rounded-full bg-ink-900 px-4 py-2 text-sm font-medium text-white hover:bg-ink-800 sm:inline-flex">
                <LayoutDashboard className="size-4" /> Painel
              </Link>
            ) : (
              <Link to="/entrar" className="hidden items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-900 hover:border-gold-400 sm:inline-flex">
                <LogIn className="size-4" /> Área restrita
              </Link>
            )}
            <button className="rounded-full p-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
              {open ? <X className="size-6" /> : <Menu className="size-6" />}
            </button>
          </div>
        </div>
        {open && (
          <div className="border-t border-line bg-paper md:hidden">
            <nav className="container-page flex flex-col py-3">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} className="rounded-lg px-3 py-3 text-base font-medium text-ink-900 hover:bg-white">
                  {n.label}
                </NavLink>
              ))}
              <Link to={me ? '/painel' : '/entrar'} className="mt-2 rounded-lg bg-ink-900 px-3 py-3 text-center font-medium text-white">
                {me ? 'Painel' : 'Área restrita'}
              </Link>
            </nav>
          </div>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

function Footer() {
  const { data: site } = useSite()
  return (
    <footer className="relative overflow-hidden bg-ink-950 text-ink-100/80">
      <div className="grain absolute inset-0" />
      <div className="container-page relative grid gap-10 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-100/60">{site?.mission}</p>
        </div>
        <div>
          <p className="eyebrow mb-4 text-gold-400">Navegação</p>
          <ul className="space-y-2 text-sm">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="hover:text-white">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-4 text-gold-400">Contato</p>
          <ul className="space-y-2 text-sm">
            {site?.contact_email && (
              <li>
                <a href={`mailto:${site.contact_email}`} className="hover:text-white">
                  {site.contact_email}
                </a>
              </li>
            )}
            {site?.instagram && (
              <li>
                <a href={instagramLink(site.instagram)} target="_blank" rel="noreferrer" className="hover:text-white">
                  Instagram
                </a>
              </li>
            )}
            {site?.youtube && (
              <li>
                <a href={externalLink(site.youtube)} target="_blank" rel="noreferrer" className="hover:text-white">
                  YouTube
                </a>
              </li>
            )}
            {site?.facebook && (
              <li>
                <a href={externalLink(site.facebook)} target="_blank" rel="noreferrer" className="hover:text-white">
                  Facebook
                </a>
              </li>
            )}
            <li>
              <Link to="/estados" className="hover:text-white">
                Fale com a AJE do seu estado →
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <div className="container-page flex flex-wrap justify-between gap-2 py-6 text-xs text-ink-100/40">
          <span>© {new Date().getFullYear()} AJE-Brasil · Associação Jurídico-Espírita do Brasil</span>
          <Link to="/entrar" className="hover:text-ink-100/80">
            Área restrita
          </Link>
        </div>
      </div>
    </footer>
  )
}
