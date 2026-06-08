import { NextResponse } from 'next/server'
import { fetchProgramacao } from '@/lib/api-clients'

export async function GET() {
  const data = await fetchProgramacao()
  if (!data) {
    return NextResponse.json({ error: 'API de Programação indisponível', data: [] }, { status: 200 })
  }
  return NextResponse.json({ data })
}
