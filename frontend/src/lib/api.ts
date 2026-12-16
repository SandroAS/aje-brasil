export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

async function request<T>(method: Method, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: {} }
  if (body instanceof FormData) {
    init.body = body
  } else if (body !== undefined) {
    init.body = JSON.stringify(body)
    ;(init.headers as Record<string, string>)['Content-Type'] = 'application/json'
  }
  const res = await fetch(`/api${url}`, init)
  if (!res.ok) {
    let msg = res.statusText || 'Erro na requisição'
    try {
      const data = await res.json()
      if (data?.error) msg = data.error
    } catch {
      /* corpo vazio */
    }
    throw new ApiError(res.status, msg)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown) => request<T>('POST', url, body),
  put: <T>(url: string, body?: unknown) => request<T>('PUT', url, body),
  del: <T = void>(url: string) => request<T>('DELETE', url),
}

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

// ---------- tipos ----------

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'MEMBER'
export type Status = 'DRAFT' | 'PUBLISHED'
export type PostKind = 'NOTICIA' | 'EVENTO' | 'PALESTRA' | 'ARTIGO' | 'COMUNICADO'
export type LibraryKind = 'TEXTO' | 'LEGISLACAO' | 'PERGUNTA' | 'VIDEO' | 'DOCUMENTO'

export interface Me {
  id: string
  email: string
  role: Role
  person_id: string | null
  name: string
  photo_url: string | null
  person_slug: string | null
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  per_page: number
}

export interface Post {
  id: string
  slug: string
  title: string
  excerpt: string | null
  body: string
  cover_url: string | null
  kind: PostKind
  state_uf: string | null
  state_name: string | null
  video_url: string | null
  event_at: string | null
  event_location: string | null
  status: Status
  author_id: string | null
  author_name: string | null
  author_slug: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface LibraryItem {
  id: string
  slug: string
  title: string
  kind: LibraryKind
  category_id: string | null
  category_name: string | null
  category_slug: string | null
  summary: string | null
  body: string
  legal_reference: string | null
  file_url: string | null
  file_name: string | null
  video_url: string | null
  tags: string[]
  status: Status
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  slug: string
  description: string | null
  sort_order: number
  item_count: number
}

export interface RepBrief {
  person_slug: string
  person_name: string
  person_photo: string | null
  title: string
}

export interface StateInfo {
  uf: string
  name: string
  region: string
  email: string | null
  phone: string | null
  whatsapp: string | null
  instagram: string | null
  website: string | null
  city: string | null
  address: string | null
  about: string | null
  updated_at: string
}

export interface StateWithReps extends StateInfo {
  representatives: RepBrief[]
}

export interface Mandate {
  id: string
  person_id: string
  state_uf: string
  state_name: string
  title: string
  start_date: string
  end_date: string | null
  notes: string | null
  person_slug: string
  person_name: string
  person_photo: string | null
  person_headline: string | null
  person_bio: string | null
  person_email: string | null
  person_phone: string | null
}

export interface Person {
  id: string
  slug: string
  full_name: string
  photo_url: string | null
  headline: string | null
  bio: string | null
  contact_email: string | null
  contact_phone: string | null
  show_contact: boolean
  linkedin: string | null
  instagram: string | null
  website: string | null
  has_account: boolean
  created_at: string
  updated_at: string
}

export interface PersonListItem {
  id: string
  slug: string
  full_name: string
  photo_url: string | null
  headline: string | null
  has_account: boolean
  current_mandates: string | null
  mandate_count: number
}

export interface UserRow {
  id: string
  email: string
  role: Role
  active: boolean
  person_id: string | null
  person_name: string | null
  person_photo: string | null
  last_login_at: string | null
  created_at: string
}

export interface Invite {
  id: string
  email: string
  role: Role
  state_uf: string | null
  state_name: string | null
  mandate_title: string | null
  person_id: string | null
  person_name: string | null
  message: string | null
  invited_by_email: string | null
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
  created_at: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
}

export interface SiteSettings {
  hero_title?: string
  hero_subtitle?: string
  about?: string
  mission?: string
  contact_email?: string
  instagram?: string
  youtube?: string
  facebook?: string
}

export interface Stats {
  states_active: number
  representatives: number
  library_items: number
  posts: number
}

export async function uploadFile(file: File): Promise<{ url: string; name: string; size: number; mime: string }> {
  const fd = new FormData()
  fd.append('file', file)
  return api.post('/admin/uploads', fd)
}
