import clsx from 'clsx'
import { Bold, Eye, Heading2, ImagePlus, Italic, Link2, List, ListOrdered, Loader2, Paperclip, Pencil, Quote, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Markdown } from '../../components/content'
import { uploadFile } from '../../lib/api'

/** Editor Markdown com barra de ferramentas, upload de imagem e pré-visualização. */
export function MarkdownEditor({
  value,
  onChange,
  rows = 16,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  rows?: number
  placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState(false)
  const [uploading, setUploading] = useState(false)

  const wrap = (before: string, after = before, placeholderText = 'texto') => {
    const ta = ref.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = value.slice(s, e) || placeholderText
    const next = value.slice(0, s) + before + sel + after + value.slice(e)
    onChange(next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(s + before.length, s + before.length + sel.length)
    })
  }
  const linePrefix = (prefix: string) => {
    const ta = ref.current
    if (!ta) return
    const s = ta.selectionStart
    const lineStart = value.lastIndexOf('\n', s - 1) + 1
    onChange(value.slice(0, lineStart) + prefix + value.slice(lineStart))
    requestAnimationFrame(() => ta.focus())
  }
  const insert = (text: string) => {
    const ta = ref.current
    const s = ta?.selectionStart ?? value.length
    onChange(value.slice(0, s) + text + value.slice(s))
  }

  const tools = [
    { icon: Heading2, title: 'Título', fn: () => linePrefix('## ') },
    { icon: Bold, title: 'Negrito', fn: () => wrap('**') },
    { icon: Italic, title: 'Itálico', fn: () => wrap('_') },
    { icon: Quote, title: 'Citação', fn: () => linePrefix('> ') },
    { icon: List, title: 'Lista', fn: () => linePrefix('- ') },
    { icon: ListOrdered, title: 'Lista numerada', fn: () => linePrefix('1. ') },
    { icon: Link2, title: 'Link', fn: () => wrap('[', '](https://)', 'texto do link') },
  ]

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white focus-within:border-gold-500 focus-within:ring-4 focus-within:ring-gold-200/50">
      <div className="flex items-center gap-0.5 border-b border-line bg-paper/60 px-2 py-1.5">
        {!preview &&
          tools.map((t) => (
            <button key={t.title} type="button" title={t.title} onClick={t.fn} className="rounded-lg p-2 text-slate-600 hover:bg-white hover:text-ink-900">
              <t.icon className="size-4" />
            </button>
          ))}
        {!preview && (
          <button type="button" title="Inserir imagem" onClick={() => fileRef.current?.click()} className="rounded-lg p-2 text-slate-600 hover:bg-white hover:text-ink-900">
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            setUploading(true)
            try {
              const r = await uploadFile(f)
              insert(`\n![${f.name}](${r.url})\n`)
            } catch (err) {
              toast.error((err as Error).message)
            } finally {
              setUploading(false)
              e.target.value = ''
            }
          }}
        />
        <button
          type="button"
          onClick={() => setPreview(!preview)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-800 hover:bg-white"
        >
          {preview ? <Pencil className="size-3.5" /> : <Eye className="size-3.5" />}
          {preview ? 'Editar' : 'Pré-visualizar'}
        </button>
      </div>
      {preview ? (
        <div className="min-h-[300px] p-5">{value ? <Markdown>{value}</Markdown> : <p className="text-sm text-slate-400">Nada para mostrar.</p>}</div>
      ) : (
        <textarea
          ref={ref}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full resize-y px-4 py-3 font-mono text-[14px] leading-relaxed outline-none"
        />
      )}
    </div>
  )
}

/** Campo de upload que devolve a URL do arquivo. */
export function UploadField({
  value,
  onChange,
  accept,
  kind = 'image',
  label = 'Enviar arquivo',
}: {
  value: string | null
  onChange: (url: string | null, name?: string) => void
  accept?: string
  kind?: 'image' | 'file'
  label?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (f: File) => {
    setBusy(true)
    try {
      const r = await uploadFile(f)
      onChange(r.url, r.name)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <input ref={ref} type="file" accept={accept} hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      {value && kind === 'image' ? (
        <div className="group relative overflow-hidden rounded-xl border border-line">
          <img src={value} alt="" className="aspect-video w-full object-cover" />
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-ink-950/50 opacity-0 transition group-hover:opacity-100">
            <button type="button" onClick={() => ref.current?.click()} className="rounded-full bg-white px-3 py-1.5 text-xs font-medium">
              Trocar
            </button>
            <button type="button" onClick={() => onChange(null)} className="rounded-full bg-white p-1.5 text-red-600">
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      ) : value ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
          <Paperclip className="size-4 text-gold-600" />
          <a href={value} target="_blank" rel="noreferrer" className="flex-1 truncate text-ink-800 underline">
            {value.split('/').pop()}
          </a>
          <button type="button" onClick={() => onChange(null)} className="text-red-600">
            <Trash2 className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.click()}
          className={clsx(
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-white/50 text-sm text-slate-500 transition hover:border-gold-400 hover:text-ink-900',
            kind === 'image' ? 'aspect-video' : 'py-6',
          )}
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
          {label}
        </button>
      )}
    </div>
  )
}

export function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const t = draft.trim().toLowerCase()
    if (t && !value.includes(t)) onChange([...value, t])
    setDraft('')
  }
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white px-2 py-1.5 focus-within:border-gold-500">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2.5 py-1 text-xs text-gold-700">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="hover:text-red-600">
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            add()
          } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={add}
        placeholder={value.length ? '' : 'Digite e pressione Enter'}
        className="min-w-[120px] flex-1 bg-transparent px-1 text-sm outline-none"
      />
    </div>
  )
}
