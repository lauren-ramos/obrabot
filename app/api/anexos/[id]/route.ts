import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { supabaseAdmin, supabaseConfigurado, ANEXOS_BUCKET } from '@/lib/supabase'

export const runtime = 'nodejs'

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const anexo = await prisma.anexo.findUnique({ where: { id: params.id } })
    if (!anexo) {
      return NextResponse.json({ error: 'Anexo não encontrado' }, { status: 404 })
    }

    // Remove do storage (não bloqueia a exclusão do registro se falhar)
    if (supabaseConfigurado && supabaseAdmin) {
      const { error } = await supabaseAdmin.storage.from(ANEXOS_BUCKET).remove([anexo.path])
      if (error) console.error('[remove storage anexo]', error)
    }

    await prisma.anexo.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/anexos/:id]', err)
    return NextResponse.json({ error: 'Erro ao excluir anexo' }, { status: 500 })
  }
}
