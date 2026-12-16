import { useQuery } from '@tanstack/react-query'
import { BookOpen, Newspaper, Users } from 'lucide-react'
import { Link } from 'react-router'
import { Markdown, PageHeader } from '../../components/content'
import { useSite } from '../../components/Layout'
import { Avatar, Spinner } from '../../components/ui'
import { api, type Mandate } from '../../lib/api'

export default function About() {
  const { data: site, isLoading } = useSite()
  const { data: national } = useQuery({
    queryKey: ['state', 'br'],
    queryFn: () => api.get<{ current: Mandate[] }>('/states/br'),
  })
  return (
    <>
      <PageHeader eyebrow="Institucional" title="Sobre a AJE-Brasil">
        {site?.mission}
      </PageHeader>
      <div className="container-page grid gap-12 py-14 lg:grid-cols-[1fr_340px]">
        {isLoading ? <Spinner /> : <Markdown className="prose-lg">{site?.about ?? ''}</Markdown>}
        <aside className="space-y-4">
          {!!national?.current.length && (
            <div className="card p-6">
              <p className="eyebrow mb-4">Diretoria Nacional</p>
              <ul className="space-y-4">
                {national.current.map((m) => (
                  <li key={m.id}>
                    <Link to={`/pessoas/${m.person_slug}`} className="flex items-center gap-3 hover:opacity-80">
                      <Avatar name={m.person_name} src={m.person_photo} size={44} />
                      <div>
                        <p className="font-medium text-ink-900">{m.person_name}</p>
                        <p className="text-xs text-slate-500">{m.title}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {[
            { to: '/estados', icon: Users, t: 'Representações estaduais', d: 'Quem somos em cada estado' },
            { to: '/acervo', icon: BookOpen, t: 'Acervo', d: 'Legislação, perguntas e estudos' },
            { to: '/noticias', icon: Newspaper, t: 'Notícias', d: 'Eventos, palestras e novidades' },
          ].map(({ to, icon: Icon, t, d }) => (
            <Link key={to} to={to} className="card flex items-center gap-4 p-5 transition hover:border-gold-300">
              <div className="flex size-11 items-center justify-center rounded-xl bg-ink-900 text-gold-300">
                <Icon className="size-5" />
              </div>
              <div>
                <p className="font-medium text-ink-900">{t}</p>
                <p className="text-xs text-slate-500">{d}</p>
              </div>
            </Link>
          ))}
        </aside>
      </div>
    </>
  )
}
