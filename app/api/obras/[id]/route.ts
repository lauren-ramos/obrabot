import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { calcularPrevisaoCompleta } from '@/lib/previsao-service'
import { gerarAnaliseIA, gerarAnaliseConclusao, groqConfigurada } from '@/lib/analise-ia'

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await prisma.obra.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/obras/:id]', err)
    return NextResponse.json({ error: 'Erro ao excluir obra' }, { status: 500 })
  }
}

// body: { action: 'concluir' | 'reabrir', concluidaEm?: 'yyyy-MM-dd' }
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { action, concluidaEm: concluidaEmRaw } = await req.json()

    if (action === 'concluir') {
      const informada = concluidaEmRaw ? new Date(concluidaEmRaw) : null
      const concluidaEm = informada && !isNaN(informada.getTime()) ? informada : new Date()
      const obra = await prisma.obra.findUnique({
        where: { id: params.id },
        include: {
          pecas: { select: { quantidade: true } },
          previsoes: { select: { dataFim: true } },
        },
      })
      if (!obra) {
        return NextResponse.json({ error: 'Obra não encontrada' }, { status: 404 })
      }
      const dentroDoPrazo = obra.dataFimPrevista ? concluidaEm <= obra.dataFimPrevista : null

      // Análise pós-conclusão (adiantada/atrasada) — melhor-esforço.
      let analiseIA: string | null = null
      if (groqConfigurada()) {
        try {
          const dataFimEstimada = obra.previsoes.reduce<Date | null>(
            (max, p) => (max == null || p.dataFim > max ? p.dataFim : max),
            null
          )
          analiseIA = await gerarAnaliseConclusao({
            nome: obra.nome,
            dataInicio: obra.dataInicio,
            dataFimPrevista: obra.dataFimPrevista,
            dataFimEstimada,
            concluidaEm,
            totalPecas: obra.pecas.reduce((s, p) => s + p.quantidade, 0),
            totalM3: obra.orcamentoM3,
            orcamentoReais: obra.orcamentoReais,
          })
        } catch (e) {
          console.error('[concluir] análise IA falhou (seguindo sem):', (e as { status?: number })?.status ?? e)
        }
      }

      const updated = await prisma.obra.update({
        where: { id: params.id },
        data: {
          status: 'concluida',
          concluidaEm,
          ...(analiseIA ? { analiseIA, analiseIAEm: new Date() } : {}),
        },
      })
      return NextResponse.json({ ok: true, obra: updated, dentroDoPrazo })
    }

    if (action === 'reabrir') {
      const updated = await prisma.obra.update({
        where: { id: params.id },
        data: { status: 'em_andamento', concluidaEm: null },
      })
      return NextResponse.json({ ok: true, obra: updated })
    }

    return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
  } catch (err) {
    console.error('[PATCH /api/obras/:id]', err)
    return NextResponse.json({ error: 'Erro ao atualizar status da obra' }, { status: 500 })
  }
}

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json()
    const { nome, dataInicio, dataFimPrevista, orcamentoM3, orcamentoReais, pecas } = body

    const pecasNorm = (pecas as { secao?: string; tipo: string; comprimento: number; largura: number; volume?: number; quantidade: number }[]).map((p) => ({
      secao:       p.secao?.trim() || null,
      tipo:        p.tipo,
      comprimento: parseFloat(p.comprimento as unknown as string),
      largura:     parseFloat(p.largura as unknown as string),
      volume:      p.volume != null && p.volume !== ('' as unknown) ? parseFloat(p.volume as unknown as string) : null,
      quantidade:  parseInt(p.quantidade as unknown as string),
    }))
    const orcM3 = parseFloat(orcamentoM3)

    const calc = await calcularPrevisaoCompleta({
      dataInicio,
      dataFimPrevista,
      orcamentoM3: orcM3,
      pecas: pecasNorm,
    })

    // Editar não "reabre" uma obra concluída.
    const atual = await prisma.obra.findUnique({
      where: { id: params.id },
      select: { status: true },
    })
    const novoStatus =
      atual?.status === 'concluida'
        ? 'concluida'
        : calc.viabilidade === 'inviavel'
        ? 'atrasada'
        : 'em_andamento'

    // Se a Groq falhar, a análise é limpa para não ficar desatualizada.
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
          totalM3: orcM3,
          orcamentoReais: parseFloat(orcamentoReais),
          diasEstimados: calc.diasEstimados,
          diasRestantes: calc.diasRestantes,
          previsoes: calc.etapas.map((e) => ({
            etapaLabel: e.etapaLabel,
            diasEstimados: e.diasEstimados,
            dataInicio: e.dataInicio,
            dataFim: e.dataFim,
            taxaUtilizada: e.taxaUtilizada,
          })),
          pecas: pecasNorm.map((p) => ({
            tipo: p.tipo, quantidade: p.quantidade, comprimento: p.comprimento, largura: p.largura,
          })),
        })
      } catch (e) {
        console.error('[obras PUT] análise IA falhou (limpando):', (e as { status?: number })?.status ?? e)
      }
    }

    const obra = await prisma.$transaction(async (tx) => {
      const updated = await tx.obra.update({
        where: { id: params.id },
        data: {
          nome,
          dataInicio:      new Date(dataInicio),
          dataFimPrevista: dataFimPrevista ? new Date(dataFimPrevista) : null,
          orcamentoM3:     orcM3,
          orcamentoReais:  parseFloat(orcamentoReais),
          status: novoStatus,
          analiseIA,
          analiseIAEm: analiseIA ? new Date() : null,
        },
      })

      await tx.peca.deleteMany({ where: { obraId: params.id } })
      await tx.peca.createMany({
        data: pecasNorm.map((p) => ({ obraId: params.id, ...p })),
      })

      await tx.previsaoEtapa.deleteMany({ where: { obraId: params.id } })
      await tx.previsaoEtapa.createMany({
        data: calc.etapas.map((e) => ({
          obraId:        params.id,
          etapa:         e.etapa,
          etapaLabel:    e.etapaLabel,
          dataInicio:    e.dataInicio,
          dataFim:       e.dataFim,
          diasEstimados: e.diasEstimados,
          taxaUtilizada: e.taxaUtilizada,
          observacoes:   e.observacoes,
        })),
      })

      return updated
    })

    return NextResponse.json({ ok: true, obra })
  } catch (err) {
    console.error('[PUT /api/obras/:id]', err)
    return NextResponse.json({ error: 'Erro ao atualizar obra' }, { status: 500 })
  }
}
