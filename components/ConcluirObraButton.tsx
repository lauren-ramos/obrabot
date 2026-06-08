'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react'

interface Props {
  obraId: string
  status: string
  /** Estilo compacto usado nos cards do histórico */
  compact?: boolean
}

export default function ConcluirObraButton({ obraId, status, compact = false }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const concluida = status === 'concluida'

  const handle = async (action: 'concluir' | 'reabrir') => {
    setLoading(true)
    try {
      const res = await fetch(`/api/obras/${obraId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!res.ok) throw new Error('Erro')
      router.refresh()
    } catch {
      alert('Erro ao atualizar o status da obra. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const sz = compact ? 12 : 14
  const base = compact
    ? 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all btn-press'
    : 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all btn-press'

  if (concluida) {
    return (
      <button
        onClick={() => handle('reabrir')}
        disabled={loading}
        className={`${base} text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-60`}
        title="Reabrir e continuar a obra"
      >
        {loading ? <Loader2 size={sz} className="animate-spin" /> : <RotateCcw size={sz} />}
        Continuar Obra
      </button>
    )
  }

  return (
    <button
      onClick={() => handle('concluir')}
      disabled={loading}
      className={`${base} text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/30 hover:bg-green-100 dark:hover:bg-green-500/20 disabled:opacity-60`}
      title="Marcar obra como concluída"
    >
      {loading ? <Loader2 size={sz} className="animate-spin" /> : <CheckCircle2 size={sz} />}
      Concluir Obra
    </button>
  )
}
