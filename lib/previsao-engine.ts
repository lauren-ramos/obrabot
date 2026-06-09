import { addDays, differenceInDays, isWeekend } from 'date-fns'
import type { PecaFormData, EtapaKey, Viabilidade } from '@/types'

// Taxas padrão (unidades por dia útil) baseadas em médias do setor de pré-moldados.
// Usadas apenas como fallback quando a Plannix não tem amostra suficiente.
const TAXAS_PADRAO: Record<EtapaKey, number> = {
  projeto: 0,      // calculado por m³
  corte: 50,       // peças/dia
  armacao: 30,     // peças/dia
  forma: 35,       // peças/dia
  concretagem: 15, // m³/dia
  acabamento: 40,  // peças/dia
  expedicao: 60,   // peças/dia
  montagem: 20,    // peças/dia
}

const PROJETO_DIAS_BASE = 5
const PROJETO_DIAS_POR_100M3 = 0.8

// Amostra mínima de peças para confiar numa média da Plannix
const MIN_AMOSTRA_PRODUTO = 8
const MIN_AMOSTRA_GERAL = 20
// Descarta diferenças de datas absurdas (erro de digitação / peça travada)
const MAX_DIAS_VALIDO = 400

// Para cada etapa, o par de timestamps da Plannix cuja diferença representa
// a duração real daquela etapa (data de início → data de início da próxima).
// projeto: data_Projeto → data_CorteDobra é o intervalo entre o início do
// projeto e o início da produção (a "semana" pedida, agora medida do histórico).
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

export interface EtapaForecast {
  etapa: string
  etapaLabel: string
  dataInicio: Date
  dataFim: Date
  diasEstimados: number
  taxaUtilizada: number
  observacoes?: string
}

// Médias de duração (em dias corridos) extraídas da Plannix.
export interface PlannixAnalise {
  // produto normalizado → etapa → média de dias corridos
  temposPorProduto: Record<string, Partial<Record<EtapaKey, number>>>
  // média geral por etapa (fallback quando o produto não tem amostra)
  temposGerais: Partial<Record<EtapaKey, number>>
  totalPecasAnalisadas: number
}

// Avança N dias úteis ignorando fins de semana (usado no fallback por taxa)
function addWorkDays(date: Date, days: number): Date {
  let result = new Date(date)
  let added = 0
  while (added < days) {
    result = addDays(result, 1)
    if (!isWeekend(result)) added++
  }
  return result
}

// Normaliza o tipo de peça / produto para casar formulário ↔ Plannix
// ("Contenção" → "CONTENCAO", "Viga Calha " → "VIGA CALHA")
function normalizarProduto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim()
}

// Converte "12/05/2025 13:24:00" → Date (ignora a hora). Retorna null se inválido.
function parsePlannixDate(v: unknown): Date | null {
  if (typeof v !== 'string') return null
  const m = v.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (!m) return null
  return new Date(+m[3], +m[2] - 1, +m[1])
}

// Média aparada (descarta 10% das pontas) para reduzir o impacto de outliers
function mediaAparada(valores: number[]): number {
  const ordenado = [...valores].sort((a, b) => a - b)
  const corte = Math.floor(ordenado.length * 0.1)
  const meio = corte > 0 ? ordenado.slice(corte, -corte) : ordenado
  const base = meio.length > 0 ? meio : ordenado
  return base.reduce((s, v) => s + v, 0) / base.length
}

// Lê o retorno da Plannix (array de peças) e calcula a média de dias de cada
// etapa, por tipo de produto, a partir dos timestamps reais.
export function analisarPlannix(plannixData: unknown): PlannixAnalise | null {
  if (!Array.isArray(plannixData) || plannixData.length === 0) return null

  const pecas = plannixData as Record<string, unknown>[]
  const etapas = Object.keys(PLANNIX_CAMPOS) as EtapaKey[]

  // produto → etapa → lista de durações | e o agregado geral por etapa
  const porProduto: Record<string, Partial<Record<EtapaKey, number[]>>> = {}
  const geral: Partial<Record<EtapaKey, number[]>> = {}

  for (const peca of pecas) {
    const produto = normalizarProduto(String(peca.produto ?? peca.grupo ?? ''))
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
    }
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
    temposPorProduto,
    temposGerais,
    totalPecasAnalisadas: pecas.length,
  }
}

// Duração (dias corridos) de uma etapa para o mix de peças da obra:
// média das durações por produto da Plannix, ponderada pela quantidade.
// Retorna null se não houver dado da Plannix para a etapa.
function diasPlannixEtapa(
  etapa: EtapaKey,
  pecas: PecaFormData[],
  plx: PlannixAnalise
): number | null {
  let somaPeso = 0
  let somaDias = 0
  for (const p of pecas) {
    const key = normalizarProduto(p.tipo)
    const dias = plx.temposPorProduto[key]?.[etapa] ?? plx.temposGerais[etapa]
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

// Etapas em ordem topológica (uma dependência sempre aparece antes de quem depende dela)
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

// PRODUÇÃO (Finish-to-Finish): as etapas começam juntas, no início da obra
// (produção liberada durante o projeto), rodam em paralelo, mas NENHUMA pode
// terminar antes da etapa de produção anterior — corte → armação → forma e,
// depois da concretagem, o acabamento. O mapa diz "qual etapa eu não posso
// terminar antes". O acabamento roda em paralelo (não em série) para o
// cronograma bater com o histórico real de fabricação.
const FF_ANTERIOR: Partial<Record<EtapaKey, EtapaKey>> = {
  armacao: 'corte',
  forma: 'armacao',
  acabamento: 'concretagem',
}

// PÓS-PRODUÇÃO (Finish-to-Start): só COMEÇAM depois que a etapa anterior termina.
// Concretagem é física: só dá para concretar depois que a fôrma está pronta —
// logo começa quando a forma termina. Expedição e montagem vêm na sequência.
const FS_ANTERIOR: Partial<Record<EtapaKey, EtapaKey>> = {
  concretagem: 'forma',
  expedicao: 'acabamento',
  montagem: 'expedicao',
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
  // Volume total a partir do volume teórico por peça (×quantidade). Quando há
  // esse dado, ele dirige as etapas em m³ (projeto/concretagem) no lugar do
  // orçamento global; senão, cai de volta no orçamento em m³ da obra.
  const volumePecas = pecas.reduce((s, p) => s + (p.volume ?? 0) * p.quantidade, 0)
  const volumeM3 = volumePecas > 0 ? volumePecas : orcamentoM3
  const forecasts: EtapaForecast[] = []
  const inicio = new Date(dataInicio) // início do projeto = início da obra
  // Fim de cada etapa já calculada, para resolver as dependências
  const fimPorEtapa: Partial<Record<EtapaKey, Date>> = {}

  for (const def of ORDEM_ETAPAS) {
    // 1) Termo por VOLUME (dias úteis): faz o prazo escalar com a quantidade da obra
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

    // 2) Termo por LEAD-TIME real da Plannix (média por tipo de produto).
    // Vem em dias corridos → converte p/ dias úteis (×5/7) e serve de PISO:
    // mesmo uma obra pequena não fica abaixo do tempo de processo histórico.
    const leadCorridos = plx ? diasPlannixEtapa(def.key, pecas, plx) : null
    const leadUteis = leadCorridos != null ? (leadCorridos * 5) / 7 : null

    // Duração final = maior entre volume e lead-time histórico
    const diasFloat = leadUteis != null ? Math.max(diasVolume, leadUteis) : diasVolume
    const dias = Math.max(1, Math.ceil(diasFloat))

    // Início: produção começa no início da obra (paralelo). Pós-produção
    // (expedição/montagem) só começa quando a etapa anterior termina.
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

    // Fim natural = início + duração. Mas na produção (Finish-to-Finish) a etapa
    // não pode terminar antes da anterior → empurra o fim para frente se preciso.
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

    let observacoes =
      leadUteis != null
        ? `Plannix ${leadCorridos!.toFixed(0)}d corridos (${Math.round(leadUteis)}d úteis) vs volume ${Math.ceil(diasVolume)}d → ${dias}d`
        : descVolume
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
    // Programação de fábrica → taxas de produção.
    // O endpoint retorna { total, pecas: [...] }; aceita também array direto.
    const prog = programacaoData as Record<string, unknown> | null
    const itens = Array.isArray(programacaoData)
      ? (programacaoData as Record<string, unknown>[])
      : Array.isArray(prog?.pecas)
      ? (prog!.pecas as Record<string, unknown>[])
      : null

    if (itens) {
      // Conta peças por setor/dia para estimar throughput (peças/dia)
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

    // Montagem RDOs → taxa de montagem (peças montadas por dia)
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
    // Se falhar, usa defaults
  }

  return taxas
}
