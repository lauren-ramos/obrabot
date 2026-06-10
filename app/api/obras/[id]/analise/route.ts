import { NextResponse } from 'next/server'
import { differenceInDays } from 'date-fns'
import { prisma } from '@/lib/db'
import { gerarAnaliseIA, gerarAnaliseConclusao, groqConfigurada } from '@/lib/analise-ia'

export const runtime = 'nodejs'

export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    if (!groqConfigurada()) {
      return NextResponse.json({ error: 'Chave GROQ_API_KEY não configurada em .env.local' }, { status: 503 })
    }

    const obra = await prisma.obra.findUnique({
      where: { id: params.id },
      include: { pecas: true, previsoes: { orderBy: { dataInicio: 'asc' } } },
    })
    if (!obra) {
      return NextResponse.json({ error: 'Obra não encontrada' }, { status: 404 })
    }

    const totalPecas = obra.pecas.reduce((s, p) => s + p.quantidade, 0)
    const dataFimEstimada = obra.previsoes.reduce<Date>(
      (max, e) => (e.dataFim > max ? e.dataFim : max),
      obra.previsoes[0]?.dataFim ?? obra.dataInicio
    )

    // Obra concluída → análise pós-conclusão (adiantada/atrasada vs prazo e previsão).
    if (obra.status === 'concluida' && obra.concluidaEm) {
      const analise = await gerarAnaliseConclusao({
        nome: obra.nome,
        dataInicio: obra.dataInicio,
        dataFimPrevista: obra.dataFimPrevista,
        dataFimEstimada: obra.previsoes.length > 0 ? dataFimEstimada : null,
        concluidaEm: obra.concluidaEm,
        totalPecas,
        totalM3: obra.orcamentoM3,
        orcamentoReais: obra.orcamentoReais,
      })
      await prisma.obra.update({
        where: { id: params.id },
        data: { analiseIA: analise, analiseIAEm: new Date() },
      })
      return NextResponse.json({ analise })
    }
    const diasEstimados = differenceInDays(dataFimEstimada, obra.dataInicio)
    // Prazo final opcional: sem ele não há viabilidade nem dias restantes.
    let viabilidade: 'viavel' | 'risco' | 'inviavel' | null = null
    let diasRestantes: number | null = null
    if (obra.dataFimPrevista) {
      const diff = differenceInDays(dataFimEstimada, obra.dataFimPrevista)
      diasRestantes = differenceInDays(obra.dataFimPrevista, dataFimEstimada)
      viabilidade =
        diff <= 0 ? 'viavel' : diff <= Math.max(15, diasEstimados * 0.15) ? 'risco' : 'inviavel'
    }

    const analise = await gerarAnaliseIA({
      nome: obra.nome,
      dataInicio: obra.dataInicio,
      dataFimPrevista: obra.dataFimPrevista,
      dataFimEstimada,
      viabilidade,
      totalPecas,
      totalM3: obra.orcamentoM3,
      orcamentoReais: obra.orcamentoReais,
      diasEstimados,
      diasRestantes,
      previsoes: obra.previsoes.map((e) => ({
        etapaLabel: e.etapaLabel,
        diasEstimados: e.diasEstimados,
        dataInicio: e.dataInicio,
        dataFim: e.dataFim,
        taxaUtilizada: e.taxaUtilizada,
      })),
      pecas: obra.pecas.map((p) => ({
        tipo: p.tipo,
        quantidade: p.quantidade,
        comprimento: p.comprimento,
        largura: p.largura,
      })),
    })

    await prisma.obra.update({
      where: { id: params.id },
      data: { analiseIA: analise, analiseIAEm: new Date() },
    })

    return NextResponse.json({ analise })
  } catch (err) {
    console.error('[POST /api/obras/:id/analise]', err)
    const status = (err as { status?: number })?.status
    if (status === 429) {
      return NextResponse.json(
        { error: 'Limite diário de uso da IA (Groq) atingido. Tente novamente mais tarde.' },
        { status: 429 }
      )
    }
    if (status === 401) {
      return NextResponse.json({ error: 'Chave GROQ_API_KEY inválida.' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Erro ao gerar a análise.' }, { status: 500 })
  }
}
