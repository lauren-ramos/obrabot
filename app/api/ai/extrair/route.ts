import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'

export const runtime = 'nodejs'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const MAX_BYTES = 15 * 1024 * 1024
// A tier on_demand do Groq limita 12k tokens/min (input + max_tokens reservado).
const MAX_CHARS = 9000

const CATEGORIAS = ['contrato', 'projeto', 'outro']

interface Peca {
  secao: string
  tipo: string
  comprimento: number
  largura: number
  volume: number | null
  quantidade: number
}

// Converte número aceitando pt-BR ("1.234,56") e en ("1234.56"). N/A → null.
function numBR(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return isFinite(v) ? v : null
  const s = String(v).trim()
  if (!s || s.toUpperCase() === 'N/A') return null
  const n = s.includes(',')
    ? parseFloat(s.replace(/\./g, '').replace(',', '.'))
    : parseFloat(s)
  return isFinite(n) ? n : null
}

const norm = (s: unknown) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')

interface ConteudoPlanilha {
  pecas: Peca[]
  total: number // total de peças (= linhas, somando quantidades)
  nome: string
  textoParaIA: string
}

// Lê a planilha de forma DETERMINÍSTICA: cada linha é uma peça. Detecta as
// colunas por nome (tolerante a prefixos tipo "Column1." e a acentos) e agrupa
// linhas idênticas somando a quantidade — preservando a contagem total.
function parsePlanilha(buffer: Buffer, XLSX: typeof import('xlsx')): ConteudoPlanilha {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const grupos = new Map<string, Peca>()
  let total = 0
  const nomeContagem: Record<string, number> = {}
  const amostra: string[] = []
  let headers = ''

  for (const nm of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[nm], { defval: '' })
    if (!rows.length) continue
    const keys = Object.keys(rows[0])
    const achar = (...cands: string[]) =>
      keys.find((k) => cands.some((c) => norm(k).includes(c)))

    const kComp = achar('comprimento', 'compr')
    const kLarg = achar('largura')
    const kVol = achar('volume')
    const kQtd = achar('quantidade', 'qtd', 'quant')
    const kProd = achar('produto') || achar('tipo') || achar('nomepeca', 'peca')
    const kSec =
      keys.find((k) => norm(k) === 'secao') || achar('secao') || achar('grupo') || achar('etapa')
    const kObra = achar('nomeobra') || achar('obra')

    if (!headers) headers = keys.join(' | ')

    for (const r of rows) {
      const tipo = kProd ? String(r[kProd] ?? '').trim() : ''
      const secao = kSec ? String(r[kSec] ?? '').trim() : ''
      const comprimento = (kComp ? numBR(r[kComp]) : null) ?? 0
      const largura = (kLarg ? numBR(r[kLarg]) : null) ?? 0
      const volume = kVol ? numBR(r[kVol]) : null
      const qtd = kQtd ? Math.max(1, Math.round(numBR(r[kQtd]) ?? 1)) : 1

      // Pula linhas sem conteúdo útil (linhas em branco / totais vazios)
      if (!tipo && !comprimento && !largura && volume == null) continue

      total += qtd
      if (kObra) {
        const o = String(r[kObra] ?? '').trim()
        if (o) nomeContagem[o] = (nomeContagem[o] || 0) + 1
      }
      if (amostra.length < 20) amostra.push(keys.map((k) => `${k}=${r[k]}`).join(', '))

      const key = `${secao}|${tipo}|${comprimento}|${largura}|${volume}`
      const g = grupos.get(key)
      if (g) g.quantidade += qtd
      else grupos.set(key, { secao, tipo, comprimento, largura, volume, quantidade: qtd })
    }
  }

  // Nome da obra = valor mais frequente da coluna de obra
  let nome = ''
  let max = 0
  for (const [o, c] of Object.entries(nomeContagem)) if (c > max) { max = c; nome = o }

  const textoParaIA =
    `Planilha de obra com ${total} peça(s) em ${grupos.size} tipo(s) distinto(s).\n` +
    `Colunas: ${headers}\nAmostra de linhas:\n${amostra.join('\n')}`

  return { pecas: Array.from(grupos.values()), total, nome, textoParaIA }
}

interface Conteudo {
  tipo: 'planilha' | 'pdf' | 'texto'
  total: number
  unidade: 'linhas' | 'páginas' | 'arquivo'
  pecasDeterministicas: Peca[] | null
  nomeDetectado: string
  textoParaIA: string
}

async function extrairConteudo(file: File): Promise<Conteudo> {
  const nome = (file.name || '').toLowerCase()
  const buffer = Buffer.from(await file.arrayBuffer())

  if (/\.(xlsx|xls|csv)$/.test(nome) || file.type.includes('sheet') || file.type.includes('csv')) {
    const XLSX = await import('xlsx')
    const plx = parsePlanilha(buffer, XLSX)
    return {
      tipo: 'planilha',
      total: plx.total,
      unidade: 'linhas',
      pecasDeterministicas: plx.pecas,
      nomeDetectado: plx.nome,
      textoParaIA: plx.textoParaIA,
    }
  }

  if (nome.endsWith('.pdf') || file.type.includes('pdf')) {
    const mod = await import('pdf-parse/lib/pdf-parse.js')
    const pdfParse = (mod as unknown as {
      default: (b: Buffer) => Promise<{ text: string; numpages: number }>
    }).default
    const out = await pdfParse(buffer)
    return {
      tipo: 'pdf',
      total: out.numpages || 1,
      unidade: 'páginas',
      pecasDeterministicas: null,
      nomeDetectado: '',
      textoParaIA: out.text,
    }
  }

  return {
    tipo: 'texto',
    total: 1,
    unidade: 'arquivo',
    pecasDeterministicas: null,
    nomeDetectado: '',
    textoParaIA: buffer.toString('utf8'),
  }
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
- "categoria": classifique o documento. Use "contrato" para contratos/propostas comerciais (têm partes, valores, cláusulas, prazos). Use "projeto" para projetos/plantas/memoriais. Caso contrário use "outro" (ex.: lista de peças, planilha de produção).
- comprimento e largura em METROS; volume em METROS CÚBICOS (m³) por peça; quantidade inteira.
- Cada peça corresponde a uma LINHA do documento. Use ponto como separador decimal; converta "1.234,56" (pt-BR) para number.
- "secao" é o agrupamento/bloco da peça quando existir; senão null.
- "tipo" é o nome do produto/peça (ex.: Viga, Pilar, Laje, Painel…).
- orcamentoReais/orcamentoM3: extraia SOMENTE se o valor estiver EXPLÍCITO no documento. Contratos costumam ter o valor — extraia. Listas de peças normalmente NÃO têm orçamento — use null. Nunca invente nem estime.
- Sempre tente extrair "nome" da obra e "dataInicio" quando aparecerem.
- Se um campo não estiver no documento, use null (ou [] para pecas). Nunca invente valores.`

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && isFinite(v)) return v
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/\./g, '').replace(',', '.'))
    return isFinite(n) ? n : null
  }
  return null
}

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

    let conteudo: Conteudo
    try {
      conteudo = await extrairConteudo(file as File)
    } catch (e) {
      console.error('[extrair conteudo]', e)
      return NextResponse.json(
        { error: 'Não foi possível ler o arquivo. Formatos: Excel/CSV, PDF ou texto puro.' },
        { status: 422 }
      )
    }

    const temPecasDet = !!conteudo.pecasDeterministicas?.length
    if (!conteudo.textoParaIA.trim() && !temPecasDet) {
      return NextResponse.json(
        { error: 'O arquivo não contém conteúdo extraível (PDF escaneado/imagem não é suportado).' },
        { status: 422 }
      )
    }

    // Metadados (nome/datas/orçamento/categoria) + peças quando não há parse
    // determinístico. Em planilhas, as peças vêm do parse e a IA é só metadados.
    let metadados: Record<string, unknown> = {}
    const texto = conteudo.textoParaIA.slice(0, MAX_CHARS)
    if (texto.trim()) {
      try {
        const completion = await groq.chat.completions.create({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: `Documento:\n\n${texto}` },
          ],
          temperature: 0.1,
          max_tokens: temPecasDet ? 600 : 2500,
          response_format: { type: 'json_object' },
        })
        const raw = completion.choices[0]?.message?.content ?? '{}'
        try {
          metadados = JSON.parse(raw)
        } catch {
          if (!temPecasDet) {
            return NextResponse.json({ error: 'A IA não retornou um JSON válido.' }, { status: 502 })
          }
        }
      } catch (err) {
        const status = (err as { status?: number })?.status
        const code = (err as { error?: { error?: { code?: string } } })?.error?.error?.code
        const rateLimited = status === 429 || code === 'rate_limit_exceeded'
        // Em planilha, as peças já vieram do parse → segue sem metadados da IA.
        if (!temPecasDet) {
          console.error('[extrair IA]', err)
          if (rateLimited) {
            return NextResponse.json(
              { error: 'Limite de uso da IA (Groq) atingido. Aguarde alguns segundos e tente novamente.' },
              { status: 429 }
            )
          }
          return NextResponse.json({ error: 'Erro ao analisar o arquivo com a IA.' }, { status: 500 })
        }
        console.warn('[extrair IA] metadados ignorados (planilha segue por parse):', code ?? status ?? err)
      }
    }

    // Peças: parse determinístico (planilha) tem prioridade; senão, as da IA.
    let pecas: Peca[]
    if (temPecasDet) {
      pecas = conteudo.pecasDeterministicas!
    } else {
      const pecasRaw = Array.isArray(metadados.pecas) ? metadados.pecas : []
      pecas = pecasRaw.map((p) => {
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
    }

    const categoria = CATEGORIAS.includes(String(metadados.categoria))
      ? String(metadados.categoria)
      : 'outro'

    return NextResponse.json({
      categoria,
      nome: (metadados.nome ? String(metadados.nome) : '') || conteudo.nomeDetectado,
      dataInicio: metadados.dataInicio ? String(metadados.dataInicio) : '',
      dataFimPrevista: metadados.dataFimPrevista ? String(metadados.dataFimPrevista) : '',
      orcamentoM3: num(metadados.orcamentoM3),
      orcamentoReais: num(metadados.orcamentoReais),
      pecas,
      // Contagem do que foi enviado para análise (páginas do PDF / linhas da planilha)
      documento: { tipo: conteudo.tipo, total: conteudo.total, unidade: conteudo.unidade },
    })
  } catch (err) {
    console.error('[POST /api/ai/extrair]', err)
    return NextResponse.json({ error: 'Erro ao analisar o arquivo com a IA.' }, { status: 500 })
  }
}
