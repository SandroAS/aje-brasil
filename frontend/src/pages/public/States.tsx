import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowLeft, AtSign, Globe, History, Mail, MapPin, MessageCircle, Phone, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { BrazilMap } from '../../components/BrazilMap'
import { Markdown, PageHeader, PostCard } from '../../components/content'
import { Avatar, Badge, Empty, Spinner } from '../../components/ui'
import { api, type Mandate, type Post, type StateInfo, type StateWithReps } from '../../lib/api'
import { externalLink, fmtMonthYear, instagramLink, whatsappLink } from '../../lib/format'
import NotFound from './NotFound'

const REGIONS = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul']

export function StatesList() {
  const { data, isLoading } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })
  const [region, setRegion] = useState('')
  const national = data?.find((s) => s.uf === 'BR')
  const list = useMemo(() => (data ?? []).filter((s) => s.uf !== 'BR' && (!region || s.region === region)), [data, region])

  return (
    <>
      <PageHeader eyebrow="Representações" title="A AJE em cada estado do Brasil">
        Conheça quem representa a associação na sua região e como entrar em contato.
      </PageHeader>
      {isLoading ? (
        <Spinner />
      ) : (
        <div className="container-page py-12">
          <div className="grid gap-10 lg:grid-cols-[420px_1fr]">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="relative overflow-hidden rounded-[2rem] bg-ink-900 p-6">
                <div className="grain absolute inset-0" />
                <div className="relative">
                  <BrazilMap states={(data ?? []).filter((s) => s.uf !== 'BR')} compact />
                </div>
              </div>
              {national && (
                <Link to="/estados/br" className="card mt-4 flex items-center gap-4 p-5 transition hover:border-gold-300">
                  <div className="flex size-12 items-center justify-center rounded-xl bg-gold-100 font-serif text-lg text-gold-700">BR</div>
                  <div className="flex-1">
                    <p className="font-serif text-lg text-ink-900">Diretoria Nacional</p>
                    <p className="text-xs text-slate-500">
                      {national.representatives.map((r) => r.person_name).join(', ') || 'Ver composição'}
                    </p>
                  </div>
                </Link>
              )}
            </div>
            <div>
              <div className="mb-6 flex flex-wrap gap-1.5">
                {['', ...REGIONS].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRegion(r)}
                    className={clsx(
                      'rounded-full px-4 py-1.5 text-sm font-medium transition',
                      region === r ? 'bg-ink-900 text-white' : 'bg-white text-slate-600 ring-1 ring-line hover:text-ink-900',
                    )}
                  >
                    {r || 'Todas as regiões'}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {list.map((s) => (
                  <Link
                    key={s.uf}
                    to={`/estados/${s.uf.toLowerCase()}`}
                    className={clsx(
                      'card group flex items-start gap-4 p-4 transition hover:-translate-y-0.5 hover:border-gold-300',
                      !s.representatives.length && 'opacity-70',
                    )}
                  >
                    <div
                      className={clsx(
                        'flex size-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold',
                        s.representatives.length ? 'bg-gradient-to-br from-gold-400 to-gold-600 text-ink-950' : 'bg-paper-2 text-slate-400',
                      )}
                    >
                      {s.uf}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-lg leading-tight text-ink-900">{s.name}</p>
                      {s.representatives.length ? (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex -space-x-2">
                            {s.representatives.slice(0, 3).map((r) => (
                              <Avatar key={r.person_slug} name={r.person_name} src={r.person_photo} size={26} />
                            ))}
                          </div>
                          <p className="truncate text-xs text-slate-600">{s.representatives.map((r) => r.person_name).join(', ')}</p>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-slate-400">Representação em formação</p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

interface StateDetailData {
  state: StateInfo
  current: Mandate[]
  past: Mandate[]
  upcoming: Mandate[]
  posts: Post[]
}

export function StateDetail() {
  const { uf } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['state', uf],
    queryFn: () => api.get<StateDetailData>(`/states/${uf}`),
  })
  if (isLoading) return <Spinner className="py-40" />
  if (error || !data) return <NotFound />
  const { state: s } = data
  const isNational = s.uf === 'BR'

  return (
    <>
      <header className="relative overflow-hidden bg-ink-900 text-white">
        <div className="grain absolute inset-0" />
        <div className="absolute -right-10 top-1/2 -translate-y-1/2 select-none font-serif text-[16rem] leading-none text-white/[0.04]">
          {s.uf}
        </div>
        <div className="container-page relative py-14">
          <Link to="/estados" className="mb-6 inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white">
            <ArrowLeft className="size-4" /> Representações
          </Link>
          <p className="eyebrow mb-2 text-gold-400">{isNational ? 'Nacional' : `Região ${s.region}`}</p>
          <h1 className="text-4xl sm:text-5xl">{isNational ? 'Diretoria Nacional' : `AJE ${s.name}`}</h1>
          {s.city && (
            <p className="mt-3 flex items-center gap-1.5 text-ink-100/70">
              <MapPin className="size-4" /> {s.city}
            </p>
          )}
        </div>
      </header>

      <div className="container-page grid gap-12 py-12 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-14">
          <section>
            <h2 className="mb-6 text-2xl text-ink-900">{isNational ? 'Composição atual' : 'Representação atual'}</h2>
            {data.current.length ? (
              <div className="space-y-5">
                {data.current.map((m) => (
                  <RepCard key={m.id} m={m} />
                ))}
              </div>
            ) : (
              <Empty title="Representação em formação">
                Ainda não há representante ativo neste estado. Entre em contato com a AJE-Brasil para saber mais.
              </Empty>
            )}
          </section>

          {s.about && (
            <section>
              <h2 className="mb-4 text-2xl text-ink-900">Sobre a representação</h2>
              <Markdown>{s.about}</Markdown>
            </section>
          )}

          {!!data.upcoming.length && (
            <section>
              <h2 className="mb-5 flex items-center gap-2 text-2xl text-ink-900">
                <Sparkles className="size-5 text-gold-600" /> Próxima gestão
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.upcoming.map((m) => (
                  <MiniRep key={m.id} m={m} label={`A partir de ${fmtMonthYear(m.start_date)}`} />
                ))}
              </div>
            </section>
          )}

          {!!data.past.length && (
            <section>
              <h2 className="mb-6 flex items-center gap-2 text-2xl text-ink-900">
                <History className="size-5 text-gold-600" /> Quem já representou
              </h2>
              <ol className="relative space-y-6 border-l-2 border-gold-200 pl-8">
                {data.past.map((m) => (
                  <li key={m.id} className="relative">
                    <span className="absolute -left-[41px] top-2 size-4 rounded-full border-4 border-paper bg-gold-500" />
                    <p className="text-xs font-semibold uppercase tracking-wider text-gold-700">
                      {fmtMonthYear(m.start_date)} — {fmtMonthYear(m.end_date)}
                    </p>
                    <MiniRep m={m} label={m.title} bare />
                  </li>
                ))}
              </ol>
            </section>
          )}

          {!!data.posts.length && (
            <section>
              <h2 className="mb-6 text-2xl text-ink-900">Publicações {isNational ? 'nacionais' : `de ${s.name}`}</h2>
              <div className="grid gap-6 md:grid-cols-2">
                {data.posts.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <div className="bg-gradient-to-br from-gold-400 to-gold-600 px-6 py-5">
              <p className="font-serif text-xl text-ink-950">Fale com a AJE {isNational ? 'Brasil' : s.uf}</p>
            </div>
            <ul className="divide-y divide-line text-sm">
              {s.email && <ContactRow icon={Mail} href={`mailto:${s.email}`} label={s.email} />}
              {s.phone && <ContactRow icon={Phone} href={`tel:${s.phone}`} label={s.phone} />}
              {s.whatsapp && <ContactRow icon={MessageCircle} href={whatsappLink(s.whatsapp)} label="WhatsApp" />}
              {s.instagram && <ContactRow icon={AtSign} href={instagramLink(s.instagram)} label={s.instagram} />}
              {s.website && <ContactRow icon={Globe} href={externalLink(s.website)} label={s.website.replace(/^https?:\/\//, '')} />}
              {s.address && (
                <li className="flex gap-3 px-6 py-4 text-slate-600">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-gold-600" /> {s.address}
                </li>
              )}
              {!s.email && !s.phone && !s.whatsapp && !s.instagram && !s.website && (
                <li className="px-6 py-5 text-slate-500">
                  Canais de contato ainda não cadastrados. Fale com um dos representantes ao lado.
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>
    </>
  )
}

function ContactRow({ icon: Icon, href, label }: { icon: typeof Mail; href: string; label: string }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-6 py-4 text-ink-900 transition hover:bg-paper">
        <Icon className="size-4 shrink-0 text-gold-600" />
        <span className="truncate">{label}</span>
      </a>
    </li>
  )
}

function RepCard({ m }: { m: Mandate }) {
  return (
    <div className="card flex flex-col gap-6 p-6 sm:flex-row sm:p-7">
      <Avatar name={m.person_name} src={m.person_photo} size={96} className="shadow-lg" />
      <div className="min-w-0 flex-1">
        <Badge tone="gold">{m.title}</Badge>
        <Link to={`/pessoas/${m.person_slug}`} className="mt-2 block font-serif text-2xl text-ink-900 hover:text-ink-700">
          {m.person_name}
        </Link>
        {m.person_headline && <p className="text-sm font-medium text-slate-500">{m.person_headline}</p>}
        {m.person_bio && <p className="mt-3 line-clamp-4 text-[15px] leading-relaxed text-slate-600">{m.person_bio}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span className="text-slate-500">Desde {fmtMonthYear(m.start_date)}</span>
          {m.person_email && (
            <a href={`mailto:${m.person_email}`} className="inline-flex items-center gap-1.5 text-ink-700 hover:text-ink-900">
              <Mail className="size-4 text-gold-600" /> {m.person_email}
            </a>
          )}
          {m.person_phone && (
            <a href={`tel:${m.person_phone}`} className="inline-flex items-center gap-1.5 text-ink-700 hover:text-ink-900">
              <Phone className="size-4 text-gold-600" /> {m.person_phone}
            </a>
          )}
          <Link to={`/pessoas/${m.person_slug}`} className="ml-auto font-medium text-ink-700 hover:text-ink-900">
            Ver currículo →
          </Link>
        </div>
      </div>
    </div>
  )
}

function MiniRep({ m, label, bare }: { m: Mandate; label: string; bare?: boolean }) {
  return (
    <Link
      to={`/pessoas/${m.person_slug}`}
      className={clsx('flex items-center gap-3 transition', bare ? 'mt-2 hover:opacity-80' : 'card p-4 hover:border-gold-300')}
    >
      <Avatar name={m.person_name} src={m.person_photo} size={44} />
      <div className="min-w-0">
        <p className="font-medium text-ink-900">{m.person_name}</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </Link>
  )
}
