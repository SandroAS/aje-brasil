import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, CalendarDays, MapPin, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { BrazilMap } from '../../components/BrazilMap'
import { LibraryCard, PostCard, SectionTitle } from '../../components/content'
import { useSite } from '../../components/Layout'
import { btnClass, Empty, Spinner } from '../../components/ui'
import { api, type LibraryItem, type Post, type StateWithReps, type Stats } from '../../lib/api'
import { fmtDateTime, LIBRARY_KINDS } from '../../lib/format'

interface HomeData {
  posts: Post[]
  events: Post[]
  library: LibraryItem[]
  stats: Stats
}

export default function Home() {
  const { data: site } = useSite()
  const { data, isLoading } = useQuery({ queryKey: ['home'], queryFn: () => api.get<HomeData>('/home') })
  const { data: states } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })
  const [q, setQ] = useState('')
  const nav = useNavigate()

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-gold-200/40 blur-3xl" />
          <div className="absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(circle_at_70%_30%,rgba(20,33,61,0.06),transparent_60%)]" />
        </div>
        <div className="container-page relative grid items-center gap-12 pb-20 pt-14 lg:grid-cols-[1.15fr_1fr] lg:pt-20">
          <div className="animate-fade-up">
            <p className="eyebrow mb-5 inline-flex items-center gap-2">
              <span className="h-px w-8 bg-gold-500" /> Associação Jurídico-Espírita do Brasil
            </p>
            <h1 className="text-[2.6rem] leading-[1.05] text-ink-900 sm:text-6xl">
              {site?.hero_title ?? 'Direito e espiritualidade a serviço da dignidade humana'}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">{site?.hero_subtitle}</p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                nav(`/acervo?q=${encodeURIComponent(q)}`)
              }}
              className="mt-9 flex max-w-xl items-center gap-2 rounded-full border border-line bg-white p-1.5 pl-5 shadow-lg shadow-ink-900/5 focus-within:border-gold-400"
            >
              <Search className="size-5 shrink-0 text-gold-600" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Pesquise no acervo: doação de órgãos, eutanásia, família…"
                className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-slate-400"
              />
              <button className={btnClass('primary')}>Buscar</button>
            </form>

            <div className="mt-10 grid max-w-xl grid-cols-3 gap-6 border-t border-line pt-8">
              <Stat value={data?.stats.states_active} label="estados com representação" />
              <Stat value={data?.stats.representatives} label="representantes ativos" />
              <Stat value={data?.stats.library_items} label="conteúdos no acervo" />
            </div>
          </div>

          <div className="relative animate-fade-up [animation-delay:150ms]">
            <div className="relative overflow-hidden rounded-[2rem] bg-ink-900 p-6 shadow-2xl shadow-ink-900/30 sm:p-8">
              <div className="grain absolute inset-0" />
              <div className="absolute -right-20 -top-20 size-72 rounded-full bg-gold-500/20 blur-3xl" />
              <div className="relative mb-5 flex items-center justify-between">
                <div>
                  <p className="eyebrow text-gold-400">Presença nacional</p>
                  <p className="mt-1 font-serif text-2xl text-white">Encontre a AJE do seu estado</p>
                </div>
              </div>
              <div className="relative">{states ? <BrazilMap states={states.filter((s) => s.uf !== 'BR')} /> : <Spinner />}</div>
              <div className="relative mt-5 flex items-center gap-4 text-xs text-ink-100/70">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded bg-gold-400" /> Com representação
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded bg-white/15 ring-1 ring-white/20" /> Em formação
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEED */}
      <section className="border-t border-line bg-white/60 py-20">
        <div className="container-page">
          <SectionTitle
            eyebrow="Feed"
            title="Novidades da AJE"
            action={
              <Link to="/noticias" className={btnClass('secondary')}>
                Ver todas <ArrowRight className="size-4" />
              </Link>
            }
          >
            Notícias, eventos, palestras e reflexões publicadas pela associação e pelas representações estaduais.
          </SectionTitle>
          {isLoading ? (
            <Spinner />
          ) : data?.posts.length ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.posts.slice(0, 5).map((p, i) => (
                <PostCard key={p.id} post={p} featured={i === 0} />
              ))}
            </div>
          ) : (
            <Empty title="Nenhuma publicação ainda">As novidades aparecerão aqui assim que forem publicadas.</Empty>
          )}
        </div>
      </section>

      {/* AGENDA + ACERVO */}
      <section className="py-20">
        <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <p className="eyebrow mb-2">Agenda</p>
            <h2 className="text-3xl text-ink-900">Próximos eventos</h2>
            <div className="mt-6 space-y-3">
              {data?.events.length ? (
                data.events.map((e) => (
                  <Link key={e.id} to={`/noticias/${e.slug}`} className="card flex gap-4 p-4 transition hover:border-gold-300">
                    <DateBlock iso={e.event_at!} />
                    <div className="min-w-0">
                      <p className="font-serif text-lg leading-snug text-ink-900">{e.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <CalendarDays className="size-3" /> {fmtDateTime(e.event_at)}
                      </p>
                      {e.event_location && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="size-3" /> {e.event_location}
                        </p>
                      )}
                    </div>
                  </Link>
                ))
              ) : (
                <Empty title="Sem eventos agendados" />
              )}
            </div>
          </div>
          <div>
            <div className="mb-6 flex items-end justify-between">
              <div>
                <p className="eyebrow mb-2">Acervo</p>
                <h2 className="text-3xl text-ink-900">Orientação e estudo</h2>
              </div>
              <Link to="/acervo" className="text-sm font-medium text-ink-700 hover:text-ink-900">
                Explorar acervo →
              </Link>
            </div>
            <div className="mb-5 flex flex-wrap gap-2">
              {Object.entries(LIBRARY_KINDS).map(([k, v]) => (
                <Link key={k} to={`/acervo?kind=${k}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-medium text-ink-800 hover:border-gold-400 hover:bg-gold-100">
                  {v.plural}
                </Link>
              ))}
            </div>
            <div className="grid gap-4">
              {data?.library.map((i) => <LibraryCard key={i.id} item={i} />)}
              {data && !data.library.length && <Empty icon={<BookOpen />} title="O acervo está sendo preparado" />}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-24">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-gold-400 via-gold-500 to-gold-600 p-10 sm:p-14">
            <div className="absolute -right-10 -top-10 size-64 rounded-full border-[40px] border-white/10" />
            <div className="relative grid items-center gap-8 md:grid-cols-[1.5fr_1fr]">
              <div>
                <h2 className="text-3xl text-ink-950 sm:text-4xl">Quer falar com a AJE do seu estado?</h2>
                <p className="mt-3 max-w-xl text-ink-900/80">
                  Conheça os representantes estaduais, sua trajetória e os canais de contato de cada representação.
                </p>
              </div>
              <div className="flex md:justify-end">
                <Link to="/estados" className={btnClass('primary', 'lg')}>
                  <Users className="size-5" /> Ver representações
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

function Stat({ value, label }: { value?: number; label: string }) {
  return (
    <div>
      <p className="font-serif text-4xl text-ink-900">{value ?? '—'}</p>
      <p className="mt-1 text-xs leading-snug text-slate-500">{label}</p>
    </div>
  )
}

function DateBlock({ iso }: { iso: string }) {
  const d = new Date(iso)
  return (
    <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl bg-ink-900 text-white">
      <span className="font-serif text-2xl leading-none">{d.getDate()}</span>
      <span className="mt-0.5 text-[10px] uppercase tracking-wider text-gold-300">
        {d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
      </span>
    </div>
  )
}
