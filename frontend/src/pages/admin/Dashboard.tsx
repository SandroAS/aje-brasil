import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, FilePen, MailPlus, MapPinned, Newspaper, Plus, Users } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, btnClass, Spinner } from '../../components/ui'
import { api, type Post, type Stats } from '../../lib/api'
import { hasRole, useMe } from '../../lib/auth'
import { fmtShort, POST_KINDS } from '../../lib/format'
import { AdminHeader } from './AdminLayout'

interface DashboardData {
  stats: Stats
  drafts: number
  pending_invites: number
  users: number
  states_without_rep: { uf: string; name: string }[]
  recent_posts: Post[]
}

export default function Dashboard() {
  const { data: me } = useMe()
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get<DashboardData>('/admin/dashboard') })
  if (isLoading || !data) return <Spinner />
  const admin = hasRole(me, 'ADMIN')
  const superAdmin = hasRole(me, 'SUPER_ADMIN')
  const first = me?.name.split(' ')[0]

  return (
    <>
      <AdminHeader
        title={`Olá, ${first}`}
        subtitle="Aqui está um resumo do portal."
        actions={
          <>
            <Link to="/painel/publicacoes/nova" className={btnClass('primary')}>
              <Plus className="size-4" /> Nova publicação
            </Link>
            {superAdmin && (
              <Link to="/painel/usuarios?convidar=1" className={btnClass('secondary')}>
                <MailPlus className="size-4" /> Convidar
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={MapPinned} label="Estados com representação" value={`${data.stats.states_active}/27`} />
        <Kpi icon={Users} label="Representantes ativos" value={data.stats.representatives} />
        <Kpi icon={Newspaper} label="Publicações no ar" value={data.stats.posts} />
        <Kpi icon={BookOpen} label="Conteúdos no acervo" value={data.stats.library_items} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl text-ink-900">Atividade recente</h2>
            <Link to="/painel/publicacoes" className="text-sm text-ink-700 hover:text-ink-900">
              Ver tudo →
            </Link>
          </div>
          {data.recent_posts.length ? (
            <ul className="divide-y divide-line">
              {data.recent_posts.map((p) => (
                <li key={p.id}>
                  <Link to={`/painel/publicacoes/${p.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink-900">{p.title}</p>
                      <p className="text-xs text-slate-500">
                        {POST_KINDS[p.kind]} · atualizado {fmtShort(p.updated_at)}
                      </p>
                    </div>
                    <Badge tone={p.status === 'PUBLISHED' ? 'green' : 'slate'}>{p.status === 'PUBLISHED' ? 'No ar' : 'Rascunho'}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-slate-500">Nenhuma publicação ainda.</p>
          )}
        </div>

        <div className="space-y-4">
          {data.drafts > 0 && (
            <Link to="/painel/publicacoes?status=DRAFT" className="card flex items-center gap-4 p-5 transition hover:border-gold-300">
              <FilePen className="size-6 text-gold-600" />
              <div className="flex-1">
                <p className="font-medium text-ink-900">{data.drafts} rascunho(s)</p>
                <p className="text-xs text-slate-500">Conteúdos aguardando publicação</p>
              </div>
              <ArrowRight className="size-4 text-slate-400" />
            </Link>
          )}
          {superAdmin && (
            <Link to="/painel/usuarios" className="card flex items-center gap-4 p-5 transition hover:border-gold-300">
              <MailPlus className="size-6 text-gold-600" />
              <div className="flex-1">
                <p className="font-medium text-ink-900">{data.pending_invites} convite(s) pendente(s)</p>
                <p className="text-xs text-slate-500">{data.users} usuário(s) ativo(s)</p>
              </div>
              <ArrowRight className="size-4 text-slate-400" />
            </Link>
          )}
          {admin && (
            <div className="card p-5">
              <p className="font-medium text-ink-900">Estados sem representação ativa</p>
              <p className="mb-3 text-xs text-slate-500">{data.states_without_rep.length} de 27</p>
              <div className="flex flex-wrap gap-1.5">
                {data.states_without_rep.map((s) => (
                  <span key={s.uf} title={s.name} className="rounded-md bg-paper-2 px-2 py-1 text-xs font-semibold text-slate-500">
                    {s.uf}
                  </span>
                ))}
              </div>
              <Link to="/painel/pessoas" className="mt-4 inline-block text-sm text-ink-700 hover:text-ink-900">
                Cadastrar representantes →
              </Link>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function Kpi({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number | string }) {
  return (
    <div className="card relative overflow-hidden p-5">
      <Icon className="absolute -right-3 -top-3 size-20 text-gold-100" />
      <p className="relative font-serif text-4xl text-ink-900">{value}</p>
      <p className="relative mt-1 text-sm text-slate-500">{label}</p>
    </div>
  )
}
