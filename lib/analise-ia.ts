import Groq from 'groq-sdk'
import { differenceInCalendarDays } from 'date-fns'
import { formatDateShort, formatCurrency, formatM3, getViabilidadeLabel } from '@/lib/utils'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export interface AnaliseInput {
  nome: string
  dataInicio: Date | string
  dataFimPrevista: Date | string | null
  dataFimEstimada: Date | string
  viabilidade: string | null
  totalPecas: number
  totalM3: number
  orcamentoReais: number
  diasEstimados: number
  diasRestantes: number | null
  previsoes: { etapaLabel: string; diasEstimados: number; dataInicio: Date | string; dataFim: Date | string; taxaUtilizada: number }[]
  pecas: { tipo: string; quantidade: number; comprimento: number; largura: number }[]
}

export function groqConfigurada(): boolean {
  const k = process.env.GROQ_API_KEY
  return Boolean(k && k !== 'sua_chave_aqui')
}

// Gera o texto de análise via Groq. Lança erro (com .status) em caso de falha.
export async function gerarAnaliseIA(input: AnaliseInput): Promise<string> {
  const etapasTexto = input.previsoes
    .map(
      (e) =>
        `• ${e.etapaLabel}: ${e.diasEstimados}d (${formatDateShort(e.dataInicio)} → ${formatDateShort(e.dataFim)})${e.taxaUtilizada > 0 ? `, taxa ${e.taxaUtilizada} un/dia` : ''}`
    )
    .join('\n')

  const prompt = `Você é um especialista sênior em obras de pré-moldados de concreto. Analise os dados desta obra e forneça uma análise técnica concisa em português brasileiro.

DADOS DA OBRA:
- Nome: ${input.nome}
- Início: ${formatDateShort(input.dataInicio)}
- Prazo contratual: ${input.dataFimPrevista ? formatDateShort(input.dataFimPrevista) : 'não definido'}
- Fim estimado pelo sistema: ${formatDateShort(input.dataFimEstimada)}
- Viabilidade: ${input.viabilidade ? getViabilidadeLabel(input.viabilidade) : 'sem avaliação (obra sem prazo final definido)'}
- Total de peças: ${input.totalPecas}
- Volume: ${formatM3(input.totalM3)}
- Orçamento: ${formatCurrency(input.orcamentoReais)}
- Dias totais estimados: ${input.diasEstimados}d${
    input.dataFimPrevista && input.diasRestantes != null
      ? `\n- Diferença prazo/estimativa: ${input.diasRestantes >= 0 ? `${input.diasRestantes}d de folga` : `${Math.abs(input.diasRestantes)}d de atraso`}`
      : ''
  }

CRONOGRAMA POR ETAPA:
${etapasTexto}

PEÇAS (${input.pecas.length} tipos no total; mostrando os ${Math.min(30, input.pecas.length)} com maior quantidade):
${[...input.pecas]
  .sort((a, b) => b.quantidade - a.quantidade)
  .slice(0, 30)
  .map((p) => `• ${p.tipo}: ${p.quantidade}un (${p.comprimento}m × ${p.largura}m)`)
  .join('\n')}

Forneça em formato de tópicos curtos (máx 180 palavras total):
**Análise de Viabilidade:** (1-2 frases)
**Gargalo Principal:** (identifique a etapa crítica e por quê)
**Recomendações:** (2-3 ações concretas para otimizar)
**Alerta:** (se houver algum risco específico importante, caso contrário omita)`

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 450,
    temperature: 0.4,
  })

  return completion.choices[0]?.message?.content ?? 'Análise indisponível.'
}

export interface AnaliseConclusaoInput {
  nome: string
  dataInicio: Date
  dataFimPrevista: Date | null
  dataFimEstimada: Date | null
  concluidaEm: Date
  totalPecas: number
  totalM3: number
  orcamentoReais: number
}

export async function gerarAnaliseConclusao(input: AnaliseConclusaoInput): Promise<string> {
  const duracao = differenceInCalendarDays(input.concluidaEm, input.dataInicio)
  const vsPrazo = input.dataFimPrevista
    ? differenceInCalendarDays(input.dataFimPrevista, input.concluidaEm)
    : null
  const vsEstimativa = input.dataFimEstimada
    ? differenceInCalendarDays(input.dataFimEstimada, input.concluidaEm)
    : null

  const linhaPrazo =
    vsPrazo == null
      ? 'Prazo contratual: não definido'
      : vsPrazo >= 0
      ? `Concluída ${vsPrazo} dia(s) ANTES do prazo contratual (${formatDateShort(input.dataFimPrevista!)})`
      : `Concluída ${Math.abs(vsPrazo)} dia(s) DEPOIS do prazo contratual (${formatDateShort(input.dataFimPrevista!)}) — ATRASADA`
  const linhaEstimativa =
    vsEstimativa == null
      ? 'Previsão do sistema: não havia'
      : vsEstimativa >= 0
      ? `Terminou ${vsEstimativa} dia(s) antes da previsão do sistema (${formatDateShort(input.dataFimEstimada!)})`
      : `Terminou ${Math.abs(vsEstimativa)} dia(s) depois da previsão do sistema (${formatDateShort(input.dataFimEstimada!)})`

  const prompt = `Você é um especialista sênior em obras de pré-moldados de concreto. Esta obra foi CONCLUÍDA. Faça uma análise pós-conclusão concisa em português brasileiro.

DADOS DA OBRA CONCLUÍDA:
- Nome: ${input.nome}
- Início: ${formatDateShort(input.dataInicio)}
- Conclusão real: ${formatDateShort(input.concluidaEm)} (duração total: ${duracao} dias)
- ${linhaPrazo}
- ${linhaEstimativa}
- Total de peças: ${input.totalPecas}
- Volume: ${formatM3(input.totalM3)}
- Orçamento: ${formatCurrency(input.orcamentoReais)}

Forneça em formato de tópicos curtos (máx 150 palavras total):
**Resultado do Prazo:** (foi adiantada, no prazo ou atrasada; quantos dias e o que isso significa)
**Previsão vs Real:** (a previsão do sistema foi precisa, otimista ou pessimista?)
**Lições para Próximas Obras:** (2-3 recomendações concretas com base neste resultado)`

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 400,
    temperature: 0.4,
  })

  return completion.choices[0]?.message?.content ?? 'Análise indisponível.'
}
