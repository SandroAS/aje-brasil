import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowLeft, CalendarDays, Clock, MapPin, Newspaper } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Markdown, PageHeader, PostCard, PostCover, VideoEmbed } from '../../components/content'
import { Avatar, Badge, Empty, Pagination, Select, Spinner } from '../../components/ui'
import { api, qs, type Page, type Post, type StateWithReps } from '../../lib/api'
import { fmtDate, fmtDateTime, POST_KINDS, readingTime } from '../../lib/format'
import NotFound from './NotFound'

export function NewsList() {
  const [sp, setSp] = useSearchParams()
  const kind = sp.get('kind') ?? ''
  const state = sp.get('state') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const { data, isLoading } = useQuery({
    queryKey: ['posts', kind, state, page],
    queryFn: () => api.get<Page<Post>>(`/posts${qs({ kind, state, page, per_page: 12 })}`),
    placeholderData: keepPreviousData,
  })
  const { data: states } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    if (k !== 'page') n.delete('page')
    setSp(n)
  }

  return (
    <>
      <PageHeader eyebrow="Feed" title="Notícias, eventos e palestras">
        Acompanhe o que a AJE-Brasil e as representações estaduais estão fazendo.
      </PageHeader>
      <div className="container-page py-12">
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1.5 rounded-full border border-line bg-white p-1">
            {[['', 'Tudo'], ...Object.entries(POST_KINDS)].map(([k, label]) => (
              <button
                key={k}
                onClick={() => set('kind', k)}
                className={clsx(
                  'rounded-full px-4 py-1.5 text-sm font-medium transition',
                  kind === k ? 'bg-ink-900 text-white' : 'text-slate-600 hover:text-ink-900',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Select value={state} onChange={(e) => set('state', e.target.value)} className="!h-10 !w-auto !rounded-full">
            <option value="">Todos os estados</option>
            {states?.map((s) => (
              <option key={s.uf} value={s.uf}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        {isLoading ? (
          <Spinner />
        ) : data?.items.length ? (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.items.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
            <Pagination page={data.page} total={data.total} perPage={data.per_page} onChange={(p) => set('page', String(p))} />
          </>
        ) : (
          <Empty icon={<Newspaper />} title="Nenhuma publicação encontrada">
            Tente outro filtro.
          </Empty>
        )}
      </div>
    </>
  )
}

export function NewsDetail() {
  const { slug } = useParams()
  const { data: post, isLoading, error } = useQuery({
    queryKey: ['post', slug],
    queryFn: () => api.get<Post>(`/posts/${slug}`),
  })
  if (isLoading) return <Spinner className="py-40" />
  if (error || !post) return <NotFound />

  return (
    <article>
      <header className="relative">
        <div className="h-[340px] w-full sm:h-[420px]">
          <PostCover post={post} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/40 to-transparent" />
        <div className="container-page absolute inset-x-0 bottom-0 pb-10 text-white">
          <Link to="/noticias" className="mb-5 inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white">
            <ArrowLeft className="size-4" /> Notícias
          </Link>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="gold">{POST_KINDS[post.kind]}</Badge>
            {post.state_name && (
              <span className="inline-flex items-center gap-1 text-sm text-white/80">
                <MapPin className="size-3.5" /> {post.state_name}
              </span>
            )}
          </div>
          <h1 className="max-w-4xl text-4xl leading-[1.1] sm:text-5xl">{post.title}</h1>
        </div>
      </header>

      <div className="container-page grid gap-12 py-12 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {post.excerpt && <p className="mb-8 font-serif text-xl leading-relaxed text-ink-800">{post.excerpt}</p>}
          {post.video_url && (
            <div className="mb-10">
              <VideoEmbed url={post.video_url} title={post.title} />
            </div>
          )}
          <Markdown>{post.body}</Markdown>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {post.kind === 'EVENTO' && post.event_at && (
            <div className="card border-gold-200 bg-gold-100/40 p-5">
              <p className="eyebrow mb-3">Evento</p>
              <p className="flex items-start gap-2 text-sm font-medium text-ink-900">
                <CalendarDays className="mt-0.5 size-4 text-gold-700" /> {fmtDateTime(post.event_at)}
              </p>
              {post.event_location && (
                <p className="mt-2 flex items-start gap-2 text-sm text-ink-800">
                  <MapPin className="mt-0.5 size-4 text-gold-700" /> {post.event_location}
                </p>
              )}
            </div>
          )}
          <div className="card p-5 text-sm text-slate-600">
            {post.author_name && (
              <div className="mb-4 flex items-center gap-3">
                <Avatar name={post.author_name} size={40} />
                <div>
                  <p className="text-xs text-slate-500">Publicado por</p>
                  {post.author_slug ? (
                    <Link to={`/pessoas/${post.author_slug}`} className="font-medium text-ink-900 hover:underline">
                      {post.author_name}
                    </Link>
                  ) : (
                    <p className="font-medium text-ink-900">{post.author_name}</p>
                  )}
                </div>
              </div>
            )}
            <p>{fmtDate(post.published_at)}</p>
            <p className="mt-1 flex items-center gap-1.5">
              <Clock className="size-3.5" /> {readingTime(post.body)} min de leitura
            </p>
          </div>
        </aside>
      </div>
    </article>
  )
}
