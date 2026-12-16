import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarRange, ExternalLink, KeyRound, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Avatar, Badge, Button, btnClass, Empty, Field, Input, Modal, Select, Spinner, Switch, Textarea } from '../../components/ui'
import { api, qs, type Mandate, type Person, type PersonListItem, type StateWithReps } from '../../lib/api'
import { fmtMonthYear } from '../../lib/format'
import { AdminHeader } from './AdminLayout'
import { UploadField } from './editors'

export function PeopleAdmin() {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 250)
    return () => clearTimeout(t)
  }, [q])
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'people', term],
    queryFn: () => api.get<PersonListItem[]>(`/admin/people${qs({ q: term })}`),
  })
  return (
    <>
      <AdminHeader
        title="Pessoas e mandatos"
        subtitle="Representantes atuais, antigos e futuros, com mini currículo e histórico de mandatos."
        actions={
          <Link to="/painel/pessoas/nova" className={btnClass('primary')}>
            <Plus className="size-4" /> Nova pessoa
          </Link>
        }
      />
      <div className="relative mb-5">
        <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <Input placeholder="Buscar por nome…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
      </div>
      {isLoading ? (
        <Spinner />
      ) : data?.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {data.map((p) => (
            <Link key={p.id} to={`/painel/pessoas/${p.id}`} className="card flex items-center gap-4 p-4 transition hover:border-gold-300">
              <Avatar name={p.full_name} src={p.photo_url} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink-900">{p.full_name}</p>
                <p className="truncate text-xs text-slate-500">{p.current_mandates ?? p.headline ?? `${p.mandate_count} mandato(s)`}</p>
              </div>
              {p.has_account && (
                <span title="Possui acesso ao painel">
                  <KeyRound className="size-4 text-gold-600" />
                </span>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <Empty icon={<UsersRound />} title="Nenhuma pessoa cadastrada" />
      )}
    </>
  )
}

export interface PersonFormState {
  full_name: string
  photo_url: string | null
  headline: string
  bio: string
  contact_email: string
  contact_phone: string
  show_contact: boolean
  linkedin: string
  instagram: string
  website: string
}

export const EMPTY_PERSON: PersonFormState = {
  full_name: '',
  photo_url: null,
  headline: '',
  bio: '',
  contact_email: '',
  contact_phone: '',
  show_contact: true,
  linkedin: '',
  instagram: '',
  website: '',
}

export function personToForm(p: Person): PersonFormState {
  return {
    full_name: p.full_name,
    photo_url: p.photo_url,
    headline: p.headline ?? '',
    bio: p.bio ?? '',
    contact_email: p.contact_email ?? '',
    contact_phone: p.contact_phone ?? '',
    show_contact: p.show_contact,
    linkedin: p.linkedin ?? '',
    instagram: p.instagram ?? '',
    website: p.website ?? '',
  }
}

export function PersonFields({ f, set }: { f: PersonFormState; set: <K extends keyof PersonFormState>(k: K, v: PersonFormState[K]) => void }) {
  return (
    <div className="grid gap-6 md:grid-cols-[200px_1fr]">
      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-800">Foto</p>
        {f.photo_url ? (
          <div className="flex flex-col items-center gap-3">
            <Avatar name={f.full_name || '?'} src={f.photo_url} size={160} />
            <button type="button" onClick={() => set('photo_url', null)} className="text-xs text-red-600 hover:underline">
              Remover foto
            </button>
          </div>
        ) : (
          <UploadField value={null} onChange={(u) => set('photo_url', u)} accept="image/*" label="Enviar foto" />
        )}
      </div>
      <div className="space-y-4">
        <Field label="Nome completo">
          <Input required value={f.full_name} onChange={(e) => set('full_name', e.target.value)} />
        </Field>
        <Field label="Título profissional" hint="Ex.: Advogada · Mestre em Direito Civil">
          <Input value={f.headline} onChange={(e) => set('headline', e.target.value)} />
        </Field>
        <Field label="Mini currículo" hint="Formação, atuação profissional e trajetória no movimento espírita. Aceita Markdown.">
          <Textarea rows={7} value={f.bio} onChange={(e) => set('bio', e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail de contato">
            <Input type="email" value={f.contact_email} onChange={(e) => set('contact_email', e.target.value)} />
          </Field>
          <Field label="Telefone de contato">
            <Input value={f.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} />
          </Field>
          <Field label="LinkedIn">
            <Input value={f.linkedin} onChange={(e) => set('linkedin', e.target.value)} placeholder="linkedin.com/in/…" />
          </Field>
          <Field label="Instagram">
            <Input value={f.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="@usuario" />
          </Field>
          <Field label="Site" className="sm:col-span-2">
            <Input value={f.website} onChange={(e) => set('website', e.target.value)} />
          </Field>
        </div>
        <Switch checked={f.show_contact} onChange={(v) => set('show_contact', v)} label="Exibir e-mail e telefone no perfil público" />
      </div>
    </div>
  )
}

export function PersonEditor() {
  const { id } = useParams()
  const isNew = !id
  const nav = useNavigate()
  const qc = useQueryClient()
  const [f, setF] = useState<PersonFormState>(EMPTY_PERSON)
  const set = <K extends keyof PersonFormState>(k: K, v: PersonFormState[K]) => setF((s) => ({ ...s, [k]: v }))
  const [mandate, setMandate] = useState<Partial<Mandate> | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'person', id],
    queryFn: () => api.get<{ person: Person; mandates: Mandate[] }>(`/admin/people/${id}`),
    enabled: !isNew,
  })
  useEffect(() => {
    if (data) setF(personToForm(data.person))
  }, [data])

  const save = useMutation({
    mutationFn: () => (isNew ? api.post<Person>('/admin/people', f) : api.put<Person>(`/admin/people/${id}`, f)),
    onSuccess: (p) => {
      toast.success('Perfil salvo')
      qc.invalidateQueries({ queryKey: ['admin'] })
      qc.invalidateQueries({ queryKey: ['states'] })
      if (isNew) nav(`/painel/pessoas/${p.id}`, { replace: true })
    },
    onError: (e) => toast.error(e.message),
  })
  const del = useMutation({
    mutationFn: () => api.del(`/admin/people/${id}`),
    onSuccess: () => {
      toast.success('Pessoa removida')
      qc.invalidateQueries({ queryKey: ['admin'] })
      nav('/painel/pessoas')
    },
    onError: (e) => toast.error(e.message),
  })
  const delMandate = useMutation({
    mutationFn: (mid: string) => api.del(`/admin/mandates/${mid}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'person', id] }),
  })

  if (!isNew && isLoading) return <Spinner />
  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <Link to="/painel/pessoas" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-ink-900">
        <ArrowLeft className="size-4" /> Pessoas
      </Link>
      <AdminHeader
        title={isNew ? 'Nova pessoa' : f.full_name}
        subtitle={data?.person.has_account ? 'Esta pessoa possui acesso ao painel.' : undefined}
        actions={
          !isNew &&
          !!data?.mandates.length && (
            <a href={`/pessoas/${data.person.slug}`} target="_blank" rel="noreferrer" className={btnClass('ghost')}>
              <ExternalLink className="size-4" /> Perfil público
            </a>
          )
        }
      />
      <form
        className="card p-6 sm:p-8"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <PersonFields f={f} set={set} />
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-6">
          {!isNew && (
            <Button type="button" variant="danger" loading={del.isPending} onClick={() => confirm('Excluir esta pessoa e todos os seus mandatos?') && del.mutate()}>
              <Trash2 className="size-4" /> Excluir
            </Button>
          )}
          <Button loading={save.isPending}>{isNew ? 'Cadastrar e continuar' : 'Salvar perfil'}</Button>
        </div>
      </form>

      {!isNew && data && (
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-2xl text-ink-900">Mandatos</h2>
              <p className="text-sm text-slate-500">Representações atuais, passadas e futuras desta pessoa.</p>
            </div>
            <Button variant="secondary" onClick={() => setMandate({ person_id: data.person.id, start_date: today, state_uf: '', title: 'Representante Estadual' })}>
              <Plus className="size-4" /> Adicionar mandato
            </Button>
          </div>
          {data.mandates.length ? (
            <div className="card divide-y divide-line">
              {data.mandates.map((m) => {
                const status = m.start_date > today ? ['Futuro', 'blue'] : m.end_date && m.end_date < today ? ['Encerrado', 'slate'] : ['Atual', 'green']
                return (
                  <div key={m.id} className="flex items-center gap-4 px-5 py-4">
                    <div className="flex size-11 items-center justify-center rounded-xl bg-gold-100 text-sm font-bold text-gold-700">{m.state_uf}</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-900">
                        {m.title} · {m.state_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {fmtMonthYear(m.start_date)} — {m.end_date ? fmtMonthYear(m.end_date) : 'sem término definido'}
                      </p>
                    </div>
                    <Badge tone={status[1] as 'blue'}>{status[0]}</Badge>
                    <button onClick={() => setMandate(m)} className="rounded-lg p-2 text-slate-500 hover:bg-paper">
                      <Pencil className="size-4" />
                    </button>
                    <button onClick={() => confirm('Remover este mandato?') && delMandate.mutate(m.id)} className="rounded-lg p-2 text-red-600 hover:bg-red-50">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <Empty icon={<CalendarRange />} title="Nenhum mandato">
              Adicione um mandato para que esta pessoa apareça na página do estado.
            </Empty>
          )}
        </section>
      )}
      {mandate && <MandateModal initial={mandate} onClose={() => setMandate(null)} personId={id!} />}
    </>
  )
}

function MandateModal({ initial, onClose, personId }: { initial: Partial<Mandate>; onClose: () => void; personId: string }) {
  const qc = useQueryClient()
  const [m, setM] = useState({
    state_uf: initial.state_uf ?? '',
    title: initial.title ?? '',
    start_date: initial.start_date ?? '',
    end_date: initial.end_date ?? '',
    notes: initial.notes ?? '',
  })
  const { data: states } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...m, person_id: personId, end_date: m.end_date || null }
      return initial.id ? api.put(`/admin/mandates/${initial.id}`, body) : api.post('/admin/mandates', body)
    },
    onSuccess: () => {
      toast.success('Mandato salvo')
      qc.invalidateQueries({ queryKey: ['admin', 'person', personId] })
      qc.invalidateQueries({ queryKey: ['states'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Modal open onClose={onClose} title={initial.id ? 'Editar mandato' : 'Novo mandato'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <Field label="Estado">
          <Select required value={m.state_uf} onChange={(e) => setM({ ...m, state_uf: e.target.value })}>
            <option value="">Selecione…</option>
            {states?.map((s) => (
              <option key={s.uf} value={s.uf}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cargo / função">
          <Input required value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} list="titles" />
          <datalist id="titles">
            <option value="Representante Estadual" />
            <option value="Vice-representante Estadual" />
            <option value="Presidente Nacional" />
            <option value="Vice-presidente Nacional" />
            <option value="Secretário(a)" />
            <option value="Tesoureiro(a)" />
          </datalist>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Início">
            <Input type="date" required value={m.start_date} onChange={(e) => setM({ ...m, start_date: e.target.value })} />
          </Field>
          <Field label="Término" hint="Deixe vazio se ainda vigente">
            <Input type="date" value={m.end_date} onChange={(e) => setM({ ...m, end_date: e.target.value })} />
          </Field>
        </div>
        <Field label="Observações (interno)">
          <Textarea rows={2} value={m.notes} onChange={(e) => setM({ ...m, notes: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending}>Salvar mandato</Button>
        </div>
      </form>
    </Modal>
  )
}
