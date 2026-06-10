import { addDays, differenceInDays, isWeekend } from 'date-fns'
import type { PecaFormData, EtapaKey, Viabilidade } from '@/types'

const TAXAS_PADRAO: Record<EtapaKey, number> = {
  projeto: 0,
  corte: 50,
  armacao: 30,
  forma: 35,
  concretagem: 15,
  acabamento: 40,
  expedicao: 60,
  montagem: 20,
}

const PROJETO_DIAS_BASE = 5
const PROJETO_DIAS_POR_100M3 = 0.8

const MIN_AMOSTRA_PRODUTO = 8
const MIN_AMOSTRA_GERAL = 20
const MIN_AMOSTRA_DIMENSAO = 3
const MIN_AMOSTRA_OBRA = 3
const MAX_DIAS_VALIDO = 400

const PLANNIX_CAMPOS: Record<EtapaKey, [string, string]> = {
  projeto: ['data_Projeto', 'data_CorteDobra'],
  corte: ['data_CorteDobra', 'data_Armacao'],
  armacao: ['data_Armacao', 'data_Forma'],
  forma: ['data_Forma', 'data_Concretagem'],
  concretagem: ['data_Concretagem', 'data_Acabamento'],
  acabamento: ['data_Acabamento', 'data_Expedicao'],
  expedicao: ['data_Expedicao', 'dataMontada'],
  montagem: ['data_programacao_montagem', 'dataMontada'],
}

const PLANNIX_DATA_ETAPA: Record<EtapaKey, string> = {
  projeto: 'data_Projeto',
  corte: 'data_CorteDobra',
  armacao: 'data_Armacao',
  forma: 'data_Forma',
  concretagem: 'data_Concretagem',
  acabamento: 'data_Acabamento',
  expedicao: 'data_Expedicao',
  montagem: 'dataMontada',
}

export interface EtapaForecast {
  etapa: string
  etapaLabel: string
  dataInicio: Date
  dataFim: Date
  diasEstimados: number
  taxaUtilizada: number
  observacoes?: string
}

export interface PlannixAnalise {
  temposPorDimensao: Record<string, Partial<Record<EtapaKey, number>>>
  temposPorProduto: Record<string, Partial<Record<EtapaKey, number>>>
  temposGerais: Partial<Record<EtapaKey, number>>
  vazaoPorEtapa: Partial<Record<EtapaKey, number>>
  offsetPorEtapa: Partial<Record<EtapaKey, number>>
  totalPecasAnalisadas: number
}

function chaveDimensao(comprimento: number, largura: number): string {
  return `${comprimento.toFixed(2)}x${largura.toFixed(2)}`
}

function addWorkDays(date: Date, days: number): Date {
  let result = new Date(date)
  let added = 0
  while (added < days) {
    result = addDays(result, 1)
    if (!isWeekend(result)) added++
  }
  return result
}

function normalizarProduto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim()
}

function parsePlannixDate(v: unknown): Date | null {
  if (typeof v !== 'string') return null
  const m = v.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (!m) return null
  return new Date(+m[3], +m[2] - 1, +m[1])
}

function mediaAparada(valores: number[]): number {
  const ordenado = [...valores].sort((a, b) => a - b)
  const corte = Math.floor(ordenado.length * 0.1)
  const meio = corte > 0 ? ordenado.slice(corte, -corte) : ordenado
  const base = meio.length > 0 ? meio : ordenado
  return base.reduce((s, v) => s + v, 0) / base.length
}

export function analisarPlannix(plannixData: unknown): PlannixAnalise | null {
  if (!Array.isArray(plannixData) || plannixData.length === 0) return null

  const pecas = plannixData as Record<string, unknown>[]
  const etapas = Object.keys(PLANNIX_CAMPOS) as EtapaKey[]

  const porDimensao: Record<string, Partial<Record<EtapaKey, number[]>>> = {}
  const porProduto: Record<string, Partial<Record<EtapaKey, number[]>>> = {}
  const geral: Partial<Record<EtapaKey, number[]>> = {}
  const obrasAcc: Record<string, Partial<Record<EtapaKey, { min: number; max: number; n: number }>>> = {}

  const numPlx = (v: unknown): number | null => {
    if (typeof v === 'number') return isFinite(v) ? v : null
    if (typeof v === 'string') {
      const n = parseFloat(v.replace(',', '.'))
      return isFinite(n) ? n : null
    }
    return null
  }

  for (const peca of pecas) {
    const produto = normalizarProduto(String(peca.produto ?? peca.grupo ?? ''))
    const comp = numPlx(peca.comprimento)
    const larg = numPlx(peca.largura)
    const dimKey = comp != null && larg != null ? chaveDimensao(comp, larg) : null

    for (const etapa of etapas) {
      const [campoIni, campoFim] = PLANNIX_CAMPOS[etapa]
      const ini = parsePlannixDate(peca[campoIni])
      const fim = parsePlannixDate(peca[campoFim])
      if (!ini || !fim) continue
      const dias = (fim.getTime() - ini.getTime()) / 86_400_000
      if (dias <= 0 || dias > MAX_DIAS_VALIDO) continue

      ;(geral[etapa] ??= []).push(dias)
      if (produto) {
        const p = (porProduto[produto] ??= {})
        ;(p[etapa] ??= []).push(dias)
      }
      if (dimKey) {
        const d = (porDimensao[dimKey] ??= {})
        ;(d[etapa] ??= []).push(dias)
      }
    }

    const obra = normalizarProduto(String(peca.nomeObra ?? ''))
    if (obra) {
      const acc = (obrasAcc[obra] ??= {})
      for (const etapa of etapas) {
        const d = parsePlannixDate(peca[PLANNIX_DATA_ETAPA[etapa]])
        if (!d) continue
        const t = d.getTime()
        const cur = acc[etapa]
        if (cur) {
          cur.min = Math.min(cur.min, t)
          cur.max = Math.max(cur.max, t)
          cur.n++
        } else {
          acc[etapa] = { min: t, max: t, n: 1 }
        }
      }
    }
  }

  // Vazão/offset por etapa a partir de todas as peças já finalizadas (inclui
  // obras em andamento), ponderado pela quantidade de peças de cada obra.
  const rateAcc: Partial<Record<EtapaKey, { soma: number; peso: number }>> = {}
  const offsetAcc: Partial<Record<EtapaKey, { soma: number; peso: number }>> = {}
  for (const etapaMap of Object.values(obrasAcc)) {
    let obraStart = Infinity
    for (const etapa of etapas) {
      const a = etapaMap[etapa]
      if (a && a.n >= MIN_AMOSTRA_OBRA) obraStart = Math.min(obraStart, a.min)
    }
    if (!isFinite(obraStart)) continue
    for (const etapa of etapas) {
      const a = etapaMap[etapa]
      if (!a || a.n < MIN_AMOSTRA_OBRA) continue
      const spanDias = Math.max(1, (a.max - a.min) / 86_400_000)
      const rate = a.n / spanDias
      const offset = (a.min - obraStart) / 86_400_000
      const r = (rateAcc[etapa] ??= { soma: 0, peso: 0 })
      r.soma += rate * a.n
      r.peso += a.n
      const o = (offsetAcc[etapa] ??= { soma: 0, peso: 0 })
      o.soma += offset * a.n
      o.peso += a.n
    }
  }
  const vazaoPorEtapa: Partial<Record<EtapaKey, number>> = {}
  const offsetPorEtapa: Partial<Record<EtapaKey, number>> = {}
  for (const etapa of etapas) {
    const r = rateAcc[etapa]
    const o = offsetAcc[etapa]
    if (r && r.peso > 0) vazaoPorEtapa[etapa] = r.soma / r.peso
    if (o && o.peso > 0) offsetPorEtapa[etapa] = o.soma / o.peso
  }

  const temposPorDimensao: Record<string, Partial<Record<EtapaKey, number>>> = {}
  for (const [dim, etapaMap] of Object.entries(porDimensao)) {
    const out: Partial<Record<EtapaKey, number>> = {}
    for (const etapa of etapas) {
      const vals = etapaMap[etapa]
      if (vals && vals.length >= MIN_AMOSTRA_DIMENSAO) out[etapa] = mediaAparada(vals)
    }
    if (Object.keys(out).length > 0) temposPorDimensao[dim] = out
  }

  const temposGerais: Partial<Record<EtapaKey, number>> = {}
  for (const etapa of etapas) {
    const vals = geral[etapa]
    if (vals && vals.length >= MIN_AMOSTRA_GERAL) {
      temposGerais[etapa] = mediaAparada(vals)
    }
  }

  const temposPorProduto: Record<string, Partial<Record<EtapaKey, number>>> = {}
  for (const [produto, etapaMap] of Object.entries(porProduto)) {
    const out: Partial<Record<EtapaKey, number>> = {}
    for (const etapa of etapas) {
      const vals = etapaMap[etapa]
      if (vals && vals.length >= MIN_AMOSTRA_PRODUTO) {
        out[etapa] = mediaAparada(vals)
      }
    }
    if (Object.keys(out).length > 0) temposPorProduto[produto] = out
  }

  return {
    temposPorDimensao,
    temposPorProduto,
    temposGerais,
    vazaoPorEtapa,
    offsetPorEtapa,
    totalPecasAnalisadas: pecas.length,
  }
}

function diasPlannixEtapa(
  etapa: EtapaKey,
  pecas: PecaFormData[],
  plx: PlannixAnalise
): number | null {
  let somaPeso = 0
  let somaDias = 0
  for (const p of pecas) {
    const dimKey = chaveDimensao(p.comprimento, p.largura)
    const dias =
      plx.temposPorDimensao[dimKey]?.[etapa] ??
      plx.temposPorProduto[normalizarProduto(p.tipo)]?.[etapa] ??
      plx.temposGerais[etapa]
    if (dias == null) continue
    somaPeso += p.quantidade
    somaDias += dias * p.quantidade
  }
  if (somaPeso > 0) return somaDias / somaPeso
  return plx.temposGerais[etapa] ?? null
}

interface EtapaDef {
  key: EtapaKey
  label: string
  unidade: 'pecas' | 'm3'
}

const ORDEM_ETAPAS: EtapaDef[] = [
  { key: 'projeto', label: 'Projeto', unidade: 'm3' },
  { key: 'corte', label: 'Corte', unidade: 'pecas' },
  { key: 'armacao', label: 'Armação', unidade: 'pecas' },
  { key: 'forma', label: 'Forma', unidade: 'pecas' },
  { key: 'concretagem', label: 'Concretagem', unidade: 'm3' },
  { key: 'acabamento', label: 'Acabamento', unidade: 'pecas' },
  { key: 'expedicao', label: 'Expedição', unidade: 'pecas' },
  { key: 'montagem', label: 'Montagem', unidade: 'pecas' },
]

// Finish-to-Finish: roda em paralelo, mas não termina antes da etapa indicada.
const FF_ANTERIOR: Partial<Record<EtapaKey, EtapaKey>> = {
  armacao: 'corte',
  forma: 'armacao',
  acabamento: 'concretagem',
}

// Finish-to-Start: só começa quando a etapa indicada termina.
const FS_ANTERIOR: Partial<Record<EtapaKey, EtapaKey>> = {
  concretagem: 'forma',
  expedicao: 'acabamento',
  montagem: 'acabamento',
}

// Expedição e montagem começam juntas; a montagem não pode terminar antes da
// expedição (a peça precisa ser expedida antes de montada).
function alinharExpedicaoMontagem(forecasts: EtapaForecast[]) {
  const exp = forecasts.find((f) => f.etapa === 'expedicao')
  const mon = forecasts.find((f) => f.etapa === 'montagem')
  if (!exp || !mon) return
  const ini = exp.dataInicio < mon.dataInicio ? exp.dataInicio : mon.dataInicio
  for (const f of [exp, mon]) {
    f.dataInicio = new Date(ini)
    f.diasEstimados = Math.max(1, differenceInDays(f.dataFim, f.dataInicio))
    f.observacoes = `${f.observacoes ?? ''} · inicia junto com ${f === exp ? 'a montagem' : 'a expedição'}`.replace(/^ · /, '')
  }
  if (mon.dataFim < exp.dataFim) {
    mon.dataFim = new Date(exp.dataFim)
    mon.diasEstimados = Math.max(1, differenceInDays(mon.dataFim, mon.dataInicio))
    mon.observacoes += ' · não termina antes da expedição'
  }
}

export function calcularPrevisao(
  dataInicio: Date,
  orcamentoM3: number,
  pecas: PecaFormData[],
  opts?: {
    plannix?: PlannixAnalise | null
    taxasHistoricas?: Partial<Record<EtapaKey, number>>
  }
): EtapaForecast[] {
  const plx = opts?.plannix ?? null
  const taxas: Record<EtapaKey, number> = {
    ...TAXAS_PADRAO,
    ...opts?.taxasHistoricas,
  }

  const totalPecas = pecas.reduce((s, p) => s + p.quantidade, 0)
  const volumePecas = pecas.reduce((s, p) => s + (p.volume ?? 0) * p.quantidade, 0)
  const volumeM3 = volumePecas > 0 ? volumePecas : orcamentoM3
  const forecasts: EtapaForecast[] = []
  const inicio = new Date(dataInicio)
  const fimPorEtapa: Partial<Record<EtapaKey, Date>> = {}

  // Modelo preferido: vazão histórica do Plannix (peças/dia por etapa, com
  // offset de início), escalada pela quantidade de peças da obra nova.
  const temVazao =
    !!plx && ORDEM_ETAPAS.every((d) => (plx.vazaoPorEtapa[d.key] ?? 0) > 0)
  if (temVazao) {
    for (const def of ORDEM_ETAPAS) {
      const vazao = plx!.vazaoPorEtapa[def.key]!
      const offset = Math.round(plx!.offsetPorEtapa[def.key] ?? 0)
      const diasCorridos = Math.max(1, Math.ceil(totalPecas / vazao))
      const ini = addDays(inicio, offset)
      const fim = addDays(ini, diasCorridos)
      fimPorEtapa[def.key] = fim
      forecasts.push({
        etapa: def.key,
        etapaLabel: def.label,
        dataInicio: ini,
        dataFim: fim,
        diasEstimados: Math.max(1, differenceInDays(fim, ini)),
        taxaUtilizada: vazao,
        observacoes:
          `Vazão histórica Plannix: ${vazao.toFixed(1)} peças/dia · ` +
          `${totalPecas} peças ÷ ${vazao.toFixed(1)} = ${diasCorridos}d corridos · início +${offset}d`,
      })
    }
    alinharExpedicaoMontagem(forecasts)
    return forecasts
  }

  for (const def of ORDEM_ETAPAS) {
    let diasVolume: number
    let taxaUtilizada = 0
    let descVolume: string
    if (def.key === 'projeto') {
      diasVolume = Math.max(
        PROJETO_DIAS_BASE,
        Math.ceil(PROJETO_DIAS_BASE + (volumeM3 / 100) * PROJETO_DIAS_POR_100M3)
      )
      descVolume = `${PROJETO_DIAS_BASE}d + ${((volumeM3 / 100) * PROJETO_DIAS_POR_100M3).toFixed(1)}d/m³`
    } else {
      const taxa = taxas[def.key]
      const quantidade = def.unidade === 'm3' ? volumeM3 : totalPecas
      diasVolume = Math.max(1, quantidade / taxa)
      taxaUtilizada = taxa
      const unid = def.unidade === 'm3' ? 'm³' : 'peças'
      const unidDia = def.unidade === 'm3' ? 'm³/dia' : 'peças/dia'
      descVolume = `${quantidade.toFixed(0)} ${unid} ÷ ${taxa} ${unidDia} = ${Math.ceil(diasVolume)}d`
    }

    // O lead do Plannix inclui tempo de fila entre etapas — usado só como
    // referência na observação, nunca como piso da duração (inflaria a previsão).
    const leadCorridos = plx ? diasPlannixEtapa(def.key, pecas, plx) : null

    const dias = Math.max(1, Math.ceil(diasVolume))

    let dataInicioEtapa = inicio
    let iniciadaAposFS = false
    const fsAnt = FS_ANTERIOR[def.key]
    if (fsAnt) {
      const fimFs = fimPorEtapa[fsAnt]
      if (fimFs && fimFs > dataInicioEtapa) {
        dataInicioEtapa = fimFs
        iniciadaAposFS = true
      }
    }

    let dataFim = addWorkDays(dataInicioEtapa, dias)
    let esticadaPorFF = false
    const ffAnt = FF_ANTERIOR[def.key]
    if (ffAnt) {
      const fimFf = fimPorEtapa[ffAnt]
      if (fimFf && fimFf > dataFim) {
        dataFim = fimFf
        esticadaPorFF = true
      }
    }
    fimPorEtapa[def.key] = dataFim

    let observacoes = descVolume
    if (leadCorridos != null) {
      observacoes += ` · ref. Plannix: ${leadCorridos.toFixed(0)}d corridos (inclui fila)`
    }
    if (iniciadaAposFS) {
      observacoes += ` · inicia após o fim da etapa anterior (${fsAnt})`
    }
    if (esticadaPorFF) {
      observacoes += ` · alinhada ao fim da etapa anterior (${ffAnt})`
    }

    forecasts.push({
      etapa: def.key,
      etapaLabel: def.label,
      dataInicio: new Date(dataInicioEtapa),
      dataFim,
      diasEstimados: dias,
      taxaUtilizada,
      observacoes,
    })
  }

  alinharExpedicaoMontagem(forecasts)
  return forecasts
}

export function avaliarViabilidade(
  dataFimPrevista: Date,
  dataFimEstimada: Date
): { viabilidade: Viabilidade; percentualRisco: number } {
  const diff = differenceInDays(dataFimEstimada, dataFimPrevista)

  if (diff <= 0) return { viabilidade: 'viavel', percentualRisco: 0 }

  const totalDias = differenceInDays(dataFimPrevista, new Date())
  if (totalDias <= 0) return { viabilidade: 'inviavel', percentualRisco: 100 }

  const percentualRisco = Math.round((diff / totalDias) * 100)

  if (percentualRisco <= 15) return { viabilidade: 'risco', percentualRisco }
  return { viabilidade: 'inviavel', percentualRisco }
}

export function calcularTaxasDeAPI(
  plannixData: unknown,
  programacaoData: unknown,
  montagemData: unknown
): Partial<Record<EtapaKey, number>> {
  const taxas: Partial<Record<EtapaKey, number>> = {}

  try {
    const prog = programacaoData as Record<string, unknown> | null
    const itens = Array.isArray(programacaoData)
      ? (programacaoData as Record<string, unknown>[])
      : Array.isArray(prog?.pecas)
      ? (prog!.pecas as Record<string, unknown>[])
      : null

    if (itens) {
      const setorDia: Record<string, Record<string, number>> = {}
      for (const item of itens) {
        const setor = String(item.setor ?? item.etapa ?? '').toLowerCase()
        const data = String(item.data ?? '')
        if (!setor || !data) continue
        ;(setorDia[setor] ??= {})[data] = (setorDia[setor][data] ?? 0) + 1
      }
      for (const [setor, dias] of Object.entries(setorDia)) {
        const vals = Object.values(dias)
        const media = vals.reduce((a, b) => a + b, 0) / vals.length
        if (setor.includes('armacao') || setor.includes('armação')) taxas.armacao = media
        if (setor.includes('concretagem')) taxas.concretagem = media
        if (setor.includes('acabamento')) taxas.acabamento = media
        if (setor.includes('corte')) taxas.corte = media
        if (setor.includes('forma')) taxas.forma = media
      }
    }

    if (Array.isArray(montagemData)) {
      const rdos = montagemData as Record<string, unknown>[]
      const pecasPorDia: number[] = []
      for (const rdo of rdos) {
        const qtd =
          (rdo.total_pecas_montadas as number) ||
          (rdo.pecasMontadas as number) ||
          (rdo.quantidade as number) ||
          (rdo.qtd as number) ||
          0
        if (qtd > 0) pecasPorDia.push(qtd)
      }
      if (pecasPorDia.length > 0) {
        taxas.montagem = Math.round(
          pecasPorDia.reduce((a, b) => a + b, 0) / pecasPorDia.length
        )
      }
    }
  } catch {
    // mantém defaults
  }

  return taxas
}
