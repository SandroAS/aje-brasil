import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowLeft, Download, FileText, Search, Tag } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { LIBRARY_ICON, LibraryCard, Markdown, PageHeader, VideoEmbed } from '../../components/content'
import { Empty, Pagination, Spinner, btnClass } from '../../components/ui'
import { api, qs, type Category, type LibraryItem, type LibraryKind, type Page } from '../../lib/api'
import { fmtDate, LIBRARY_KINDS } from '../../lib/format'
import NotFound from './NotFound'

export function LibraryList() {
  const [sp, setSp] = useSearchParams()
  const kind = sp.get('kind') ?? ''
  const category = sp.get('category') ?? ''
  const tag = sp.get('tag') ?? ''
  const q = sp.get('q') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const [term, setTerm] = useState(q)
  useEffect(() => setTerm(q), [q])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['library', kind, category, tag, q, page],
    queryFn: () => api.get<Page<LibraryItem>>(`/library${qs({ kind, category, tag, q, page, per_page: 15 })}`),
    placeholderData: keepPreviousData,
  })
  const { data: cats } = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/library/categories') })
  const { data: tags } = useQuery({ queryKey: ['tags'], queryFn: () => api.get<[string, number][]>('/library/tags') })

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    if (k !== 'page') n.delete('page')
    setSp(n)
  }

  return (
    <>
      <PageHeader eyebrow="Acervo" title="Orientações jurídicas à luz da Doutrina Espírita">
        Legislação comentada, perguntas frequentes, estudos, vídeos e documentos para consulta pública.
      </PageHeader>
      <div className="container-page -mt-8 relative">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            set('q', term)
          }}
          className="flex items-center gap-2 rounded-full border border-line bg-white p-2 pl-6 shadow-xl shadow-ink-900/10"
        >
          <Search className="size-5 shrink-0 text-gold-600" />
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Busque por tema, lei ou palavra-chave…"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none"
          />
          <button className={btnClass('primary')}>Pesquisar</button>
        </form>
      </div>

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-8">
          <div>
            <p className="eyebrow mb-3">Tipo</p>
            <ul className="space-y-0.5">
              <FilterItem active={!kind} onClick={() => set('kind', '')}>
                Todos os tipos
              </FilterItem>
              {(Object.keys(LIBRARY_KINDS) as LibraryKind[]).map((k) => {
                const Icon = LIBRARY_ICON[k]
                return (
                  <FilterItem key={k} active={kind === k} onClick={() => set('kind', k)}>
                    <Icon className="size-4 text-gold-600" /> {LIBRARY_KINDS[k].plural}
                  </FilterItem>
                )
              })}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-3">Temas</p>
            <ul className="space-y-0.5">
              <FilterItem active={!category} onClick={() => set('category', '')}>
                Todos os temas
              </FilterItem>
              {cats?.map((c) => (
                <FilterItem key={c.id} active={category === c.slug} onClick={() => set('category', c.slug)}>
                  <span className="flex-1">{c.name}</span>
                  <span className="text-xs text-slate-400">{c.item_count}</span>
                </FilterItem>
              ))}
            </ul>
          </div>
          {!!tags?.length && (
            <div>
              <p className="eyebrow mb-3">Palavras-chave</p>
              <div className="flex flex-wrap gap-1.5">
                {tags.map(([t]) => (
                  <button
                    key={t}
                    onClick={() => set('tag', tag === t ? '' : t)}
                    className={clsx(
                      'rounded-full border px-2.5 py-1 text-xs transition',
                      tag === t ? 'border-ink-900 bg-ink-900 text-white' : 'border-line bg-white text-slate-600 hover:border-gold-400',
                    )}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <div className={clsx('transition', isFetching && 'opacity-60')}>
          <p className="mb-4 text-sm text-slate-500">
            {data ? `${data.total} ${data.total === 1 ? 'resultado' : 'resultados'}` : ''}
            {q && (
              <>
                {' '}
                para <strong className="text-ink-900">“{q}”</strong>
              </>
            )}
          </p>
          {isLoading ? (
            <Spinner />
          ) : data?.items.length ? (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                {data.items.map((i) => (
                  <LibraryCard key={i.id} item={i} />
                ))}
              </div>
              <Pagination page={data.page} total={data.total} perPage={data.per_page} onChange={(p) => set('page', String(p))} />
            </>
          ) : (
            <Empty icon={<Search />} title="Nada encontrado">
              Tente outros termos ou remova os filtros.
            </Empty>
          )}
        </div>
      </div>
    </>
  )
}

function FilterItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button
        onClick={onClick}
        className={clsx(
          'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition',
          active ? 'bg-white font-medium text-ink-900 shadow-sm ring-1 ring-line' : 'text-slate-600 hover:bg-white/70 hover:text-ink-900',
        )}
      >
        {children}
      </button>
    </li>
  )
}

export function LibraryDetail() {
  const { slug } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['library-item', slug],
    queryFn: () => api.get<LibraryItem & { related: LibraryItem[] }>(`/library/${slug}`),
  })
  if (isLoading) return <Spinner className="py-40" />
  if (error || !data) return <NotFound />
  const Icon = LIBRARY_ICON[data.kind]
  const isQuestion = data.kind === 'PERGUNTA'

  return (
    <article>
      <header className="border-b border-line bg-white">
        <div className="container-page max-w-4xl py-12">
          <Link to="/acervo" className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink-900">
            <ArrowLeft className="size-4" /> Acervo
          </Link>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-2 rounded-full bg-gold-100 px-3 py-1 font-medium text-gold-700">
              <Icon className="size-4" /> {LIBRARY_KINDS[data.kind].label}
            </span>
            {data.category_name && (
              <Link to={`/acervo?category=${data.category_slug}`} className="text-slate-500 hover:text-ink-900">
                {data.category_name}
              </Link>
            )}
          </div>
          <h1 className={clsx('leading-tight text-ink-900', isQuestion ? 'text-3xl italic sm:text-4xl' : 'text-4xl sm:text-5xl')}>
            {data.title}
          </h1>
          {data.legal_reference && (
            <p className="mt-4 inline-flex items-center gap-2 border-l-2 border-gold-500 pl-3 text-sm font-medium text-ink-800">
              Referência: {data.legal_reference}
            </p>
          )}
          {data.summary && <p className="mt-5 text-lg leading-relaxed text-slate-600">{data.summary}</p>}
        </div>
      </header>

      <div className="container-page max-w-4xl py-12">
        {data.video_url && (
          <div className="mb-10">
            <VideoEmbed url={data.video_url} title={data.title} />
          </div>
        )}
        {isQuestion && <p className="eyebrow mb-3">Resposta</p>}
        <Markdown>{data.body}</Markdown>

        {data.file_url && (
          <a href={data.file_url} target="_blank" rel="noreferrer" className="card mt-10 flex items-center gap-4 p-5 transition hover:border-gold-300">
            <div className="flex size-12 items-center justify-center rounded-xl bg-ink-900 text-gold-300">
              <FileText className="size-6" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-ink-900">{data.file_name ?? 'Arquivo anexo'}</p>
              <p className="text-xs text-slate-500">Clique para abrir ou baixar</p>
            </div>
            <Download className="size-5 text-gold-600" />
          </a>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-6 text-sm text-slate-500">
          {data.tags.map((t) => (
            <Link key={t} to={`/acervo?tag=${encodeURIComponent(t)}`} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs ring-1 ring-line hover:ring-gold-400">
              <Tag className="size-3" /> {t}
            </Link>
          ))}
          <span className="ml-auto text-xs">Atualizado em {fmtDate(data.updated_at)}</span>
        </div>

        {!!data.related.length && (
          <section className="mt-16">
            <h2 className="mb-5 text-2xl text-ink-900">Conteúdos relacionados</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {data.related.map((r) => (
                <LibraryCard key={r.id} item={r} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  )
}
