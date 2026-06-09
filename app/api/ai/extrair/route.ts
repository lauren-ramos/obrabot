import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'

export const runtime = 'nodejs'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const MAX_BYTES = 15 * 1024 * 1024
// A tier on_demand do Groq limita 12k tokens/min (input + max_tokens reservado).
// Mantemos o texto enxuto para o pior caso caber na janela com folga.
const MAX_CHARS = 9000

// Extrai texto bruto do arquivo conforme o tipo.
async function extrairTexto(file: File): Promise<string> {
  const nome = (file.name || '').toLowerCase()
  const buffer = Buffer.from(await file.arrayBuffer())

  if (/\.(xlsx|xls|csv)$/.test(nome) || file.type.includes('sheet') || file.type.includes('csv')) {
    const XLSX = await import('xlsx')
    const wb = XLSX.read(buffer, { type: 'buffer' })
    // Concatena todas as abas em CSV (mantém cabeçalhos)
    return wb.SheetNames.map((nm) => {
      const csv = XLSX.utils.sheet_to_csv(wb.Sheets[nm])
      return `# Aba: ${nm}\n${csv}`
    }).join('\n\n')
  }

  if (nome.endsWith('.pdf') || file.type.includes('pdf')) {
    const mod = await import('pdf-parse/lib/pdf-parse.js')
    const pdfParse = (mod as unknown as { default: (b: Buffer) => Promise<{ text: string }> }).default
    const out = await pdfParse(buffer)
    return out.text
  }

  // Texto puro / fallback
  return buffer.toString('utf8')
}

const SYSTEM = `Você extrai dados de obras de pré-moldados de concreto a partir de documentos (planilhas, contratos, listas de peças).
Responda SOMENTE com um objeto JSON válido, sem comentários, no formato:
{
  "categoria": "contrato" | "projeto" | "outro",
  "nome": string | null,
  "dataInicio": "YYYY-MM-DD" | null,
  "dataFimPrevista": "YYYY-MM-DD" | null,
  "orcamentoM3": number | null,
  "orcamentoReais": number | null,
  "pecas": [
    { "secao": string | null, "tipo": string, "comprimento": number, "largura": number, "volume": number | null, "quantidade": number }
  ]
}
Regras:
- "categoria": classifique o documento. Use "contrato" para contratos/propostas comerciais (têm partes, valores, cláusulas, prazos). Use "projeto" para projetos/plantas/memoriais descritivos. Caso contrário use "outro" (ex.: lista de peças, planilha de produção).
- comprimento e largura em METROS; volume em METROS CÚBICOS (m³) por peça; quantidade inteira.
- Use ponto como separador decimal. Converta "1.234,56" (pt-BR) corretamente para number.
- "secao" é o agrupamento/bloco da peça quando existir (ex.: "Bloco A"); senão null.
- "tipo" é o nome do produto/peça (ex.: Viga, Pilar, Laje, Painel…). Mantenha o texto original se não reconhecer.
- orcamentoReais/orcamentoM3: extraia SOMENTE se o valor estiver EXPLÍCITO no documento. Contratos costumam ter o valor — extraia. Listas de peças/planilhas de produção normalmente NÃO têm orçamento — nesse caso use null. Nunca invente nem estime o orçamento.
- Sempre tente extrair "nome" da obra e "dataInicio" quando aparecerem.
- Se um campo não estiver no documento, use null (ou [] para pecas). Nunca invente valores.`

export async function POST(req: Request) {
  try {
    if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === 'sua_chave_aqui') {
      return NextResponse.json({ error: 'Chave GROQ_API_KEY não configurada.' }, { status: 503 })
    }

    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: 'Arquivo ausente' }, { status: 400 })
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Arquivo excede 15 MB' }, { status: 413 })
    }

    let texto = ''
    try {
      texto = await extrairTexto(file as File)
    } catch (e) {
      console.error('[extrair texto]', e)
      return NextResponse.json(
        { error: 'Não foi possível ler o arquivo. Formatos: Excel/CSV ou PDF de texto (PDF escaneado não é suportado).' },
        { status: 422 }
      )
    }

    texto = texto.trim()
    if (!texto) {
      return NextResponse.json(
        { error: 'O arquivo não contém texto extraível (pode ser um PDF escaneado/imagem).' },
        { status: 422 }
      )
    }
    if (texto.length > MAX_CHARS) texto = texto.slice(0, MAX_CHARS)

    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `Documento:\n\n${texto}` },
      ],
      temperature: 0.1,
      max_tokens: 2500,
      response_format: { type: 'json_object' },
    })

    const raw = completion.choices[0]?.message?.content ?? '{}'
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(raw)
    } catch {
      return NextResponse.json({ error: 'A IA não retornou um JSON válido.' }, { status: 502 })
    }

    // Normaliza/saneia o retorno
    const num = (v: unknown): number | null => {
      if (typeof v === 'number' && isFinite(v)) return v
      if (typeof v === 'string') {
        const n = parseFloat(v.replace(/\./g, '').replace(',', '.'))
        return isFinite(n) ? n : null
      }
      return null
    }
    const pecasRaw = Array.isArray(parsed.pecas) ? parsed.pecas : []
    const pecas = pecasRaw.map((p) => {
      const o = p as Record<string, unknown>
      return {
        secao: o.secao ? String(o.secao) : '',
        tipo: o.tipo ? String(o.tipo) : '',
        comprimento: num(o.comprimento) ?? 0,
        largura: num(o.largura) ?? 0,
        volume: num(o.volume),
        quantidade: Math.max(1, Math.round(num(o.quantidade) ?? 1)),
      }
    })

    const CATEGORIAS = ['contrato', 'projeto', 'outro']
    const categoria = CATEGORIAS.includes(String(parsed.categoria))
      ? String(parsed.categoria)
      : 'outro'

    return NextResponse.json({
      categoria,
      nome: parsed.nome ? String(parsed.nome) : '',
      dataInicio: parsed.dataInicio ? String(parsed.dataInicio) : '',
      dataFimPrevista: parsed.dataFimPrevista ? String(parsed.dataFimPrevista) : '',
      orcamentoM3: num(parsed.orcamentoM3),
      orcamentoReais: num(parsed.orcamentoReais),
      pecas,
    })
  } catch (err) {
    console.error('[POST /api/ai/extrair]', err)
    const status = (err as { status?: number })?.status
    const code = (err as { error?: { error?: { code?: string } } })?.error?.error?.code
    if (status === 429 || code === 'rate_limit_exceeded') {
      return NextResponse.json(
        {
          error:
            'Limite de uso da IA (Groq) atingido (12k tokens/min na tier gratuita). ' +
            'Aguarde alguns segundos e tente novamente, ou envie um arquivo menor.',
        },
        { status: 429 }
      )
    }
    return NextResponse.json({ error: 'Erro ao analisar o arquivo com a IA.' }, { status: 500 })
  }
}
