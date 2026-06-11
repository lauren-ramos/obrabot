import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import EditObraForm from '@/components/EditObraForm'
import AnexosObra from '@/components/AnexosObra'
import Link from 'next/link'
import { ArrowLeft, Pencil } from 'lucide-react'

interface Props { params: { id: string } }

export default async function EditarObraPage({ params }: Props) {
  const obra = await prisma.obra.findUnique({
    where: { id: params.id },
    include: { pecas: true, anexos: { orderBy: { createdAt: 'desc' } } },
  })

  if (!obra) notFound()

  // Formata datas para o input[type=date] (yyyy-MM-dd)
  const toDateInput = (d: Date) => d.toISOString().split('T')[0]

  const initial = {
    nome:            obra.nome,
    dataInicio:      toDateInput(obra.dataInicio),
    dataFimPrevista: obra.dataFimPrevista ? toDateInput(obra.dataFimPrevista) : '',
    orcamentoM3:     obra.orcamentoM3,
    orcamentoReais:  obra.orcamentoReais,
    pecas: obra.pecas.map(p => ({
      secao:       p.secao ?? '',
      tipo:        p.tipo,
      comprimento: p.comprimento,
      largura:     p.largura,
      volume:      p.volume ?? 0,
      quantidade:  p.quantidade,
    })),
  }

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6 animate-fade-up">
        <Link
          href={`/obras/${obra.id}`}
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-700 dark:hover:text-white text-sm transition-colors"
        >
          <ArrowLeft size={16} /> Voltar
        </Link>
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
          <Pencil size={14} className="text-orange-500" />
          Editando: <span className="font-semibold text-slate-900 dark:text-white">{obra.nome}</span>
        </div>
      </div>

      <EditObraForm obraId={obra.id} initial={initial} />

      <div className="mt-6">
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
