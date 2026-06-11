import { prisma } from '@/lib/db'
import Link from 'next/link'
import { formatDateShort, formatCurrency, getStatusLabel, getStatusBg, getViabilidadeBg } from '@/lib/utils'

// Consulta o banco a cada acesso; sem isso o Next congela a página no build.
export const dynamic = 'force-dynamic'
import { PlusCircle, HardHat, TrendingUp, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { differenceInDays } from 'date-fns'
import Image from 'next/image'

async function getStats() {
  const [obras, total, emAndamento, atrasadas, concluidas] = await Promise.all([
    prisma.obra.findMany({
      include: { previsoes: { orderBy: { dataInicio: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.obra.count(),
    prisma.obra.count({ where: { status: 'em_andamento' } }),
    prisma.obra.count({ where: { status: 'atrasada' } }),
    prisma.obra.count({ where: { status: 'concluida' } }),
  ])
  return { obras, total, emAndamento, atrasadas, concluidas }
}

export default async function Dashboard() {
  const { obras, total, emAndamento, atrasadas, concluidas } = await getStats()

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="animate-fade-up flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-11 h-11 rounded-xl overflow-hidden animate-float">
              <Image src="/image/icon-bw.png" alt="" width={44} height={44} className="object-cover" />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              PreviObra <span className="text-orange-500">IA</span>
            </h1>
          </div>
          <p className="text-slate-500 text-sm ml-14">Agente de previsões de encerramento de obras</p>
        </div>
        <Link
          href="/nova-obra"
          className="animate-scale-in flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition-all shadow-lg shadow-orange-500/20 btn-press"
        >
          <PlusCircle size={18} /> Nova Previsão
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total de Obras',  value: total,       color: 'orange' as const, icon: <HardHat      size={20} className="text-orange-500" />, delay: 0   },
          { label: 'Em Andamento',    value: emAndamento, color: 'blue'   as const, icon: <Clock        size={20} className="text-blue-500"   />, delay: 75  },
          { label: 'Atrasadas',       value: atrasadas,   color: 'red'    as const, icon: <AlertTriangle size={20} className="text-red-500"    />, delay: 150 },
          { label: 'Concluídas',      value: concluidas,  color: 'green'  as const, icon: <CheckCircle2  size={20} className="text-green-500"  />, delay: 225 },
        ].map(s => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      {/* Obras recentes */}
      <div className="animate-fade-up delay-300 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/5">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-orange-500" />
            <h2 className="text-slate-900 dark:text-white font-semibold">Obras Recentes</h2>
          </div>
          <Link href="/historico" className="text-xs text-orange-500 hover:text-orange-600 transition-colors font-medium">
            Ver todas →
          </Link>
        </div>

        {obras.length === 0 ? (
          <div className="py-16 text-center animate-fade-up">
            <HardHat size={40} className="text-slate-300 dark:text-slate-700 mx-auto mb-3 animate-float" />
            <p className="text-slate-400 mb-1">Nenhuma obra cadastrada ainda.</p>
            <Link href="/nova-obra" className="inline-flex items-center gap-2 mt-3 text-orange-500 hover:text-orange-600 text-sm font-medium transition-colors">
              <PlusCircle size={16} /> Criar primeira previsão
            </Link>
          </div>
        ) : (
          <>
          {/* Mobile: lista compacta */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-white/5">
            {obras.map((obra) => {
              const ultima = obra.previsoes[obra.previsoes.length - 1]
              const fimEst = ultima?.dataFim
              return (
                <Link
                  key={obra.id}
                  href={`/obras/${obra.id}`}
                  className="block px-4 py-3.5 active:bg-orange-50/40 dark:active:bg-white/5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="font-medium text-slate-900 dark:text-white truncate">{obra.nome}</p>
                    <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-medium border flex-shrink-0 ${getStatusBg(obra.status)}`}>
                      {getStatusLabel(obra.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {formatDateShort(obra.dataInicio.toISOString())}
                    {' → '}
                    {fimEst ? formatDateShort(new Date(fimEst).toISOString()) : '—'}
                    {' · '}
                    {formatCurrency(obra.orcamentoReais)}
                  </p>
                </Link>
              )
            })}
          </div>

          {/* Desktop: tabela */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-slate-100 dark:border-white/5">
                  {['Obra', 'Início', 'Previsão Final', 'Orçamento', 'Status'].map(h => (
                    <th key={h} className="px-6 py-3 text-slate-500 dark:text-slate-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {obras.map((obra, i) => {
                  const ultima = obra.previsoes[obra.previsoes.length - 1]
                  const fimEst = ultima?.dataFim
                  const diff   = fimEst && obra.dataFimPrevista ? differenceInDays(new Date(fimEst), new Date(obra.dataFimPrevista)) : null
                  const viab   = diff === null ? null : diff <= 0 ? 'viavel' : diff <= 15 ? 'risco' : 'inviavel'
                  return (
                    <tr
                      key={obra.id}
                      className="border-b border-slate-50 dark:border-white/5 hover:bg-orange-50/40 dark:hover:bg-white/2 transition-colors animate-fade-up"
                      style={{ animationDelay: `${350 + i * 50}ms` }}
                    >
                      <td className="px-6 py-4">
                        <Link href={`/obras/${obra.id}`} className="text-slate-900 dark:text-white font-medium hover:text-orange-500 dark:hover:text-orange-400 transition-colors">
                          {obra.nome}
                        </Link>
                        <p className="text-slate-400 text-xs mt-0.5">{obra.orcamentoM3} m³</p>
                      </td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-400">{formatDateShort(obra.dataInicio.toISOString())}</td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-400">
                        {fimEst ? formatDateShort(new Date(fimEst).toISOString()) : '—'}
                      </td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-400">{formatCurrency(obra.orcamentoReais)}</td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border w-fit ${getStatusBg(obra.status)}`}>
                            {getStatusLabel(obra.status)}
                          </span>
                          {viab && (
                            <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border w-fit ${getViabilidadeBg(viab)}`}>
                              {viab === 'viavel' ? '✓ Viável' : viab === 'risco' ? '⚠ Risco' : '✗ Inviável'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, icon, color, delay }: {
  label: string; value: number; icon: React.ReactNode
  color: 'orange' | 'blue' | 'red' | 'green'; delay: number
}) {
  const styles = {
    orange: 'bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/20',
    blue:   'bg-blue-50   dark:bg-blue-500/10   border-blue-200   dark:border-blue-500/20',
    red:    'bg-red-50    dark:bg-red-500/10    border-red-200    dark:border-red-500/20',
    green:  'bg-green-50  dark:bg-green-500/10  border-green-200  dark:border-green-500/20',
  }[color]

  return (
    <div
      className={`animate-fade-up card-hover rounded-2xl border p-5 ${styles}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2 mb-3">{icon}</div>
      <p className="text-3xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-slate-500 text-sm mt-1">{label}</p>
    </div>
  )
}
