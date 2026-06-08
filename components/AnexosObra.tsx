'use client'

import { useState, useRef } from 'react'
import {
  Paperclip, Upload, Loader2, Trash2, FileText, FileSpreadsheet,
  File as FileIcon, Download,
} from 'lucide-react'
import type { Anexo } from '@/types'

const CATEGORIAS = [
  { v: 'contrato', label: 'Contrato' },
  { v: 'projeto', label: 'Projeto' },
  { v: 'outro', label: 'Outro' },
]

function iconFor(nome: string, mime?: string | null) {
  const n = nome.toLowerCase()
  if (mime?.includes('pdf') || n.endsWith('.pdf')) return FileText
  if (/\.(xlsx|xls|csv)$/.test(n) || mime?.includes('sheet')) return FileSpreadsheet
  return FileIcon
}

function tamanhoLegivel(b?: number | null) {
  if (!b) return ''
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

export default function AnexosObra({ obraId, initial }: { obraId: string; initial: Anexo[] }) {
  const [anexos, setAnexos] = useState<Anexo[]>(initial)
  const [categoria, setCategoria] = useState('contrato')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const handleUpload = async (file: File) => {
    setErro(''); setLoading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('categoria', categoria)
      const res = await fetch(`/api/obras/${obraId}/anexos`, { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar')
      setAnexos((a) => [data, ...a])
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao enviar arquivo')
    } finally {
      setLoading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleDelete = async (id: string) => {
    const before = anexos
    setAnexos((a) => a.filter((x) => x.id !== id))
    try {
      const res = await fetch(`/api/anexos/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
    } catch {
      setAnexos(before)
      setErro('Erro ao excluir anexo')
    }
  }

  return (
    <div className="animate-fade-up bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <Paperclip size={18} className="text-orange-500" />
        <h3 className="text-slate-900 dark:text-white font-semibold">Anexos</h3>
        <span className="ml-auto text-xs text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
          {anexos.length} arquivo{anexos.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Upload */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          className="bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/30"
        >
          {CATEGORIAS.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}
        </select>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f) }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-500/20 rounded-xl text-sm font-medium transition-all disabled:opacity-50 btn-press"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          {loading ? 'Enviando…' : 'Anexar arquivo'}
        </button>
        <span className="text-xs text-slate-400">PDF, imagens, planilhas… (máx 25 MB)</span>
      </div>

      {erro && (
        <p className="mb-3 text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl px-3 py-2">
          {erro}
        </p>
      )}

      {/* Lista */}
      {anexos.length === 0 ? (
        <p className="text-sm text-slate-400 py-4 text-center">Nenhum anexo ainda.</p>
      ) : (
        <ul className="space-y-2">
          {anexos.map((a) => {
            const Icon = iconFor(a.nome, a.mimeType)
            const cat = CATEGORIAS.find((c) => c.v === a.categoria)?.label ?? a.categoria
            return (
              <li
                key={a.id}
                className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-white/5 rounded-xl"
              >
                <Icon size={18} className="text-slate-400 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800 dark:text-slate-200 font-medium truncate">{a.nome}</p>
                  <p className="text-xs text-slate-400">
                    {cat}{a.tamanho ? ` · ${tamanhoLegivel(a.tamanho)}` : ''}
                  </p>
                </div>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 text-slate-400 hover:text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-lg transition-all"
                  title="Baixar / abrir"
                >
                  <Download size={15} />
                </a>
                <button
                  onClick={() => handleDelete(a.id)}
                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-all btn-press"
                  title="Excluir"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
