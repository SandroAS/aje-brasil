import clsx from 'clsx'
import { ArrowUpRight, BookOpen, CalendarDays, FileText, HelpCircle, MapPin, PlayCircle, Scale } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link } from 'react-router'
import type { LibraryItem, LibraryKind, Post } from '../lib/api'
import { fmtDate, fmtDateTime, LIBRARY_KINDS, POST_KINDS, youtubeEmbed } from '../lib/format'
import { Badge } from './ui'

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={clsx('prose-aje', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target={href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}

export function VideoEmbed({ url, title }: { url: string; title: string }) {
  const src = youtubeEmbed(url)
  if (!src)
    return (
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-ink-700 underline decoration-gold-500">
        <PlayCircle className="size-4" /> Assistir vídeo
      </a>
    )
  return (
    <div className="aspect-video overflow-hidden rounded-2xl bg-ink-950 shadow-lg">
      <iframe
        src={src}
        title={title}
        className="size-full"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  )
}

const KIND_GRADIENT: Record<string, string> = {
  NOTICIA: 'from-ink-800 via-ink-900 to-ink-950',
  EVENTO: 'from-gold-600 via-gold-700 to-ink-900',
  PALESTRA: 'from-ink-700 via-ink-800 to-ink-950',
  ARTIGO: 'from-slate-600 via-ink-800 to-ink-950',
  COMUNICADO: 'from-ink-600 via-ink-800 to-ink-900',
}

export function PostCover({ post, className }: { post: Post; className?: string }) {
  if (post.cover_url)
    return <img src={post.cover_url} alt="" className={clsx('size-full object-cover', className)} loading="lazy" />
  return (
    <div className={clsx('relative flex size-full items-end overflow-hidden bg-gradient-to-br p-5', KIND_GRADIENT[post.kind], className)}>
      <div className="grain absolute inset-0 opacity-60" />
      <svg className="absolute -right-6 -top-6 size-40 text-white/[0.06]" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="50" cy="50" r="46" />
        <circle cx="50" cy="50" r="30" />
        <path d="M50 4v92M4 50h92" />
      </svg>
      <span className="relative font-serif text-sm italic text-gold-200/90">{POST_KINDS[post.kind]}</span>
    </div>
  )
}

export function PostCard({ post, featured }: { post: Post; featured?: boolean }) {
  return (
    <Link
      to={`/noticias/${post.slug}`}
      className={clsx(
        'group card flex overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-ink-900/10',
        featured ? 'flex-col md:col-span-2 md:flex-row' : 'flex-col',
      )}
    >
      <div className={clsx('overflow-hidden', featured ? 'aspect-[16/10] md:aspect-auto md:w-1/2' : 'aspect-[16/9]')}>
        <div className="size-full transition duration-500 group-hover:scale-[1.03]">
          <PostCover post={post} />
        </div>
      </div>
      <div className={clsx('flex flex-1 flex-col p-6', featured && 'md:p-9')}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone={post.kind === 'EVENTO' ? 'gold' : 'ink'}>{POST_KINDS[post.kind]}</Badge>
          {post.state_uf && post.state_uf !== 'BR' && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="size-3" />
              {post.state_name}
            </span>
          )}
        </div>
        <h3 className={clsx('text-ink-900 transition group-hover:text-ink-700', featured ? 'text-2xl md:text-3xl' : 'text-xl')}>
          {post.title}
        </h3>
        {post.excerpt && <p className={clsx('mt-2 text-slate-600', featured ? 'line-clamp-4' : 'line-clamp-3 text-sm')}>{post.excerpt}</p>}
        <div className="mt-auto flex items-center justify-between pt-5 text-xs text-slate-500">
          {post.kind === 'EVENTO' && post.event_at ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-gold-700">
              <CalendarDays className="size-3.5" />
              {fmtDateTime(post.event_at)}
            </span>
          ) : (
            <span>{fmtDate(post.published_at)}</span>
          )}
          <ArrowUpRight className="size-4 text-gold-600 opacity-0 transition group-hover:opacity-100" />
        </div>
      </div>
    </Link>
  )
}

export const LIBRARY_ICON: Record<LibraryKind, typeof BookOpen> = {
  PERGUNTA: HelpCircle,
  LEGISLACAO: Scale,
  TEXTO: BookOpen,
  VIDEO: PlayCircle,
  DOCUMENTO: FileText,
}

export function LibraryCard({ item }: { item: LibraryItem }) {
  const Icon = LIBRARY_ICON[item.kind]
  return (
    <Link
      to={`/acervo/${item.slug}`}
      className="group card flex gap-4 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-gold-200 hover:shadow-lg hover:shadow-ink-900/5"
    >
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold-100 text-gold-700 transition group-hover:bg-ink-900 group-hover:text-gold-300">
        <Icon className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <span>{LIBRARY_KINDS[item.kind].label}</span>
          {item.category_name && (
            <>
              <span className="text-gold-500">•</span>
              <span>{item.category_name}</span>
            </>
          )}
        </div>
        <h3 className="font-serif text-lg leading-snug text-ink-900">{item.title}</h3>
        {item.legal_reference && <p className="mt-1 text-xs font-medium text-gold-700">{item.legal_reference}</p>}
        {item.summary && <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{item.summary}</p>}
      </div>
    </Link>
  )
}

export function SectionTitle({ eyebrow, title, children, action }: { eyebrow?: string; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="text-3xl text-ink-900 sm:text-4xl">{title}</h2>
        {children && <p className="mt-3 text-slate-600">{children}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="relative overflow-hidden bg-ink-900 text-white">
      <div className="grain absolute inset-0" />
      <div className="absolute -right-24 -top-24 size-96 rounded-full bg-gold-500/10 blur-3xl" />
      <div className="container-page relative py-16 sm:py-20">
        {eyebrow && <p className="eyebrow mb-3 text-gold-400">{eyebrow}</p>}
        <h1 className="max-w-3xl text-4xl leading-[1.1] sm:text-5xl">{title}</h1>
        {children && <div className="mt-4 max-w-2xl text-lg text-ink-100/80">{children}</div>}
      </div>
    </header>
  )
}
