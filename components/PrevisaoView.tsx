'use client'

import { Fragment, useMemo, useState } from 'react'
import { formatDate, formatDateShort, formatCurrency, formatM3 } from '@/lib/utils'
import { CENARIOS, aplicarCenario, type Cenario } from '@/lib/cenarios'
import { ViabilidadeBadge } from '@/components/StatusBadge'
import EtapaCard    from '@/components/EtapaCard'
import ExportButtons from '@/components/ExportButtons'
import AnaliseIA    from '@/components/AnaliseIA'
import type { PrevisaoResult } from '@/types'
import {
  Calendar, Layers, DollarSign, Clock, ChevronLeft, ChevronRight,
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle2, Zap, Scale, Shield,
} from 'lucide-react'

const CENARIO_UI: Record<Cenario, { icon: typeof Zap; cor: string; ring: string }> = {
  otimista:    { icon: Zap,    cor: 'text-green-600 dark:text-green-400',  ring: 'ring-green-500/60 border-green-400 dark:border-green-500/50' },
  realista:    { icon: Scale,  cor: 'text-orange-600 dark:text-orange-400', ring: 'ring-orange-500/60 border-orange-400 dark:border-orange-500/50' },
  conservador: { icon: Shield, cor: 'text-blue-600 dark:text-blue-400',   ring: 'ring-blue-500/60 border-blue-400 dark:border-blue-500/50' },
}

const SEM_SECAO = '__sem_secao__'

function agruparPorSecao(pecas: PrevisaoResult['obra']['pecas']) {
  const ordem: string[] = []
  const mapa = new Map<string, typeof pecas>()
  for (const p of pecas) {
    const chave = p.secao?.trim() || SEM_SECAO
    if (!mapa.has(chave)) { mapa.set(chave, []); ordem.push(chave) }
    mapa.get(chave)!.push(p)
  }
  ordem.sort((a, b) => (a === SEM_SECAO ? 1 : b === SEM_SECAO ? -1 : 0))
  return ordem.map(secao => ({ secao, pecas: mapa.get(secao)! }))
}

export default function PrevisaoView({ resultado }: { resultado: PrevisaoResult }) {
  const [cenario, setCenario] = useState<Cenario>('realista')

  const cenarios = useMemo(
    () => CENARIOS.map((c) => ({ ...c, res: aplicarCenario(resultado, c.key) })),
    [resultado]
  )
  const idx = CENARIOS.findIndex((c) => c.key === cenario)
  const res = cenarios[idx].res
  const anterior = () => setCenario(CENARIOS[(idx + CENARIOS.length - 1) % CENARIOS.length].key)
  const proximo  = () => setCenario(CENARIOS[(idx + 1) % CENARIOS.length].key)

  const { obra, totalPecas, totalM3 } = resultado
  const { previsoes, viabilidade, percentualRisco, diasRestantes, diasEstimados } = res
  const semPrazo = viabilidade == null || diasRestantes == null
  const diasDiff = diasRestantes != null ? Math.abs(diasRestantes) : 0
  const atrasado = diasRestantes != null && diasRestantes < 0

  return (
    <div className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="animate-fade-up bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6 card-hover">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">{obra.nome}</h2>
            <p className="text-slate-500 text-sm">
              Início em {formatDate(obra.dataInicio)}
              {obra.dataFimPrevista
                ? ` · Prazo até ${formatDate(obra.dataFimPrevista)}`
                : ' · sem prazo final definido'}
            </p>
          </div>
          {viabilidade && (
            <div className="animate-bounce-in">
              <ViabilidadeBadge value={viabilidade} />
            </div>
          )}
        </div>

        {/* Faixa de viabilidade — só quando há prazo final definido */}
        {viabilidade ? (
          <div className={`mt-4 flex items-center gap-3 p-3.5 rounded-xl border animate-fade-up delay-100 ${
            viabilidade === 'viavel'
              ? 'bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/20'
              : viabilidade === 'risco'
              ? 'bg-yellow-50 dark:bg-yellow-500/10 border-yellow-200 dark:border-yellow-500/20'
              : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20'
          }`}>
            {viabilidade === 'viavel'
              ? <CheckCircle2 size={20} className="text-green-500 flex-shrink-0" />
              : viabilidade === 'risco'
              ? <AlertTriangle size={20} className="text-yellow-500 flex-shrink-0" />
              : <TrendingDown  size={20} className="text-red-500 flex-shrink-0" />
            }
            <p className={`text-sm font-medium ${
              viabilidade === 'viavel'  ? 'text-green-700 dark:text-green-300'
              : viabilidade === 'risco' ? 'text-yellow-700 dark:text-yellow-300'
              : 'text-red-700 dark:text-red-300'
            }`}>
              {viabilidade === 'viavel'
                ? `Prazo viável. A obra deve ser concluída ${diasDiff} dia${diasDiff !== 1 ? 's' : ''} antes do previsto.`
                : viabilidade === 'risco'
                ? `Atenção: estimativa ultrapassa o prazo em ${diasDiff} dia${diasDiff !== 1 ? 's' : ''} (${percentualRisco}% de risco).`
                : `Prazo inviável. Conclusão estimada excede ${diasDiff} dia${diasDiff !== 1 ? 's' : ''} além do prazo (${percentualRisco}%).`}
            </p>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-3 p-3.5 rounded-xl border bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 animate-fade-up delay-100">
            <Calendar size={20} className="text-slate-400 flex-shrink-0" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Sem prazo final definido — exibindo apenas a previsão final estimada ({formatDateShort(res.dataFimEstimada)}).
            </p>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/5 animate-fade-up delay-150">
          <ExportButtons resultado={res} cenario={CENARIOS[idx].label} />
        </div>
      </div>

      {/* ── Cenários (otimista / realista / conservador) ───────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cenarios.map((c, i) => {
          const ui = CENARIO_UI[c.key]
          const Icon = ui.icon
          const ativo = c.key === cenario
          return (
            <button
              key={c.key}
              onClick={() => setCenario(c.key)}
              className={`animate-fade-up text-left card-hover bg-white dark:bg-[#1E293B] border rounded-xl p-4 transition-all btn-press ${
                ativo
                  ? `ring-2 ${ui.ring}`
                  : 'border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/15'
              }`}
              style={{ animationDelay: `${i * 75}ms` }}
            >
              <div className="flex items-center gap-2 mb-2">
                <Icon size={16} className={ui.cor} />
                <p className={`text-xs font-semibold uppercase tracking-wider ${ui.cor}`}>{c.label}</p>
                {ativo && (
                  <span className="ml-auto text-[10px] font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                    selecionado
                  </span>
                )}
              </div>
              <p className="text-xl font-bold text-slate-900 dark:text-white leading-tight">
                {formatDateShort(c.res.dataFimEstimada)}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {c.res.diasEstimados} dias · {c.descricao}
              </p>
            </button>
          )
        })}
      </div>

      {/* ── Stats ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            icon: <Calendar size={18} className="text-orange-500" />,
            label: 'Previsão Final',
            value: formatDateShort(res.dataFimEstimada),
            sub: semPrazo ? 'sem prazo p/ comparar' : atrasado ? `+${diasDiff}d do prazo` : `-${diasDiff}d do prazo`,
            subColor: semPrazo ? undefined : atrasado ? 'text-red-500' : 'text-green-600 dark:text-green-400',
            delay: 0,
          },
          {
            icon: <Clock size={18} className="text-blue-500" />,
            label: 'Dias Estimados',
            value: `${diasEstimados} dias`,
            sub: 'total da obra',
            delay: 75,
          },
          {
            icon: <Layers size={18} className="text-violet-500" />,
            label: 'Total de Peças',
            value: totalPecas.toLocaleString(),
            sub: `${obra.pecas.length} tipo${obra.pecas.length !== 1 ? 's' : ''}`,
            delay: 150,
          },
          {
            icon: <DollarSign size={18} className="text-green-500" />,
            label: 'Orçamento',
            value: formatCurrency(obra.orcamentoReais),
            sub: formatM3(totalM3),
            delay: 225,
          },
        ].map((s) => (
          <div
            key={s.label}
            className="animate-fade-up card-hover bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-xl p-4"
            style={{ animationDelay: `${s.delay}ms` }}
          >
            <div className="flex items-center gap-2 mb-2">{s.icon}
              <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">{s.label}</p>
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white leading-tight">{s.value}</p>
            <p className={`text-xs mt-0.5 ${s.subColor ?? 'text-slate-400'}`}>{s.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Análise IA ─────────────────────────────────────────────── */}
      <AnaliseIA resultado={resultado} />

      {/* ── Cronograma ─────────────────────────────────────────────── */}
      <div className="animate-fade-up delay-200 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-6 flex-wrap">
          <TrendingUp size={18} className="text-orange-500" />
          <h3 className="text-slate-900 dark:text-white font-semibold">Cronograma por Etapa</h3>
          {/* Navegação entre cenários */}
          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={anterior}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all btn-press"
              title="Cenário anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <span className={`text-xs font-semibold min-w-[88px] text-center ${CENARIO_UI[cenario].cor}`}>
              {CENARIOS[idx].label}
            </span>
            <button
              onClick={proximo}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all btn-press"
              title="Próximo cenário"
            >
              <ChevronRight size={16} />
            </button>
            <span className="text-xs text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
              {previsoes.length} etapas
            </span>
          </div>
        </div>
        <div key={cenario} className="animate-fade-up">
          {previsoes.map((etapa, i) => (
            <EtapaCard key={etapa.id} etapa={etapa} index={i} total={previsoes.length} />
          ))}
        </div>
      </div>

      {/* ── Peças ──────────────────────────────────────────────────── */}
      <div className="animate-fade-up delay-300 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6">
        <h3 className="text-slate-900 dark:text-white font-semibold mb-4">Peças da Obra</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-white/5">
                {['Tipo', 'Compr. (m)', 'Larg. (m)', 'Vol. (m³)', 'Qtd.'].map((h, i) => (
                  <th key={h} className={`py-2 px-3 text-slate-500 font-medium ${i > 0 ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {agruparPorSecao(obra.pecas).map((grupo, gi) => (
                <Fragment key={grupo.secao}>
                  {grupo.secao !== SEM_SECAO && (
                    <tr className="bg-slate-50 dark:bg-white/5">
                      <td colSpan={5} className="py-2 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        {grupo.secao}
                        <span className="ml-2 text-slate-400 font-normal normal-case">
                          {grupo.pecas.reduce((s, p) => s + p.quantidade, 0)} peças
                        </span>
                      </td>
                    </tr>
                  )}
                  {grupo.pecas.map((peca, i) => (
                    <tr
                      key={peca.id}
                      className="border-b border-slate-50 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/2 transition-colors animate-fade-up"
                      style={{ animationDelay: `${300 + (gi * 4 + i) * 40}ms` }}
                    >
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium">{peca.tipo}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-right">{peca.comprimento.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-right">{peca.largura.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-right">{peca.volume != null ? peca.volume.toFixed(3) : '—'}</td>
                      <td className="py-2.5 px-3 text-slate-900 dark:text-white font-bold text-right">{peca.quantidade}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="bg-orange-50 dark:bg-orange-500/5">
                <td colSpan={4} className="py-2.5 px-3 text-orange-600 dark:text-orange-400 font-semibold">Total</td>
                <td className="py-2.5 px-3 text-orange-600 dark:text-orange-400 font-bold text-right">
                  {obra.pecas.reduce((s, p) => s + p.quantidade, 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
