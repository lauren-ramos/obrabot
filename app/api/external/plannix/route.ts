import { NextResponse } from 'next/server'
import { fetchPlannix } from '@/lib/api-clients'

export async function GET() {
  const data = await fetchPlannix()
  if (!data) {
    return NextResponse.json({ error: 'API Plannix indisponível', data: [] }, { status: 200 })
  }
  return NextResponse.json({ data })
}
