import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, KeyRound, MapPin, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Logo } from '../../components/Layout'
import { Button, Field, Input, Spinner } from '../../components/ui'
import { api, ApiError, type Me } from '../../lib/api'
import { useMe } from '../../lib/auth'

function AuthShell({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-900 p-12 text-white lg:flex lg:flex-col">
        <div className="grain absolute inset-0" />
        <div className="absolute -bottom-40 -left-40 size-[520px] rounded-full bg-gold-500/15 blur-3xl" />
        <Logo light className="relative" />
        <div className="relative mt-auto max-w-md">{side}</div>
      </div>
      <div className="flex flex-col items-center justify-center p-6 sm:p-12">
        <div className="mb-10 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-sm animate-fade-up">{children}</div>
      </div>
    </div>
  )
}

export function Login() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const m = useMutation({
    mutationFn: () => api.post<Me>('/auth/login', { email, password }),
    onSuccess: (u) => {
      qc.setQueryData(['me'], u)
      nav('/painel')
    },
  })
  if (me) return <Navigate to="/painel" replace />

  return (
    <AuthShell
      side={
        <>
          <p className="font-serif text-4xl leading-tight">“A justiça consiste em cada um respeitar os direitos dos demais.”</p>
          <p className="mt-4 text-sm text-gold-300">O Livro dos Espíritos, questão 875</p>
        </>
      }
    >
      <h1 className="text-3xl text-ink-900">Área restrita</h1>
      <p className="mt-2 text-sm text-slate-500">Acesso para a diretoria e as representações estaduais.</p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          m.mutate()
        }}
      >
        <Field label="E-mail">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Senha">
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {m.error && (
          <p className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="size-4" /> {m.error.message}
          </p>
        )}
        <Button className="w-full" size="lg" loading={m.isPending}>
          Entrar
        </Button>
      </form>
      <p className="mt-8 text-center text-xs text-slate-500">
        O cadastro é feito apenas por convite. <br />
        <Link to="/" className="text-ink-700 underline decoration-gold-400">
          Voltar ao portal
        </Link>
      </p>
    </AuthShell>
  )
}

interface InviteInfo {
  email: string
  role_label: string
  person_name: string | null
  state_name: string | null
  mandate_title: string | null
  message: string | null
  expires_at: string
}

export function AcceptInvite() {
  const { token } = useParams()
  const qc = useQueryClient()
  const nav = useNavigate()
  const { data: inv, isLoading, error } = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api.get<InviteInfo>(`/invites/${token}`),
    retry: false,
  })
  const [name, setName] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const m = useMutation({
    mutationFn: () => {
      if (password !== confirm) throw new Error('As senhas não conferem')
      return api.post<Me>(`/invites/${token}/accept`, { full_name: name ?? inv?.person_name ?? '', password })
    },
    onSuccess: (u) => {
      qc.setQueryData(['me'], u)
      nav('/painel/perfil?bemvindo=1')
    },
  })

  return (
    <AuthShell
      side={
        <>
          <ShieldCheck className="mb-5 size-10 text-gold-400" />
          <p className="font-serif text-4xl leading-tight">Bem-vindo(a) ao portal da AJE-Brasil.</p>
          <p className="mt-4 text-ink-100/70">
            Com seu acesso você mantém seu perfil público atualizado e publica as novidades da sua representação.
          </p>
        </>
      }
    >
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <div className="text-center">
          <AlertCircle className="mx-auto size-10 text-gold-600" />
          <h1 className="mt-4 text-2xl text-ink-900">Convite indisponível</h1>
          <p className="mt-2 text-sm text-slate-500">
            {error instanceof ApiError && error.status === 404 ? 'Este link de convite é inválido.' : error.message}
          </p>
          <Link to="/" className="mt-6 inline-block text-sm text-ink-700 underline">
            Ir para o portal
          </Link>
        </div>
      ) : inv ? (
        <>
          <p className="eyebrow mb-2">Convite</p>
          <h1 className="text-3xl text-ink-900">Crie seu acesso</h1>
          <div className="mt-5 rounded-2xl border border-gold-200 bg-gold-100/50 p-4 text-sm text-ink-800">
            <p>
              Você foi convidado(a) como <strong>{inv.role_label}</strong>.
            </p>
            {inv.state_name && inv.mandate_title && (
              <p className="mt-1 flex items-center gap-1.5">
                <MapPin className="size-3.5 text-gold-700" /> {inv.mandate_title} · {inv.state_name}
              </p>
            )}
            {inv.message && <p className="mt-3 border-t border-gold-200 pt-3 italic text-slate-600">“{inv.message}”</p>}
          </div>
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              m.mutate()
            }}
          >
            <Field label="E-mail">
              <Input value={inv.email} disabled />
            </Field>
            <Field label="Nome completo">
              <Input required value={name ?? inv.person_name ?? ''} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Senha" hint="Mínimo de 8 caracteres">
              <Input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Confirme a senha">
              <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            {m.error && (
              <p className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
                <AlertCircle className="size-4" /> {m.error.message}
              </p>
            )}
            <Button className="w-full" size="lg" loading={m.isPending}>
              <KeyRound className="size-4" /> Criar acesso
            </Button>
          </form>
        </>
      ) : null}
    </AuthShell>
  )
}
