'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, RotateCcw, X } from 'lucide-react'

interface Props {
  obraId: string
  status: string
  /** Estilo compacto usado nos cards do histórico */
  compact?: boolean
}

// Data de hoje em yyyy-MM-dd (fuso local) para o input[type=date]
function hojeInput(): string {
  const d = new Date()
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().split('T')[0]
}

export default function ConcluirObraButton({ obraId, status, compact = false }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [escolhendo, setEscolhendo] = useState(false)
  const [data, setData] = useState(hojeInput)
  const concluida = status === 'concluida'

  const handle = async (action: 'concluir' | 'reabrir', concluidaEm?: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/obras/${obraId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, concluidaEm }),
      })
      if (!res.ok) throw new Error('Erro')
      setEscolhendo(false)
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

  // Passo 2: informar a data de conclusão e confirmar.
  if (escolhendo) {
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <label className="text-xs text-slate-500 dark:text-slate-400 font-medium">Concluída em:</label>
        <input
          type="date"
          value={data}
          max={hojeInput()}
          onChange={(e) => setData(e.target.value)}
          className="bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-white/10 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-500/60"
        />
        <button
          onClick={() => handle('concluir', data)}
          disabled={loading || !data}
          className={`${base} text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/30 hover:bg-green-100 dark:hover:bg-green-500/20 disabled:opacity-60`}
        >
          {loading ? <Loader2 size={sz} className="animate-spin" /> : <CheckCircle2 size={sz} />}
          Confirmar
        </button>
        <button
          onClick={() => setEscolhendo(false)}
          disabled={loading}
          className="flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all btn-press disabled:opacity-60"
          title="Cancelar"
        >
          <X size={sz} />
        </button>
      </div>
    )
  }

  // Passo 1: abrir o seletor de data.
  return (
    <button
      onClick={() => { setData(hojeInput()); setEscolhendo(true) }}
      disabled={loading}
      className={`${base} text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/30 hover:bg-green-100 dark:hover:bg-green-500/20 disabled:opacity-60`}
      title="Marcar obra como concluída"
    >
      <CheckCircle2 size={sz} />
      Concluir Obra
    </button>
  )
}
