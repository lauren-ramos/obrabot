import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { supabaseAdmin, supabaseConfigurado, ANEXOS_BUCKET } from '@/lib/supabase'

export const runtime = 'nodejs'

const MAX_BYTES = 25 * 1024 * 1024 // 25 MB
const CATEGORIAS = ['contrato', 'projeto', 'outro']

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const anexos = await prisma.anexo.findMany({
      where: { obraId: params.id },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(anexos)
  } catch (err) {
    console.error('[GET /api/obras/:id/anexos]', err)
    return NextResponse.json({ error: 'Erro ao listar anexos' }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    if (!supabaseConfigurado || !supabaseAdmin) {
      return NextResponse.json(
        { error: 'Storage não configurado (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).' },
        { status: 503 }
      )
    }

    const form = await req.formData()
    const file = form.get('file')
    const categoriaRaw = String(form.get('categoria') ?? 'outro')
    const categoria = CATEGORIAS.includes(categoriaRaw) ? categoriaRaw : 'outro'

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: 'Arquivo ausente' }, { status: 400 })
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Arquivo excede 25 MB' }, { status: 413 })
    }

    // Garante que a obra existe (evita lixo no bucket)
    const obra = await prisma.obra.findUnique({ where: { id: params.id }, select: { id: true } })
    if (!obra) {
      return NextResponse.json({ error: 'Obra não encontrada' }, { status: 404 })
    }

    const nomeOriginal = (file as File).name || 'arquivo'
    const safe = nomeOriginal.replace(/[^\w.\-]+/g, '_').slice(-120)
    const path = `${params.id}/${Date.now()}-${safe}`
    const buffer = Buffer.from(await file.arrayBuffer())

    const { error: upErr } = await supabaseAdmin.storage
      .from(ANEXOS_BUCKET)
      .upload(path, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      })
    if (upErr) {
      console.error('[upload anexo]', upErr)
      return NextResponse.json({ error: 'Falha ao enviar para o storage' }, { status: 502 })
    }

    const { data: pub } = supabaseAdmin.storage.from(ANEXOS_BUCKET).getPublicUrl(path)

    const anexo = await prisma.anexo.create({
      data: {
        obraId: params.id,
        nome: nomeOriginal,
        categoria,
        path,
        url: pub.publicUrl,
        mimeType: file.type || null,
        tamanho: file.size,
      },
    })

    return NextResponse.json(anexo, { status: 201 })
  } catch (err) {
    console.error('[POST /api/obras/:id/anexos]', err)
    return NextResponse.json({ error: 'Erro ao anexar arquivo' }, { status: 500 })
  }
}
