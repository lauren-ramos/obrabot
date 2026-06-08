import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET() {
  try {
    const obras = await prisma.obra.findMany({
      include: { pecas: true, previsoes: { orderBy: { dataInicio: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(obras)
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: 'Erro ao buscar obras' }, { status: 500 })
  }
}
