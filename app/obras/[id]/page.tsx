import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import PrevisaoView from '@/components/PrevisaoView'
import DeleteObraButton from '@/components/DeleteObraButton'
import ConcluirObraButton from '@/components/ConcluirObraButton'
import AnexosObra from '@/components/AnexosObra'
import Link from 'next/link'
import { ArrowLeft, Pencil, CheckCircle2, AlertTriangle } from 'lucide-react'
import { formatDateShort } from '@/lib/utils'
import { differenceInDays } from 'date-fns'
import type { PrevisaoResult } from '@/types'

interface Props {
  params: { id: string }
}

export default async function ObraPage({ params }: Props) {
  const obra = await prisma.obra.findUnique({
    where: { id: params.id },
    include: {
      pecas: true,
      previsoes: { orderBy: { dataInicio: 'asc' } },
      anexos: { orderBy: { createdAt: 'desc' } },
    },
  })

  if (!obra) notFound()

  const ultimaEtapa = obra.previsoes[obra.previsoes.length - 1]
  const dataFimEstimada = ultimaEtapa?.dataFim ?? obra.dataFimPrevista ?? obra.dataInicio
  const totalPecas = obra.pecas.reduce((s, p) => s + p.quantidade, 0)
  const diasEstimados = differenceInDays(dataFimEstimada, obra.dataInicio)

  // Prazo final opcional: sem ele, não há viabilidade nem dias restantes.
  let viabilidade: PrevisaoResult['viabilidade'] = null
  let percentualRisco = 0
  let diasRestantes: number | null = null
  if (obra.dataFimPrevista) {
    const diff = differenceInDays(dataFimEstimada, obra.dataFimPrevista)
    diasRestantes = differenceInDays(obra.dataFimPrevista, dataFimEstimada)
    viabilidade =
      diff <= 0 ? 'viavel' : diff <= Math.max(15, diasEstimados * 0.15) ? 'risco' : 'inviavel'
    percentualRisco =
      diff <= 0
        ? 0
        : Math.round((diff / Math.max(1, differenceInDays(obra.dataFimPrevista, obra.dataInicio))) * 100)
  }

  const resultado: PrevisaoResult = {
    obra: {
      id: obra.id,
      nome: obra.nome,
      dataInicio: obra.dataInicio.toISOString(),
      dataFimPrevista: obra.dataFimPrevista?.toISOString() ?? null,
      orcamentoM3: obra.orcamentoM3,
      orcamentoReais: obra.orcamentoReais,
      status: obra.status as PrevisaoResult['obra']['status'],
      concluidaEm: obra.concluidaEm?.toISOString() ?? null,
      analiseIA: obra.analiseIA,
      analiseIAEm: obra.analiseIAEm?.toISOString() ?? null,
      createdAt: obra.createdAt.toISOString(),
      updatedAt: obra.updatedAt.toISOString(),
      pecas: obra.pecas.map((p) => ({
        id: p.id,
        obraId: p.obraId,
        secao: p.secao,
        tipo: p.tipo,
        comprimento: p.comprimento,
        largura: p.largura,
        volume: p.volume,
        quantidade: p.quantidade,
      })),
      previsoes: obra.previsoes.map((p) => ({
        id: p.id,
        obraId: p.obraId,
        etapa: p.etapa,
        etapaLabel: p.etapaLabel,
        dataInicio: p.dataInicio.toISOString(),
        dataFim: p.dataFim.toISOString(),
        diasEstimados: p.diasEstimados,
        taxaUtilizada: p.taxaUtilizada,
        observacoes: p.observacoes,
      })),
    },
    previsoes: obra.previsoes.map((p) => ({
      id: p.id,
      obraId: p.obraId,
      etapa: p.etapa,
      etapaLabel: p.etapaLabel,
      dataInicio: p.dataInicio.toISOString(),
      dataFim: p.dataFim.toISOString(),
      diasEstimados: p.diasEstimados,
      taxaUtilizada: p.taxaUtilizada,
      observacoes: p.observacoes,
    })),
    dataFimEstimada: dataFimEstimada.toISOString(),
    viabilidade,
    percentualRisco,
    totalPecas,
    totalM3: obra.orcamentoM3,
    diasEstimados,
    diasRestantes,
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-700 dark:hover:text-white text-sm transition-colors"
        >
          <ArrowLeft size={16} />
          Voltar ao Dashboard
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          <ConcluirObraButton obraId={obra.id} status={obra.status} />
          <Link
            href={`/obras/${obra.id}/editar`}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-500/20 rounded-lg text-xs font-medium transition-all"
          >
            <Pencil size={13} /> Editar
          </Link>
          <DeleteObraButton obraId={obra.id} obraNome={obra.nome} redirectTo="/" />
        </div>
      </div>

      {obra.status === 'concluida' && obra.concluidaEm && (
        (() => {
          // Sem prazo final não há veredito de prazo → banner neutro.
          const noPrazo = obra.dataFimPrevista ? obra.concluidaEm <= obra.dataFimPrevista : null
          const verde = noPrazo === null || noPrazo === true
          return (
            <div className={`mb-5 flex items-center gap-3 p-4 rounded-2xl border ${
              verde
                ? 'bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-500/20'
                : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20'
            }`}>
              {verde
                ? <CheckCircle2 size={20} className="text-green-500 flex-shrink-0" />
                : <AlertTriangle size={20} className="text-red-500 flex-shrink-0" />}
              <p className={`text-sm font-medium ${
                verde ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'
              }`}>
                Obra concluída em {formatDateShort(obra.concluidaEm.toISOString())}
                {noPrazo === null
                  ? '.'
                  : noPrazo
                  ? ' · dentro do prazo previsto.'
                  : ` · com atraso (prazo era ${formatDateShort(obra.dataFimPrevista!.toISOString())}).`}
              </p>
            </div>
          )
        })()
      )}

      <PrevisaoView resultado={resultado} />

      <div className="mt-5">
        <AnexosObra
          obraId={obra.id}
          initial={obra.anexos.map((a) => ({
            id: a.id,
            obraId: a.obraId,
            nome: a.nome,
            categoria: a.categoria,
            path: a.path,
            url: a.url,
            mimeType: a.mimeType,
            tamanho: a.tamanho,
            createdAt: a.createdAt.toISOString(),
          }))}
        />
      </div>
    </div>
  )
}
