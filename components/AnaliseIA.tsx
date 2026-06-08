'use client'

import { useState } from 'react'
import { Bot, Loader2, AlertCircle, RefreshCw, Sparkles, Wand2 } from 'lucide-react'
import type { PrevisaoResult } from '@/types'

export default function AnaliseIA({ resultado }: { resultado: PrevisaoResult }) {
  const obraId = resultado.obra.id
  const [analise, setAnalise] = useState(resultado.obra.analiseIA ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  // Gera/regenera a análise sob demanda e persiste no banco (servidor salva).
  const gerarAnalise = async () => {
    setLoading(true); setError('')
    try {
      const res = await fetch(`/api/obras/${obraId}/analise`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro na análise')
      setAnalise(data.analise)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro desconhecido')
    } finally { setLoading(false) }
  }

  return (
    <div className="animate-fade-up delay-100 relative overflow-hidden bg-gradient-to-br from-violet-50 to-blue-50 dark:from-violet-500/10 dark:to-blue-600/10 border border-violet-200 dark:border-violet-500/20 rounded-2xl p-6">
      {/* Glow de fundo */}
      <div className="absolute -top-6 -right-6 w-24 h-24 bg-violet-400/10 dark:bg-violet-500/10 rounded-full blur-2xl pointer-events-none" />

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-500/20 flex items-center justify-center shadow-sm">
            <Bot size={16} className="text-violet-600 dark:text-violet-400" />
          </div>
          <h3 className="text-slate-900 dark:text-white font-semibold">Análise da IA</h3>
          <span className="inline-flex items-center gap-1 text-xs text-violet-600 dark:text-violet-400 bg-violet-100 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30 px-2 py-0.5 rounded-full">
            <Sparkles size={10} /> Groq
          </span>
        </div>
        {!loading && analise && (
          <button
            onClick={gerarAnalise}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors rounded-lg hover:bg-violet-50 dark:hover:bg-violet-500/10 btn-press"
            title="Gerar nova análise (atualiza a salva)"
          >
            <RefreshCw size={13} /> Regenerar
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-slate-500 mb-4">
            <Loader2 size={18} className="animate-spin text-violet-500 flex-shrink-0" />
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">Gerando análise…</p>
              <p className="text-xs text-slate-400 mt-0.5">via Groq · llama-3.3-70b-versatile</p>
            </div>
          </div>
          <div className="space-y-2">
            {[100, 85, 92, 70].map((w, i) => (
              <div key={i} className="skeleton h-3 rounded-md" style={{ width: `${w}%`, animationDelay: `${i * 150}ms` }} />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="space-y-3 animate-scale-in">
          <div className="flex items-start gap-3">
            <AlertCircle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-amber-700 dark:text-amber-400 font-medium">{error}</p>
              {/(chave|GROQ_API_KEY|configurada)/i.test(error) && (
                <p className="text-xs text-slate-500 mt-1">
                  Configure <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">GROQ_API_KEY</code>{' '}
                  no arquivo <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">.env.local</code>
                </p>
              )}
            </div>
          </div>
          <button
            onClick={gerarAnalise}
            className="flex items-center gap-2 px-3 py-1.5 text-xs bg-violet-500 hover:bg-violet-600 text-white font-medium rounded-lg transition-all btn-press"
          >
            <RefreshCw size={13} /> Tentar novamente
          </button>
        </div>
      ) : analise ? (
        <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-2 animate-fade-up">
          {analise.split('\n').map((linha, i) => {
            if (!linha.trim()) return null
            const html = linha.replace(
              /\*\*(.*?)\*\*/g,
              '<strong class="text-slate-900 dark:text-white font-semibold">$1</strong>'
            )
            return (
              <p
                key={i}
                className="animate-fade-up"
                style={{ animationDelay: `${i * 40}ms` }}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )
          })}
        </div>
      ) : (
        // Sem análise salva ainda → gera sob demanda (não chama a IA ao abrir)
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nenhuma análise gerada ainda. A análise fica salva e só muda quando você editar a obra ou clicar abaixo.
          </p>
          <button
            onClick={gerarAnalise}
            className="flex items-center gap-2 px-4 py-2 bg-violet-500 hover:bg-violet-600 text-white text-sm font-medium rounded-xl transition-all shadow-sm shadow-violet-500/20 btn-press"
          >
            <Wand2 size={15} /> Gerar análise
          </button>
        </div>
      )}
    </div>
  )
}
