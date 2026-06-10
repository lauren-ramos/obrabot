import { addDays, differenceInCalendarDays, parseISO } from 'date-fns'
import type { PrevisaoResult, Viabilidade } from '@/types'

export type Cenario = 'otimista' | 'realista' | 'conservador'

export interface CenarioDef {
  key: Cenario
  label: string
  fator: number
  descricao: string
}

export const CENARIOS: CenarioDef[] = [
  { key: 'otimista', label: 'Otimista', fator: 0.65, descricao: 'ritmo das obras mais rápidas' },
  { key: 'realista', label: 'Realista', fator: 1, descricao: 'ritmo médio histórico da fábrica' },
  { key: 'conservador', label: 'Conservador', fator: 1.35, descricao: 'margem p/ filas e imprevistos' },
]

function avaliar(prazoISO: string | null, fimISO: string): {
  viabilidade: Viabilidade | null
  percentualRisco: number
  diasRestantes: number | null
} {
  if (!prazoISO) return { viabilidade: null, percentualRisco: 0, diasRestantes: null }
  const prazo = parseISO(prazoISO)
  const fim = parseISO(fimISO)
  const diasRestantes = differenceInCalendarDays(prazo, fim)
  if (diasRestantes >= 0) return { viabilidade: 'viavel', percentualRisco: 0, diasRestantes }
  const atraso = -diasRestantes
  const total = differenceInCalendarDays(prazo, new Date())
  if (total <= 0) return { viabilidade: 'inviavel', percentualRisco: 100, diasRestantes }
  const percentualRisco = Math.round((atraso / total) * 100)
  return {
    viabilidade: percentualRisco <= 15 ? 'risco' : 'inviavel',
    percentualRisco,
    diasRestantes,
  }
}

// Deriva um cenário escalando offsets e durações do cronograma realista pelo
// fator. Roda no cliente para funcionar também nas obras já salvas no banco.
export function aplicarCenario(resultado: PrevisaoResult, cenario: Cenario): PrevisaoResult {
  const def = CENARIOS.find((c) => c.key === cenario)!
  if (def.fator === 1) return resultado

  const inicioObra = parseISO(resultado.obra.dataInicio)
  const previsoes = resultado.previsoes.map((p) => {
    const ini0 = parseISO(p.dataInicio)
    const fim0 = parseISO(p.dataFim)
    const offset = differenceInCalendarDays(ini0, inicioObra)
    const dur = Math.max(1, differenceInCalendarDays(fim0, ini0))
    const ini = addDays(inicioObra, Math.max(0, Math.round(offset * def.fator)))
    const fim = addDays(ini, Math.max(1, Math.round(dur * def.fator)))
    return {
      ...p,
      dataInicio: ini.toISOString(),
      dataFim: fim.toISOString(),
      diasEstimados: Math.max(1, differenceInCalendarDays(fim, ini)),
    }
  })

  const dataFimEstimada = previsoes.reduce(
    (max, p) => (p.dataFim > max ? p.dataFim : max),
    previsoes[0]?.dataFim ?? resultado.dataFimEstimada
  )
  const { viabilidade, percentualRisco, diasRestantes } = avaliar(
    resultado.obra.dataFimPrevista,
    dataFimEstimada
  )
  const diasEstimados = Math.max(
    1,
    differenceInCalendarDays(parseISO(dataFimEstimada), inicioObra)
  )

  return {
    ...resultado,
    previsoes,
    dataFimEstimada,
    viabilidade,
    percentualRisco,
    diasRestantes,
    diasEstimados,
  }
}
