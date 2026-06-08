import { formatDateShort } from '@/lib/utils'
import { ETAPA_CORES, ETAPA_ICONES } from '@/types'
import type { PrevisaoEtapa } from '@/types'

const GRUPOS: Record<string, string> = {
  projeto:     'Projeto',
  corte:       'Produção',
  armacao:     'Produção',
  forma:       'Produção',
  concretagem: 'Produção',
  acabamento:  'Produção',
  expedicao:   'Expedição',
  montagem:    'Montagem',
}

export default function EtapaCard({
  etapa, index, total,
}: {
  etapa: PrevisaoEtapa
  index: number
  total: number
}) {
  const cor    = ETAPA_CORES[etapa.etapa]  ?? '#6B7280'
  const icone  = ETAPA_ICONES[etapa.etapa] ?? '📋'
  const grupo  = GRUPOS[etapa.etapa]       ?? ''
  const isLast = index === total - 1

  return (
    <div
      className="relative flex gap-4 animate-fade-up"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      {/* Timeline */}
      <div className="flex flex-col items-center">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-lg flex-shrink-0 shadow-md transition-transform duration-200 hover:scale-110"
          style={{ backgroundColor: cor + '22', border: `2px solid ${cor}` }}
        >
          {icone}
        </div>
        {!isLast && (
          <div className="w-0.5 flex-1 mt-2 rounded-full" style={{ backgroundColor: cor + '40' }} />
        )}
      </div>

      {/* Card */}
      <div className="flex-1 pb-6">
        <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-xl p-4 card-hover-sm">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-widest mb-0.5">
                {grupo}
              </p>
              <h3 className="text-slate-900 dark:text-white font-semibold">{etapa.etapaLabel}</h3>
            </div>
            <div
              className="px-2.5 py-1 rounded-lg text-xs font-bold flex-shrink-0 animate-bounce-in"
              style={{
                animationDelay: `${index * 70 + 150}ms`,
                backgroundColor: cor + '22',
                color: cor,
              }}
            >
              {etapa.diasEstimados}d
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-400 mb-0.5">Início</p>
              <p className="text-sm text-slate-700 dark:text-slate-200 font-medium">
                {formatDateShort(etapa.dataInicio)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-0.5">Fim</p>
              <p className="text-sm text-slate-700 dark:text-slate-200 font-medium">
                {formatDateShort(etapa.dataFim)}
              </p>
            </div>
          </div>

          {etapa.taxaUtilizada > 0 && (
            <p className="text-xs text-slate-400 mt-2 pt-2 border-t border-slate-100 dark:border-white/5 leading-relaxed">
              <span className="text-slate-500 dark:text-slate-400">{etapa.taxaUtilizada} un/dia</span>
              {etapa.observacoes && (
                <> · <span className="text-slate-400 dark:text-slate-500">{etapa.observacoes}</span></>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
