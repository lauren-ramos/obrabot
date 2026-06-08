import Groq from 'groq-sdk'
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

PEÇAS:
${input.pecas.map((p) => `• ${p.tipo}: ${p.quantidade}un (${p.comprimento}m × ${p.largura}m)`).join('\n')}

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
