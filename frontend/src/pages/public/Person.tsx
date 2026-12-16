import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, AtSign, Globe, Link2, Mail, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Markdown, PostCard } from '../../components/content'
import { Avatar, Badge, Spinner } from '../../components/ui'
import { api, type Mandate, type Person as PersonT, type Post } from '../../lib/api'
import { externalLink, fmtMonthYear, instagramLink } from '../../lib/format'
import NotFound from './NotFound'

function mandateStatus(m: Mandate) {
  const today = new Date().toISOString().slice(0, 10)
  if (m.start_date > today) return { label: 'Futuro', tone: 'blue' as const }
  if (m.end_date && m.end_date < today) return { label: 'Encerrado', tone: 'slate' as const }
  return { label: 'Atual', tone: 'green' as const }
}

export default function Person() {
  const { slug } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['person', slug],
    queryFn: () => api.get<{ person: PersonT; mandates: Mandate[]; posts: Post[] }>(`/people/${slug}`),
  })
  if (isLoading) return <Spinner className="py-40" />
  if (error || !data) return <NotFound />
  const { person: p, mandates, posts } = data

  return (
    <>
      <header className="relative overflow-hidden bg-ink-900 pb-24 pt-12 text-white">
        <div className="grain absolute inset-0" />
        <div className="absolute -left-20 bottom-0 size-80 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="container-page relative">
          <Link to="/estados" className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white">
            <ArrowLeft className="size-4" /> Representações
          </Link>
        </div>
      </header>
      <div className="container-page relative -mt-20 pb-20">
        <div className="grid gap-10 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-4">
            <div className="card p-7 text-center">
              <Avatar name={p.full_name} src={p.photo_url} size={140} className="mx-auto shadow-xl ring-4" />
              <h1 className="mt-5 text-3xl leading-tight text-ink-900">{p.full_name}</h1>
              {p.headline && <p className="mt-2 text-sm text-slate-500">{p.headline}</p>}
              <div className="mt-6 space-y-2 text-left text-sm">
                {p.contact_email && <Contact icon={Mail} href={`mailto:${p.contact_email}`} label={p.contact_email} />}
                {p.contact_phone && <Contact icon={Phone} href={`tel:${p.contact_phone}`} label={p.contact_phone} />}
                {p.linkedin && <Contact icon={Link2} href={externalLink(p.linkedin)} label="LinkedIn" />}
                {p.instagram && <Contact icon={AtSign} href={instagramLink(p.instagram)} label={p.instagram} />}
                {p.website && <Contact icon={Globe} href={externalLink(p.website)} label={p.website.replace(/^https?:\/\//, '')} />}
              </div>
            </div>
          </aside>
          <div className="space-y-10 lg:pt-24">
            <section>
              <p className="eyebrow mb-3">Mini currículo</p>
              {p.bio ? <Markdown className="prose-lg">{p.bio}</Markdown> : <p className="text-slate-500">Currículo ainda não informado.</p>}
            </section>
            <section>
              <p className="eyebrow mb-4">Trajetória na AJE</p>
              <div className="card divide-y divide-line">
                {mandates.map((m) => {
                  const st = mandateStatus(m)
                  return (
                    <Link key={m.id} to={`/estados/${m.state_uf.toLowerCase()}`} className="flex flex-wrap items-center gap-4 p-5 transition hover:bg-paper">
                      <div className="flex size-11 items-center justify-center rounded-xl bg-gold-100 text-sm font-bold text-gold-700">{m.state_uf}</div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-ink-900">{m.title}</p>
                        <p className="text-sm text-slate-500">
                          {m.state_name} · {fmtMonthYear(m.start_date)} — {m.end_date ? fmtMonthYear(m.end_date) : 'atual'}
                        </p>
                      </div>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Link>
                  )
                })}
              </div>
            </section>
            {!!posts.length && (
              <section>
                <p className="eyebrow mb-4">Publicações</p>
                <div className="grid gap-6 md:grid-cols-2">
                  {posts.map((post) => (
                    <PostCard key={post.id} post={post} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function Contact({ icon: Icon, href, label }: { icon: typeof Mail; href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-ink-800 transition hover:bg-paper">
      <Icon className="size-4 shrink-0 text-gold-600" />
      <span className="truncate">{label}</span>
    </a>
  )
}
