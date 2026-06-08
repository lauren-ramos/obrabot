import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { calcularPrevisaoCompleta } from '@/lib/previsao-service'
import { gerarAnaliseIA, groqConfigurada } from '@/lib/analise-ia'
import type { ObraFormData } from '@/types'

export async function POST(req: Request) {
  try {
    const body: ObraFormData = await req.json()

    const { nome, dataInicio, dataFimPrevista, orcamentoM3, orcamentoReais, pecas } = body

    // Prazo final (dataFimPrevista) é opcional.
    if (!nome || !dataInicio || !pecas?.length) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }

    const calc = await calcularPrevisaoCompleta({
      dataInicio,
      dataFimPrevista,
      orcamentoM3,
      pecas,
    })

    // Gera a análise da IA uma única vez (a "primeira vez"), melhor-esforço:
    // se a Groq falhar (cota/chave), a obra é salva sem análise e o usuário
    // pode gerá-la depois pelo botão.
    let analiseIA: string | null = null
    if (groqConfigurada()) {
      try {
        analiseIA = await gerarAnaliseIA({
          nome,
          dataInicio,
          dataFimPrevista: dataFimPrevista || null,
          dataFimEstimada: calc.dataFimEstimada,
          viabilidade: calc.viabilidade,
          totalPecas: calc.totalPecas,
          totalM3: orcamentoM3,
          orcamentoReais,
          diasEstimados: calc.diasEstimados,
          diasRestantes: calc.diasRestantes,
          previsoes: calc.etapas.map((e) => ({
            etapaLabel: e.etapaLabel,
            diasEstimados: e.diasEstimados,
            dataInicio: e.dataInicio,
            dataFim: e.dataFim,
            taxaUtilizada: e.taxaUtilizada,
          })),
          pecas: pecas.map((p) => ({
            tipo: p.tipo, quantidade: p.quantidade, comprimento: p.comprimento, largura: p.largura,
          })),
        })
      } catch (e) {
        console.error('[previsao] análise IA falhou (seguindo sem):', (e as { status?: number })?.status ?? e)
      }
    }

    // Salva no banco
    const obra = await prisma.obra.create({
      data: {
        nome,
        dataInicio: new Date(dataInicio),
        dataFimPrevista: dataFimPrevista ? new Date(dataFimPrevista) : null,
        orcamentoM3,
        orcamentoReais,
        analiseIA,
        analiseIAEm: analiseIA ? new Date() : null,
        status: calc.viabilidade === 'inviavel' ? 'atrasada' : 'em_andamento',
        pecas: {
          create: pecas.map((p) => ({
            secao: p.secao?.trim() || null,
            tipo: p.tipo,
            comprimento: p.comprimento,
            largura: p.largura,
            volume: p.volume ?? null,
            quantidade: p.quantidade,
          })),
        },
        previsoes: {
          create: calc.etapas.map((e) => ({
            etapa: e.etapa,
            etapaLabel: e.etapaLabel,
            dataInicio: e.dataInicio,
            dataFim: e.dataFim,
            diasEstimados: e.diasEstimados,
            taxaUtilizada: e.taxaUtilizada,
            observacoes: e.observacoes,
          })),
        },
      },
      include: {
        pecas: true,
        previsoes: { orderBy: { dataInicio: 'asc' } },
      },
    })

    return NextResponse.json({
      obra,
      previsoes: obra.previsoes,
      dataFimEstimada: calc.dataFimEstimada.toISOString(),
      viabilidade: calc.viabilidade,
      percentualRisco: calc.percentualRisco,
      totalPecas: calc.totalPecas,
      totalM3: orcamentoM3,
      diasEstimados: calc.diasEstimados,
      diasRestantes: calc.diasRestantes,
      taxasUsadas: calc.taxasUsadas,
      fontesDados: calc.fontesDados,
    })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: 'Erro ao calcular previsão' }, { status: 500 })
  }
}
