import { parseISO, differenceInDays } from 'date-fns'
import {
  calcularPrevisao,
  avaliarViabilidade,
  calcularTaxasDeAPI,
  analisarPlannix,
  type EtapaForecast,
} from '@/lib/previsao-engine'
import { fetchAllExternalData } from '@/lib/api-clients'
import type { EtapaKey, PecaFormData, Viabilidade } from '@/types'

export interface PrevisaoInput {
  dataInicio: string
  dataFimPrevista: string
  orcamentoM3: number
  pecas: PecaFormData[]
}

export interface PrevisaoCalculada {
  etapas: EtapaForecast[]
  dataFimEstimada: Date
  viabilidade: Viabilidade
  percentualRisco: number
  totalPecas: number
  diasEstimados: number
  diasRestantes: number
  taxasUsadas: Partial<Record<EtapaKey, number>>
  fontesDados: { plannix: boolean; programacao: boolean; montagem: boolean }
}

// Busca as APIs externas e calcula o cronograma + viabilidade.
// Compartilhado pela criação (POST /api/previsao) e edição (PUT /api/obras/:id)
// para que ambos recalculem as previsões da mesma forma.
export async function calcularPrevisaoCompleta(
  input: PrevisaoInput
): Promise<PrevisaoCalculada> {
  const { dataInicio, dataFimPrevista, orcamentoM3, pecas } = input

  const extData = await fetchAllExternalData()
  // Plannix = fonte primária (tempo real por tipo de produto)
  const plannix = analisarPlannix(extData.plannix)
  // Programação/Montagem = fallback de taxas por etapa
  const taxasHistoricas = calcularTaxasDeAPI(
    extData.plannix,
    extData.programacao,
    extData.montagem
  )

  const dtInicio = parseISO(dataInicio)
  const dtFimPrevista = parseISO(dataFimPrevista)

  const etapas = calcularPrevisao(dtInicio, orcamentoM3, pecas, {
    plannix,
    taxasHistoricas,
  })

  // Com etapas em paralelo, o fim da obra é a etapa que termina por último
  const dataFimEstimada = etapas.reduce(
    (max, e) => (e.dataFim > max ? e.dataFim : max),
    etapas[0].dataFim
  )
  const { viabilidade, percentualRisco } = avaliarViabilidade(
    dtFimPrevista,
    dataFimEstimada
  )

  const totalPecas = pecas.reduce((s, p) => s + p.quantidade, 0)
  const diasEstimados = differenceInDays(dataFimEstimada, dtInicio)
  const diasRestantes = differenceInDays(dtFimPrevista, dataFimEstimada)

  return {
    etapas,
    dataFimEstimada,
    viabilidade,
    percentualRisco,
    totalPecas,
    diasEstimados,
    diasRestantes,
    taxasUsadas: taxasHistoricas,
    fontesDados: {
      plannix: extData.plannix !== null,
      programacao: extData.programacao !== null,
      montagem: extData.montagem !== null,
    },
  }
}
