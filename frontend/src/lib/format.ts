import type { LibraryKind, PostKind, Role } from './api'

export const POST_KINDS: Record<PostKind, string> = {
  NOTICIA: 'Notícia',
  EVENTO: 'Evento',
  PALESTRA: 'Palestra',
  ARTIGO: 'Artigo',
  COMUNICADO: 'Comunicado',
}

export const LIBRARY_KINDS: Record<LibraryKind, { label: string; plural: string }> = {
  PERGUNTA: { label: 'Pergunta', plural: 'Perguntas e respostas' },
  LEGISLACAO: { label: 'Legislação', plural: 'Legislação comentada' },
  TEXTO: { label: 'Texto', plural: 'Textos e estudos' },
  VIDEO: { label: 'Vídeo', plural: 'Vídeos' },
  DOCUMENTO: { label: 'Documento', plural: 'Documentos e arquivos' },
}

export const ROLES: Record<Role, string> = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Administrador',
  MEMBER: 'Representante',
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
const shortFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
const dtFmt = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' })

export const fmtDate = (s?: string | null) => (s ? dateFmt.format(new Date(s)) : '')
export const fmtShort = (s?: string | null) => (s ? shortFmt.format(new Date(s)) : '')
export const fmtDateTime = (s?: string | null) => (s ? dtFmt.format(new Date(s)) : '')

/** Datas "YYYY-MM-DD" (sem fuso) */
export const fmtDay = (s?: string | null) => {
  if (!s) return ''
  const [y, m, d] = s.split('-').map(Number)
  return shortFmt.format(new Date(y, m - 1, d))
}
export const fmtMonthYear = (s?: string | null) => {
  if (!s) return ''
  const [y, m] = s.split('-').map(Number)
  return monthYear.format(new Date(y, m - 1, 1)).replace('.', '')
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p))
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function youtubeEmbed(url?: string | null): string | null {
  if (!url) return null
  const m =
    url.match(/youtu\.be\/([\w-]{11})/) ||
    url.match(/[?&]v=([\w-]{11})/) ||
    url.match(/youtube\.com\/(?:embed|shorts|live)\/([\w-]{11})/)
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`
  const v = url.match(/vimeo\.com\/(\d+)/)
  if (v) return `https://player.vimeo.com/video/${v[1]}`
  return null
}

export function readingTime(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 200))
}

export const whatsappLink = (n: string) => `https://wa.me/${n.replace(/\D/g, '').replace(/^(?!55)/, '55')}`
export const instagramLink = (h: string) =>
  h.startsWith('http') ? h : `https://instagram.com/${h.replace(/^@/, '')}`
export const externalLink = (u: string) => (u.startsWith('http') ? u : `https://${u}`)
