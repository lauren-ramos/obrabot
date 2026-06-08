import { prisma } from '@/lib/db'
import Link from 'next/link'
import { formatDateShort, formatCurrency, getStatusBg, getStatusLabel, getViabilidadeBg } from '@/lib/utils'
import { History, HardHat, PlusCircle, Calendar, DollarSign, Layers, Pencil } from 'lucide-react'
import { differenceInDays } from 'date-fns'
import DeleteObraButton from '@/components/DeleteObraButton'
import ConcluirObraButton from '@/components/ConcluirObraButton'

export default async function HistoricoPage() {
  const obras = await prisma.obra.findMany({
    include: { pecas: true, previsoes: { orderBy: { dataInicio: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  })

  return (
    <div className="max-w-6xl mx-auto">
      <div className="animate-fade-up flex items-start justify-between gap-4 flex-wrap mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-500/10 flex items-center justify-center">
              <History size={16} className="text-blue-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Histórico de Obras</h1>
          </div>
          <p className="text-slate-500 text-sm">{obras.length} obra(s) cadastrada(s)</p>
        </div>
        <Link href="/nova-obra"
          className="animate-scale-in flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition-all text-sm shadow-md shadow-orange-500/20 btn-press">
          <PlusCircle size={16} /> Nova Previsão
        </Link>
      </div>

      {obras.length === 0 ? (
        <div className="animate-fade-up bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl py-20 text-center">
          <HardHat size={48} className="text-slate-300 dark:text-slate-700 mx-auto mb-4 animate-float" />
          <p className="text-slate-400 mb-2">Nenhuma obra cadastrada ainda</p>
          <Link href="/nova-obra" className="text-orange-500 hover:text-orange-600 text-sm">
            Criar primeira previsão →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {obras.map((obra, idx) => {
            const ultima = obra.previsoes[obra.previsoes.length - 1]
            const fimEst = ultima?.dataFim
            const totalPecas = obra.pecas.reduce((s, p) => s + p.quantidade, 0)
            const diff = fimEst && obra.dataFimPrevista ? differenceInDays(fimEst, obra.dataFimPrevista) : null
            const viab = diff === null ? null : diff <= 0 ? 'viavel' : diff <= 15 ? 'risco' : 'inviavel'

            return (
              <div
                key={obra.id}
                className="animate-fade-up card-hover bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10 rounded-2xl p-5 transition-all"
                style={{ animationDelay: `${100 + idx * 60}ms` }}
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-3">
                      <h2 className="text-slate-900 dark:text-white font-semibold text-lg truncate">{obra.nome}</h2>
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border ${getStatusBg(obra.status)}`}>
                        {getStatusLabel(obra.status)}
                      </span>
                      {viab && (
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border ${getViabilidadeBg(viab)}`}>
                          {viab === 'viavel' ? '✓ Viável' : viab === 'risco' ? '⚠ Risco' : '✗ Inviável'}
                        </span>
                      )}
                      {obra.status === 'concluida' && obra.concluidaEm && obra.dataFimPrevista && (
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border ${
                          obra.concluidaEm <= obra.dataFimPrevista
                            ? 'bg-green-500/20 text-green-300 border-green-500/30'
                            : 'bg-red-500/20 text-red-300 border-red-500/30'
                        }`}>
                          {obra.concluidaEm <= obra.dataFimPrevista ? '🏁 No prazo' : '🏁 Com atraso'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="flex items-center gap-1 text-slate-400 text-xs mb-0.5">
                          <Calendar size={10} /> Início
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">{formatDateShort(obra.dataInicio.toISOString())}</p>
                      </div>
                      <div>
                        <p className="flex items-center gap-1 text-slate-400 text-xs mb-0.5">
                          <Calendar size={10} /> Prazo
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">
                          {obra.dataFimPrevista ? formatDateShort(obra.dataFimPrevista.toISOString()) : '—'}
                        </p>
                      </div>
                      {fimEst && (
                        <div>
                          <p className="text-slate-400 text-xs mb-0.5">Fim Estimado</p>
                          <p className={diff !== null && diff > 0 ? 'text-red-500' : 'text-green-600 dark:text-green-400'}>
                            {formatDateShort(fimEst.toISOString())}
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="flex items-center gap-1 text-slate-400 text-xs mb-0.5">
                          <DollarSign size={10} /> Orçamento
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">{formatCurrency(obra.orcamentoReais)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    <p className="flex items-center gap-1 text-slate-400 text-xs">
                      <Layers size={10} /> {totalPecas} peças · {obra.orcamentoM3} m³
                    </p>
                    <div className="flex items-center gap-2">
                      <Link href={`/obras/${obra.id}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-500/20 rounded-lg text-xs font-medium transition-all btn-press">
                        Ver →
                      </Link>
                      <Link href={`/obras/${obra.id}/editar`}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg text-xs font-medium transition-all btn-press">
                        <Pencil size={12} /> Editar
                      </Link>
                      <ConcluirObraButton obraId={obra.id} status={obra.status} compact />
                      <DeleteObraButton obraId={obra.id} obraNome={obra.nome} redirectTo="/historico" />
                    </div>
                  </div>
                </div>

                {obra.previsoes.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/5">
                    <div className="flex gap-1 flex-wrap">
                      {obra.previsoes.map((e) => (
                        <span key={e.id} className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {e.etapaLabel}: {e.diasEstimados}d
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
