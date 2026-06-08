'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, Loader2, AlertTriangle, X } from 'lucide-react'

interface Props {
  obraId: string
  obraNome: string
  redirectTo?: string
}

export default function DeleteObraButton({ obraId, obraNome, redirectTo = '/historico' }: Props) {
  const router  = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleDelete = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/obras/${obraId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Erro ao excluir')
      router.push(redirectTo)
      router.refresh()
    } catch {
      alert('Erro ao excluir obra. Tente novamente.')
      setLoading(false)
      setConfirm(false)
    }
  }

  if (confirm) {
    return (
      <div className="flex items-center gap-2 animate-scale-in">
        <div className="flex items-center gap-1.5 text-xs text-red-500 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-2.5 py-1.5">
          <AlertTriangle size={12} />
          <span>Excluir <strong>{obraNome}</strong>?</span>
        </div>
        <button
          onClick={handleDelete}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-all btn-press"
        >
          {loading
            ? <Loader2 size={12} className="animate-spin" />
            : <Trash2 size={12} />}
          {loading ? 'Excluindo…' : 'Confirmar'}
        </button>
        <button
          onClick={() => setConfirm(false)}
          className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-all btn-press"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  return (
    <button
      onClick={() => setConfirm(true)}
      className="flex items-center gap-1.5 px-3 py-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg text-xs font-medium transition-all btn-press"
    >
      <Trash2 size={13} /> Excluir Obra
    </button>
  )
}
