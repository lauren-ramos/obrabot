import { NextResponse } from 'next/server'
import { fetchMontagem } from '@/lib/api-clients'

export async function GET() {
  const data = await fetchMontagem()
  if (!data) {
    return NextResponse.json({ error: 'API de Montagem indisponível', data: [] }, { status: 200 })
  }
  return NextResponse.json({ data })
}
