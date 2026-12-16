import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, ExternalLink, FolderTree, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { LIBRARY_ICON } from '../../components/content'
import { Badge, Button, btnClass, Empty, Field, Input, Modal, Pagination, Select, Spinner, Textarea } from '../../components/ui'
import { api, qs, type Category, type LibraryItem, type LibraryKind, type Page, type Status } from '../../lib/api'
import { fmtShort, LIBRARY_KINDS } from '../../lib/format'
import { AdminHeader } from './AdminLayout'
import { MarkdownEditor, TagInput, UploadField } from './editors'

export function LibraryAdmin() {
  const [kind, setKind] = useState('')
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [catsOpen, setCatsOpen] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'library', kind, page, term],
    queryFn: () => api.get<Page<LibraryItem>>(`/admin/library${qs({ kind, page, q: term, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <AdminHeader
        title="Acervo"
        subtitle="Base de conhecimento pública: legislação comentada, perguntas, estudos, vídeos e documentos."
        actions={
          <>
            <Button variant="secondary" onClick={() => setCatsOpen(true)}>
              <FolderTree className="size-4" /> Temas
            </Button>
            <Link to="/painel/acervo/novo" className={btnClass('primary')}>
              <Plus className="size-4" /> Novo conteúdo
            </Link>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
        </div>
        <Select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value)
            setPage(1)
          }}
          className="!w-56"
        >
          <option value="">Todos os tipos</option>
          {Object.entries(LIBRARY_KINDS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.plural}
            </option>
          ))}
        </Select>
      </div>
      {isLoading ? (
        <Spinner />
      ) : data?.items.length ? (
        <div className="card divide-y divide-line">
          {data.items.map((i) => {
            const Icon = LIBRARY_ICON[i.kind]
            return (
              <Link key={i.id} to={`/painel/acervo/${i.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-paper/50">
                <div className="flex size-10 items-center justify-center rounded-xl bg-gold-100 text-gold-700">
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">{i.title}</p>
                  <p className="text-xs text-slate-500">
                    {LIBRARY_KINDS[i.kind].label}
                    {i.category_name && ` · ${i.category_name}`} · {fmtShort(i.updated_at)}
                  </p>
                </div>
                <Badge tone={i.status === 'PUBLISHED' ? 'green' : 'slate'}>{i.status === 'PUBLISHED' ? 'No ar' : 'Rascunho'}</Badge>
              </Link>
            )
          })}
        </div>
      ) : (
        <Empty icon={<BookOpen />} title="Nenhum conteúdo">
          Cadastre o primeiro item do acervo.
        </Empty>
      )}
      {data && <Pagination page={data.page} total={data.total} perPage={data.per_page} onChange={setPage} />}
      <CategoriesModal open={catsOpen} onClose={() => setCatsOpen(false)} />
    </>
  )
}

function CategoriesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const { data: cats } = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/library/categories') })
  const [edit, setEdit] = useState<{ id?: string; name: string; description: string } | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['categories'] })
  const save = useMutation({
    mutationFn: () =>
      edit?.id ? api.put(`/admin/categories/${edit.id}`, edit) : api.post('/admin/categories', edit),
    onSuccess: () => {
      setEdit(null)
      refresh()
      toast.success('Tema salvo')
    },
    onError: (e) => toast.error(e.message),
  })
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/admin/categories/${id}`),
    onSuccess: refresh,
  })
  return (
    <Modal open={open} onClose={onClose} title="Temas do acervo">
      <ul className="mb-4 divide-y divide-line rounded-xl border border-line">
        {cats?.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink-900">{c.name}</p>
              <p className="truncate text-xs text-slate-500">{c.item_count} conteúdo(s)</p>
            </div>
            <button onClick={() => setEdit({ id: c.id, name: c.name, description: c.description ?? '' })} className="rounded-lg p-2 text-slate-500 hover:bg-paper">
              <Pencil className="size-4" />
            </button>
            <button
              onClick={() => confirm(`Excluir o tema "${c.name}"? Os conteúdos ficarão sem tema.`) && del.mutate(c.id)}
              className="rounded-lg p-2 text-red-600 hover:bg-red-50"
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {edit ? (
        <form
          className="space-y-3 rounded-xl bg-paper p-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <Field label="Nome">
            <Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          </Field>
          <Field label="Descrição">
            <Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
              Cancelar
            </Button>
            <Button loading={save.isPending}>Salvar</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setEdit({ name: '', description: '' })}>
          <Plus className="size-4" /> Novo tema
        </Button>
      )}
    </Modal>
  )
}

interface ItemForm {
  title: string
  kind: LibraryKind
  category_id: string
  summary: string
  body: string
  legal_reference: string
  file_url: string | null
  file_name: string | null
  video_url: string
  tags: string[]
  status: Status
}

const EMPTY: ItemForm = {
  title: '',
  kind: 'PERGUNTA',
  category_id: '',
  summary: '',
  body: '',
  legal_reference: '',
  file_url: null,
  file_name: null,
  video_url: '',
  tags: [],
  status: 'DRAFT',
}

const TITLE_HINT: Record<LibraryKind, string> = {
  PERGUNTA: 'Escreva a pergunta, ex.: “Como o Espiritismo vê a eutanásia?”',
  LEGISLACAO: 'Nome da norma ou do tema, ex.: “Lei de Transplantes”',
  TEXTO: 'Título do estudo ou artigo',
  VIDEO: 'Título do vídeo',
  DOCUMENTO: 'Nome do documento',
}

export function LibraryEditor() {
  const { id } = useParams()
  const isNew = !id
  const nav = useNavigate()
  const qc = useQueryClient()
  const [f, setF] = useState<ItemForm>(EMPTY)
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => setF((s) => ({ ...s, [k]: v }))
  const { data: item, isLoading } = useQuery({
    queryKey: ['admin', 'library-item', id],
    queryFn: () => api.get<LibraryItem>(`/admin/library/${id}`),
    enabled: !isNew,
  })
  const { data: cats } = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/library/categories') })
  useEffect(() => {
    if (item)
      setF({
        title: item.title,
        kind: item.kind,
        category_id: item.category_id ?? '',
        summary: item.summary ?? '',
        body: item.body,
        legal_reference: item.legal_reference ?? '',
        file_url: item.file_url,
        file_name: item.file_name,
        video_url: item.video_url ?? '',
        tags: item.tags,
        status: item.status,
      })
  }, [item])

  const save = useMutation({
    mutationFn: (status: Status) => {
      const body = { ...f, status, category_id: f.category_id || null }
      return isNew ? api.post<LibraryItem>('/admin/library', body) : api.put<LibraryItem>(`/admin/library/${id}`, body)
    },
    onSuccess: (i) => {
      toast.success(i.status === 'PUBLISHED' ? 'Conteúdo publicado!' : 'Rascunho salvo')
      setF((s) => ({ ...s, status: i.status }))
      qc.invalidateQueries({ queryKey: ['admin'] })
      qc.invalidateQueries({ queryKey: ['library'] })
      qc.invalidateQueries({ queryKey: ['categories'] })
      if (isNew) nav(`/painel/acervo/${i.id}`, { replace: true })
    },
    onError: (e) => toast.error(e.message),
  })
  const del = useMutation({
    mutationFn: () => api.del(`/admin/library/${id}`),
    onSuccess: () => {
      toast.success('Conteúdo excluído')
      qc.invalidateQueries({ queryKey: ['admin'] })
      nav('/painel/acervo')
    },
  })
  if (!isNew && isLoading) return <Spinner />

  return (
    <div>
      <Link to="/painel/acervo" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink-900">
        <ArrowLeft className="size-4" /> Acervo
      </Link>
      <AdminHeader
        title={isNew ? 'Novo conteúdo' : 'Editar conteúdo'}
        actions={
          <>
            {item?.status === 'PUBLISHED' && (
              <a href={`/acervo/${item.slug}`} target="_blank" rel="noreferrer" className={btnClass('ghost')}>
                <ExternalLink className="size-4" /> Ver no portal
              </a>
            )}
            <Button variant="secondary" loading={save.isPending && save.variables === 'DRAFT'} onClick={() => save.mutate('DRAFT')}>
              {f.status === 'PUBLISHED' ? 'Despublicar' : 'Salvar rascunho'}
            </Button>
            <Button loading={save.isPending && save.variables === 'PUBLISHED'} onClick={() => save.mutate('PUBLISHED')}>
              {f.status === 'PUBLISHED' ? 'Salvar alterações' : 'Publicar'}
            </Button>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {(Object.keys(LIBRARY_KINDS) as LibraryKind[]).map((k) => {
          const Icon = LIBRARY_ICON[k]
          return (
            <button
              key={k}
              type="button"
              onClick={() => set('kind', k)}
              className={
                'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ' +
                (f.kind === k ? 'bg-ink-900 text-white' : 'bg-white text-slate-600 ring-1 ring-line hover:text-ink-900')
              }
            >
              <Icon className="size-4" /> {LIBRARY_KINDS[k].label}
            </button>
          )
        })}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Input required placeholder={TITLE_HINT[f.kind]} value={f.title} onChange={(e) => set('title', e.target.value)} className="!h-14 font-serif !text-2xl" />
          <Field label="Resumo" hint="Uma ou duas frases que aparecem na listagem e na busca.">
            <Textarea rows={2} value={f.summary} onChange={(e) => set('summary', e.target.value)} />
          </Field>
          <Field label={f.kind === 'PERGUNTA' ? 'Resposta / orientação' : 'Conteúdo'} block>
            <MarkdownEditor value={f.body} onChange={(v) => set('body', v)} />
          </Field>
        </div>
        <div className="space-y-5">
          <div className="card space-y-4 p-5">
            <Field label="Tema">
              <Select value={f.category_id} onChange={(e) => set('category_id', e.target.value)}>
                <option value="">Sem tema</option>
                {cats?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Referência legal" hint="Ex.: Lei nº 9.434/1997, CF art. 5º">
              <Input value={f.legal_reference} onChange={(e) => set('legal_reference', e.target.value)} />
            </Field>
            <Field label="Palavras-chave" block>
              <TagInput value={f.tags} onChange={(v) => set('tags', v)} />
            </Field>
            <Field label="Vídeo (YouTube/Vimeo)">
              <Input value={f.video_url} onChange={(e) => set('video_url', e.target.value)} placeholder="https://…" />
            </Field>
          </div>
          <div className="card p-5">
            <p className="mb-2 text-[13px] font-medium text-ink-800">Arquivo anexo</p>
            <UploadField
              kind="file"
              value={f.file_url}
              onChange={(u, name) => setF((s) => ({ ...s, file_url: u, file_name: u ? (name ?? s.file_name) : null }))}
              accept=".pdf,.doc,.docx,.odt,.ppt,.pptx,.xls,.xlsx,.txt,.mp3,.mp4,image/*"
              label="Enviar PDF, documento, áudio…"
            />
            {f.file_url && (
              <Field label="Nome exibido" className="mt-3">
                <Input value={f.file_name ?? ''} onChange={(e) => set('file_name', e.target.value)} />
              </Field>
            )}
          </div>
          {!isNew && (
            <Button variant="danger" className="w-full" loading={del.isPending} onClick={() => confirm('Excluir este conteúdo definitivamente?') && del.mutate()}>
              <Trash2 className="size-4" /> Excluir conteúdo
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
