import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { ExternalLink, KeyRound, PartyPopper } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useSite } from '../../components/Layout'
import { Button, btnClass, Field, Input, Spinner, Textarea } from '../../components/ui'
import { api, type Mandate, type Person, type SiteSettings, type StateInfo, type StateWithReps } from '../../lib/api'
import { hasRole, useMe } from '../../lib/auth'
import { fmtMonthYear } from '../../lib/format'
import { AdminHeader, RequireRole } from './AdminLayout'
import { MarkdownEditor } from './editors'
import { EMPTY_PERSON, PersonFields, personToForm, type PersonFormState } from './People'

// ---------------- Estados ----------------

export function StatesAdmin() {
  const { data: me } = useMe()
  const admin = hasRole(me, 'ADMIN')
  const { data: states, isLoading } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states') })
  const { data: profile } = useQuery({
    queryKey: ['admin', 'me-profile'],
    queryFn: () => api.get<{ person: Person; mandates: Mandate[] }>('/admin/me/profile'),
    enabled: !admin,
  })
  const today = new Date().toISOString().slice(0, 10)
  const myUfs = new Set(
    profile?.mandates.filter((m) => m.start_date <= today && (!m.end_date || m.end_date >= today)).map((m) => m.state_uf) ?? [],
  )
  const editable = states?.filter((s) => admin || myUfs.has(s.uf)) ?? []
  const [uf, setUf] = useState<string>('')
  useEffect(() => {
    if (!uf && editable.length) setUf(editable[0].uf)
  }, [editable, uf])
  const current = editable.find((s) => s.uf === uf)

  if (isLoading) return <Spinner />
  return (
    <>
      <AdminHeader title="Estados" subtitle="Canais de contato e apresentação de cada representação estadual." />
      {!editable.length ? (
        <div className="card p-10 text-center text-sm text-slate-500">Você não possui mandato vigente em nenhum estado.</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <div className="card max-h-[70vh] overflow-y-auto p-2">
            {editable.map((s) => (
              <button
                key={s.uf}
                onClick={() => setUf(s.uf)}
                className={clsx(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition',
                  uf === s.uf ? 'bg-ink-900 text-white' : 'hover:bg-paper',
                )}
              >
                <span className={clsx('w-7 text-xs font-bold', uf === s.uf ? 'text-gold-300' : 'text-gold-700')}>{s.uf}</span>
                <span className="flex-1 truncate">{s.name}</span>
                {s.representatives.length > 0 && <span className="size-1.5 rounded-full bg-emerald-500" />}
              </button>
            ))}
          </div>
          {current && <StateForm key={current.uf} state={current} />}
        </div>
      )}
    </>
  )
}

function StateForm({ state }: { state: StateInfo }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    email: state.email ?? '',
    phone: state.phone ?? '',
    whatsapp: state.whatsapp ?? '',
    instagram: state.instagram ?? '',
    website: state.website ?? '',
    city: state.city ?? '',
    address: state.address ?? '',
    about: state.about ?? '',
  })
  const save = useMutation({
    mutationFn: () => api.put(`/admin/states/${state.uf}`, f),
    onSuccess: () => {
      toast.success(`${state.name} atualizado`)
      qc.invalidateQueries({ queryKey: ['states'] })
      qc.invalidateQueries({ queryKey: ['state'] })
    },
    onError: (e) => toast.error(e.message),
  })
  const input = (k: keyof typeof f, label: string, ph?: string) => (
    <Field label={label}>
      <Input value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Field>
  )
  return (
    <form
      className="card space-y-5 p-6 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl text-ink-900">{state.uf === 'BR' ? 'AJE-Brasil (Nacional)' : `AJE ${state.name}`}</h2>
        <a href={`/estados/${state.uf.toLowerCase()}`} target="_blank" rel="noreferrer" className={btnClass('ghost', 'sm')}>
          <ExternalLink className="size-3.5" /> Ver página
        </a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {input('email', 'E-mail', 'contato@…')}
        {input('phone', 'Telefone')}
        {input('whatsapp', 'WhatsApp', '(11) 99999-9999')}
        {input('instagram', 'Instagram', '@aje…')}
        {input('website', 'Site')}
        {input('city', 'Cidade-sede')}
      </div>
      {input('address', 'Endereço')}
      <Field label="Sobre a representação" block>
        <MarkdownEditor rows={8} value={f.about} onChange={(v) => setF({ ...f, about: v })} placeholder="História, grupos de estudo, encontros regulares…" />
      </Field>
      <div className="flex justify-end">
        <Button loading={save.isPending}>Salvar</Button>
      </div>
    </form>
  )
}

// ---------------- Meu perfil ----------------

export function Profile() {
  const qc = useQueryClient()
  const [sp] = useSearchParams()
  const welcome = sp.get('bemvindo') === '1'
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'me-profile'],
    queryFn: () => api.get<{ person: Person; mandates: Mandate[] }>('/admin/me/profile'),
    retry: false,
  })
  const [f, setF] = useState<PersonFormState>(EMPTY_PERSON)
  const set = <K extends keyof PersonFormState>(k: K, v: PersonFormState[K]) => setF((s) => ({ ...s, [k]: v }))
  useEffect(() => {
    if (data) setF(personToForm(data.person))
  }, [data])
  const save = useMutation({
    mutationFn: () => api.put('/admin/me/profile', f),
    onSuccess: () => {
      toast.success('Perfil atualizado')
      qc.invalidateQueries({ queryKey: ['me'] })
      qc.invalidateQueries({ queryKey: ['admin', 'me-profile'] })
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <>
      <AdminHeader
        title="Meu perfil"
        subtitle="Estas informações aparecem na sua página pública e na página do estado que você representa."
        actions={
          data?.mandates.length ? (
            <a href={`/pessoas/${data.person.slug}`} target="_blank" rel="noreferrer" className={btnClass('ghost')}>
              <ExternalLink className="size-4" /> Ver perfil público
            </a>
          ) : undefined
        }
      />
      {welcome && (
        <div className="mb-6 flex items-center gap-4 rounded-2xl border border-gold-200 bg-gold-100/60 p-5">
          <PartyPopper className="size-8 shrink-0 text-gold-700" />
          <div>
            <p className="font-serif text-lg text-ink-900">Seu acesso foi criado!</p>
            <p className="text-sm text-slate-600">Comece completando sua foto e seu mini currículo.</p>
          </div>
        </div>
      )}
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <div className="card p-8 text-sm text-slate-500">Sua conta não está vinculada a um perfil público.</div>
      ) : (
        <>
          <form
            className="card p-6 sm:p-8"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate()
            }}
          >
            <PersonFields f={f} set={set} />
            <div className="mt-6 flex justify-end border-t border-line pt-6">
              <Button loading={save.isPending}>Salvar perfil</Button>
            </div>
          </form>
          {!!data?.mandates.length && (
            <div className="card mt-6 p-6">
              <h2 className="mb-3 text-xl text-ink-900">Meus mandatos</h2>
              <ul className="space-y-2 text-sm">
                {data.mandates.map((m) => (
                  <li key={m.id} className="flex justify-between gap-4">
                    <span className="font-medium text-ink-900">
                      {m.title} · {m.state_name}
                    </span>
                    <span className="text-slate-500">
                      {fmtMonthYear(m.start_date)} — {m.end_date ? fmtMonthYear(m.end_date) : 'atual'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <PasswordCard />
    </>
  )
}

function PasswordCard() {
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' })
  const save = useMutation({
    mutationFn: () => {
      if (f.new_password !== f.confirm) throw new Error('As senhas não conferem')
      return api.put('/admin/me/password', { current_password: f.current_password, new_password: f.new_password })
    },
    onSuccess: () => {
      toast.success('Senha alterada. Outras sessões foram encerradas.')
      setF({ current_password: '', new_password: '', confirm: '' })
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <form
      className="card mt-6 p-6 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <h2 className="mb-4 flex items-center gap-2 text-xl text-ink-900">
        <KeyRound className="size-5 text-gold-600" /> Alterar senha
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Senha atual">
          <Input type="password" required autoComplete="current-password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} />
        </Field>
        <Field label="Nova senha">
          <Input type="password" required minLength={8} autoComplete="new-password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} />
        </Field>
        <Field label="Confirmar">
          <Input type="password" required autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" loading={save.isPending}>
          Alterar senha
        </Button>
      </div>
    </form>
  )
}

// ---------------- Institucional ----------------

export function SiteAdmin() {
  return (
    <RequireRole min="ADMIN">
      <SiteInner />
    </RequireRole>
  )
}

function SiteInner() {
  const qc = useQueryClient()
  const { data, isLoading } = useSite()
  const [f, setF] = useState<SiteSettings>({})
  useEffect(() => {
    if (data) setF(data)
  }, [data])
  const save = useMutation({
    mutationFn: () => api.put<SiteSettings>('/admin/site', f),
    onSuccess: (d) => {
      qc.setQueryData(['site'], d)
      toast.success('Conteúdo institucional salvo')
    },
    onError: (e) => toast.error(e.message),
  })
  if (isLoading) return <Spinner />
  const input = (k: keyof SiteSettings, label: string, ph?: string) => (
    <Field label={label}>
      <Input value={f[k] ?? ''} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Field>
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <AdminHeader title="Institucional" subtitle="Textos da página inicial, página “Sobre” e canais oficiais." actions={<Button loading={save.isPending}>Salvar</Button>} />
      <div className="space-y-6">
        <div className="card space-y-4 p-6">
          <h2 className="text-xl text-ink-900">Página inicial</h2>
          {input('hero_title', 'Título principal')}
          <Field label="Subtítulo">
            <Textarea rows={2} value={f.hero_subtitle ?? ''} onChange={(e) => setF({ ...f, hero_subtitle: e.target.value })} />
          </Field>
          <Field label="Missão" hint="Aparece no rodapé e na página Sobre.">
            <Textarea rows={2} value={f.mission ?? ''} onChange={(e) => setF({ ...f, mission: e.target.value })} />
          </Field>
        </div>
        <div className="card space-y-4 p-6">
          <h2 className="text-xl text-ink-900">Página “Sobre”</h2>
          <MarkdownEditor rows={14} value={f.about ?? ''} onChange={(v) => setF({ ...f, about: v })} />
        </div>
        <div className="card grid gap-4 p-6 sm:grid-cols-2">
          <h2 className="text-xl text-ink-900 sm:col-span-2">Canais oficiais</h2>
          {input('contact_email', 'E-mail institucional')}
          {input('instagram', 'Instagram', '@ajebrasil')}
          {input('youtube', 'YouTube', 'youtube.com/@…')}
          {input('facebook', 'Facebook')}
        </div>
      </div>
    </form>
  )
}
