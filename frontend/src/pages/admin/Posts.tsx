import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Newspaper, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Badge, Button, btnClass, Empty, Field, Input, Pagination, Select, Spinner, Textarea } from '../../components/ui'
import { api, qs, type Page, type Post, type PostKind, type StateWithReps, type Status } from '../../lib/api'
import { fmtShort, POST_KINDS } from '../../lib/format'
import { AdminHeader } from './AdminLayout'
import { MarkdownEditor, UploadField } from './editors'

export function PostsAdmin() {
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300)
    return () => clearTimeout(t)
  }, [q])
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'posts', status, page, term],
    queryFn: () => api.get<Page<Post>>(`/admin/posts${qs({ status, page, q: term, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <AdminHeader
        title="Publicações"
        subtitle="Notícias, eventos, palestras e comunicados do feed público."
        actions={
          <Link to="/painel/publicacoes/nova" className={btnClass('primary')}>
            <Plus className="size-4" /> Nova publicação
          </Link>
        }
      />
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Buscar por título…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setSp(e.target.value ? { status: e.target.value } : {})} className="!w-48">
          <option value="">Todos os status</option>
          <option value="PUBLISHED">Publicados</option>
          <option value="DRAFT">Rascunhos</option>
        </Select>
      </div>
      {isLoading ? (
        <Spinner />
      ) : data?.items.length ? (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Título</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">Tipo</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">Estado</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="hidden px-5 py-3 font-medium sm:table-cell">Atualizado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((p) => (
                <tr key={p.id} className="hover:bg-paper/50">
                  <td className="px-5 py-3.5">
                    <Link to={`/painel/publicacoes/${p.id}`} className="font-medium text-ink-900 hover:underline">
                      {p.title}
                    </Link>
                    {p.author_name && <p className="text-xs text-slate-500">por {p.author_name}</p>}
                  </td>
                  <td className="hidden px-5 py-3.5 md:table-cell">{POST_KINDS[p.kind]}</td>
                  <td className="hidden px-5 py-3.5 text-slate-500 md:table-cell">{p.state_uf ?? '—'}</td>
                  <td className="px-5 py-3.5">
                    <Badge tone={p.status === 'PUBLISHED' ? 'green' : 'slate'}>{p.status === 'PUBLISHED' ? 'No ar' : 'Rascunho'}</Badge>
                  </td>
                  <td className="hidden px-5 py-3.5 text-slate-500 sm:table-cell">{fmtShort(p.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={<Newspaper />} title="Nenhuma publicação">
          Crie a primeira publicação do feed.
        </Empty>
      )}
      {data && <Pagination page={data.page} total={data.total} perPage={data.per_page} onChange={(p) => setSp({ ...(status && { status }), page: String(p) })} />}
    </>
  )
}

interface PostForm {
  title: string
  excerpt: string
  body: string
  cover_url: string | null
  kind: PostKind
  state_uf: string
  video_url: string
  event_at: string
  event_location: string
  status: Status
}

const EMPTY: PostForm = {
  title: '',
  excerpt: '',
  body: '',
  cover_url: null,
  kind: 'NOTICIA',
  state_uf: '',
  video_url: '',
  event_at: '',
  event_location: '',
  status: 'DRAFT',
}

function toLocalInput(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16)
}

export function PostEditor() {
  const { id } = useParams()
  const isNew = !id
  const nav = useNavigate()
  const qc = useQueryClient()
  const [f, setF] = useState<PostForm>(EMPTY)
  const set = <K extends keyof PostForm>(k: K, v: PostForm[K]) => setF((s) => ({ ...s, [k]: v }))

  const { data: post, isLoading } = useQuery({
    queryKey: ['admin', 'post', id],
    queryFn: () => api.get<Post>(`/admin/posts/${id}`),
    enabled: !isNew,
  })
  const { data: states } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })

  useEffect(() => {
    if (post)
      setF({
        title: post.title,
        excerpt: post.excerpt ?? '',
        body: post.body,
        cover_url: post.cover_url,
        kind: post.kind,
        state_uf: post.state_uf ?? '',
        video_url: post.video_url ?? '',
        event_at: toLocalInput(post.event_at),
        event_location: post.event_location ?? '',
        status: post.status,
      })
  }, [post])

  const save = useMutation({
    mutationFn: (status: Status) => {
      const body = { ...f, status, event_at: f.event_at ? new Date(f.event_at).toISOString() : null }
      return isNew ? api.post<Post>('/admin/posts', body) : api.put<Post>(`/admin/posts/${id}`, body)
    },
    onSuccess: (p) => {
      toast.success(p.status === 'PUBLISHED' ? 'Publicação no ar!' : 'Rascunho salvo')
      qc.invalidateQueries({ queryKey: ['admin'] })
      qc.invalidateQueries({ queryKey: ['posts'] })
      qc.invalidateQueries({ queryKey: ['home'] })
      setF((s) => ({ ...s, status: p.status }))
      if (isNew) nav(`/painel/publicacoes/${p.id}`, { replace: true })
    },
    onError: (e) => toast.error(e.message),
  })
  const del = useMutation({
    mutationFn: () => api.del(`/admin/posts/${id}`),
    onSuccess: () => {
      toast.success('Publicação excluída')
      qc.invalidateQueries({ queryKey: ['admin'] })
      nav('/painel/publicacoes')
    },
  })

  if (!isNew && isLoading) return <Spinner />

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(f.status)
      }}
    >
      <Link to="/painel/publicacoes" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink-900">
        <ArrowLeft className="size-4" /> Publicações
      </Link>
      <AdminHeader
        title={isNew ? 'Nova publicação' : 'Editar publicação'}
        actions={
          <>
            {post?.status === 'PUBLISHED' && (
              <a href={`/noticias/${post.slug}`} target="_blank" rel="noreferrer" className={btnClass('ghost')}>
                <ExternalLink className="size-4" /> Ver no portal
              </a>
            )}
            <Button type="button" variant="secondary" loading={save.isPending && save.variables === 'DRAFT'} onClick={() => save.mutate('DRAFT')}>
              {f.status === 'PUBLISHED' ? 'Despublicar' : 'Salvar rascunho'}
            </Button>
            <Button type="button" loading={save.isPending && save.variables === 'PUBLISHED'} onClick={() => save.mutate('PUBLISHED')}>
              {f.status === 'PUBLISHED' ? 'Salvar alterações' : 'Publicar'}
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Input
            required
            placeholder="Título da publicação"
            value={f.title}
            onChange={(e) => set('title', e.target.value)}
            className="!h-14 font-serif !text-2xl"
          />
          <Field label="Resumo" hint="Aparece nos cards do feed e no topo da publicação.">
            <Textarea rows={2} value={f.excerpt} onChange={(e) => set('excerpt', e.target.value)} />
          </Field>
          <Field label="Conteúdo" block>
            <MarkdownEditor value={f.body} onChange={(v) => set('body', v)} placeholder="Escreva aqui. Use a barra de ferramentas ou Markdown." />
          </Field>
        </div>
        <div className="space-y-5">
          <div className="card space-y-4 p-5">
            <Field label="Tipo">
              <Select value={f.kind} onChange={(e) => set('kind', e.target.value as PostKind)}>
                {Object.entries(POST_KINDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estado / abrangência">
              <Select value={f.state_uf} onChange={(e) => set('state_uf', e.target.value)}>
                <option value="">Geral</option>
                {states?.map((s) => (
                  <option key={s.uf} value={s.uf}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            {f.kind === 'EVENTO' && (
              <>
                <Field label="Data e hora do evento">
                  <Input type="datetime-local" value={f.event_at} onChange={(e) => set('event_at', e.target.value)} />
                </Field>
                <Field label="Local">
                  <Input value={f.event_location} onChange={(e) => set('event_location', e.target.value)} placeholder="Auditório, cidade ou on-line" />
                </Field>
              </>
            )}
            <Field label="Vídeo (YouTube/Vimeo)">
              <Input value={f.video_url} onChange={(e) => set('video_url', e.target.value)} placeholder="https://youtube.com/…" />
            </Field>
          </div>
          <div className="card p-5">
            <p className="mb-2 text-[13px] font-medium text-ink-800">Imagem de capa</p>
            <UploadField value={f.cover_url} onChange={(u) => set('cover_url', u)} accept="image/*" label="Enviar imagem" />
          </div>
          {!isNew && (
            <Button
              type="button"
              variant="danger"
              className="w-full"
              loading={del.isPending}
              onClick={() => confirm('Excluir esta publicação definitivamente?') && del.mutate()}
            >
              <Trash2 className="size-4" /> Excluir publicação
            </Button>
          )}
        </div>
      </div>
    </form>
  )
}
