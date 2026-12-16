import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, MailPlus, RotateCw, ShieldCheck, UserX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Avatar, Badge, Button, Field, Input, Modal, Select, Spinner, Textarea } from '../../components/ui'
import { api, type Invite, type PersonListItem, type Role, type StateWithReps, type UserRow } from '../../lib/api'
import { useMe } from '../../lib/auth'
import { fmtShort, ROLES } from '../../lib/format'
import { AdminHeader, RequireRole } from './AdminLayout'

const INVITE_STATUS: Record<Invite['status'], [string, 'gold' | 'green' | 'slate' | 'red']> = {
  PENDING: ['Pendente', 'gold'],
  ACCEPTED: ['Aceito', 'green'],
  EXPIRED: ['Expirado', 'slate'],
  REVOKED: ['Cancelado', 'red'],
}

export default function UsersAdmin() {
  return (
    <RequireRole min="SUPER_ADMIN">
      <UsersInner />
    </RequireRole>
  )
}

function UsersInner() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const [inviteOpen, setInviteOpen] = useState(sp.get('convidar') === '1')
  const [link, setLink] = useState<{ link: string; email_sent: boolean } | null>(null)
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<UserRow[]>('/admin/users') })
  const invites = useQuery({ queryKey: ['admin', 'invites'], queryFn: () => api.get<Invite[]>('/admin/invites') })
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] })

  const updateUser = useMutation({
    mutationFn: ({ id, ...body }: { id: string; role?: Role; active?: boolean }) => api.put(`/admin/users/${id}`, body),
    onSuccess: () => {
      toast.success('Usuário atualizado')
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const resend = useMutation({
    mutationFn: (id: string) => api.post<{ link: string; email_sent: boolean }>(`/admin/invites/${id}/resend`),
    onSuccess: (r) => {
      setLink(r)
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => api.del(`/admin/invites/${id}`),
    onSuccess: () => {
      toast.success('Convite cancelado')
      refresh()
    },
  })

  return (
    <>
      <AdminHeader
        title="Usuários e convites"
        subtitle="O cadastro no painel é feito exclusivamente por convite."
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <MailPlus className="size-4" /> Enviar convite
          </Button>
        }
      />

      <section className="mb-10">
        <h2 className="mb-3 text-xl text-ink-900">Convites</h2>
        {invites.isLoading ? (
          <Spinner />
        ) : invites.data?.length ? (
          <div className="card divide-y divide-line">
            {invites.data.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink-900">{i.email}</p>
                  <p className="text-xs text-slate-500">
                    {ROLES[i.role]}
                    {i.mandate_title && ` · ${i.mandate_title} (${i.state_uf})`}
                    {i.person_name && ` · vinculado a ${i.person_name}`} · enviado {fmtShort(i.created_at)}
                    {i.status === 'PENDING' && ` · expira ${fmtShort(i.expires_at)}`}
                  </p>
                </div>
                <Badge tone={INVITE_STATUS[i.status][1]}>{INVITE_STATUS[i.status][0]}</Badge>
                {i.status !== 'ACCEPTED' && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => resend.mutate(i.id)} title="Gerar novo link e reenviar">
                      <RotateCw className="size-3.5" /> Reenviar
                    </Button>
                    {i.status === 'PENDING' && (
                      <Button size="sm" variant="ghost" onClick={() => revoke.mutate(i.id)} title="Cancelar convite">
                        <X className="size-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Nenhum convite enviado.</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl text-ink-900">Usuários</h2>
        {users.isLoading ? (
          <Spinner />
        ) : (
          <div className="card divide-y divide-line">
            {users.data?.map((u) => (
              <div key={u.id} className={'flex flex-wrap items-center gap-4 px-5 py-4 ' + (u.active ? '' : 'opacity-50')}>
                <Avatar name={u.person_name ?? u.email} src={u.person_photo} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink-900">
                    {u.person_name ?? u.email} {!u.active && <Badge tone="red">Inativo</Badge>}
                  </p>
                  <p className="text-xs text-slate-500">
                    {u.email} · {u.last_login_at ? `último acesso ${fmtShort(u.last_login_at)}` : 'nunca acessou'}
                  </p>
                </div>
                {u.id === me?.id ? (
                  <Badge tone="gold">
                    <ShieldCheck className="size-3" /> Você · {ROLES[u.role]}
                  </Badge>
                ) : (
                  <>
                    <Select
                      value={u.role}
                      onChange={(e) => updateUser.mutate({ id: u.id, role: e.target.value as Role })}
                      className="!h-9 !w-44 !text-sm"
                    >
                      {Object.entries(ROLES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      variant={u.active ? 'ghost' : 'secondary'}
                      onClick={() => (u.active ? confirm(`Desativar o acesso de ${u.email}?`) : true) && updateUser.mutate({ id: u.id, active: !u.active })}
                    >
                      {u.active ? <UserX className="size-3.5" /> : <Check className="size-3.5" />}
                      {u.active ? 'Desativar' : 'Reativar'}
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-6 grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
          <RoleHelp role="Super admin">Tudo, inclusive convites e gestão de usuários.</RoleHelp>
          <RoleHelp role="Administrador">Feed, acervo, pessoas, mandatos, estados e conteúdo institucional.</RoleHelp>
          <RoleHelp role="Representante">Seu perfil, suas publicações e os contatos do estado que representa.</RoleHelp>
        </div>
      </section>

      <InviteModal
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false)
          if (sp.get('convidar')) setSp({})
        }}
        onCreated={(r) => {
          setInviteOpen(false)
          setLink(r)
          refresh()
        }}
      />
      <Modal open={!!link} onClose={() => setLink(null)} title="Convite pronto">
        {link && <InviteLink {...link} />}
      </Modal>
    </>
  )
}

function RoleHelp({ role, children }: { role: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/60 p-4 ring-1 ring-line">
      <p className="font-medium text-ink-900">{role}</p>
      <p className="mt-1 text-xs">{children}</p>
    </div>
  )
}

function InviteLink({ link, email_sent }: { link: string; email_sent: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <p className="mb-4 text-sm text-slate-600">
        {email_sent
          ? 'O convite foi enviado por e-mail. Se preferir, compartilhe também o link abaixo (por WhatsApp, por exemplo).'
          : 'O envio de e-mail não está configurado. Copie o link abaixo e envie para a pessoa convidada.'}
      </p>
      <div className="flex gap-2">
        <Input readOnly value={link} onFocus={(e) => e.target.select()} className="font-mono !text-xs" />
        <Button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(link)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
    </div>
  )
}

function InviteModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (r: { link: string; email_sent: boolean }) => void }) {
  const [f, setF] = useState({ email: '', role: 'MEMBER' as Role, person_id: '', state_uf: '', mandate_title: 'Representante Estadual', message: '', withMandate: true })
  useEffect(() => {
    if (open) setF({ email: '', role: 'MEMBER', person_id: '', state_uf: '', mandate_title: 'Representante Estadual', message: '', withMandate: true })
  }, [open])
  const { data: states } = useQuery({ queryKey: ['states'], queryFn: () => api.get<StateWithReps[]>('/states'), enabled: open })
  const { data: people } = useQuery({ queryKey: ['admin', 'people', ''], queryFn: () => api.get<PersonListItem[]>('/admin/people'), enabled: open })
  const create = useMutation({
    mutationFn: () =>
      api.post<{ link: string; email_sent: boolean }>('/admin/invites', {
        email: f.email,
        role: f.role,
        person_id: f.person_id || null,
        state_uf: f.withMandate && f.state_uf ? f.state_uf : null,
        mandate_title: f.withMandate && f.state_uf ? f.mandate_title : null,
        message: f.message,
      }),
    onSuccess: onCreated,
    onError: (e) => toast.error(e.message),
  })
  const available = people?.filter((p) => !p.has_account)

  return (
    <Modal open={open} onClose={onClose} title="Convidar para o painel" wide>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate()
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail">
            <Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field label="Perfil de acesso">
            <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              {Object.entries(ROLES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Vincular a um perfil existente" hint="Opcional. Use quando a pessoa já está cadastrada (ex.: ex-representante que vai assumir novamente).">
          <Select value={f.person_id} onChange={(e) => setF({ ...f, person_id: e.target.value })}>
            <option value="">— Criar um novo perfil a partir do convite —</option>
            {available?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="rounded-2xl bg-paper p-4">
          <label className="flex items-center gap-2 text-sm font-medium text-ink-900">
            <input type="checkbox" checked={f.withMandate} onChange={(e) => setF({ ...f, withMandate: e.target.checked })} className="size-4 accent-ink-900" />
            Iniciar um mandato quando o convite for aceito
          </label>
          {f.withMandate && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Estado">
                <Select value={f.state_uf} onChange={(e) => setF({ ...f, state_uf: e.target.value })}>
                  <option value="">Selecione…</option>
                  {states?.map((s) => (
                    <option key={s.uf} value={s.uf}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Cargo">
                <Input value={f.mandate_title} onChange={(e) => setF({ ...f, mandate_title: e.target.value })} />
              </Field>
            </div>
          )}
        </div>
        <Field label="Mensagem pessoal (opcional)">
          <Textarea rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Ex.: Seja bem-vinda à representação de Minas Gerais!" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={create.isPending}>
            <MailPlus className="size-4" /> Gerar convite
          </Button>
        </div>
      </form>
    </Modal>
  )
}
