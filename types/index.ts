export interface Obra {
  id: string
  nome: string
  dataInicio: string
  dataFimPrevista: string | null
  orcamentoM3: number
  orcamentoReais: number
  status: 'em_andamento' | 'concluida' | 'atrasada'
  concluidaEm?: string | null
  analiseIA?: string | null
  analiseIAEm?: string | null
  createdAt: string
  updatedAt: string
  pecas: Peca[]
  previsoes: PrevisaoEtapa[]
}

export interface Peca {
  id: string
  obraId: string
  secao?: string | null
  tipo: string
  comprimento: number
  largura: number
  volume?: number | null
  quantidade: number
}

export interface PrevisaoEtapa {
  id: string
  obraId: string
  etapa: string
  etapaLabel: string
  dataInicio: string
  dataFim: string
  diasEstimados: number
  taxaUtilizada: number
  observacoes?: string | null
}

export interface ObraFormData {
  nome: string
  dataInicio: string
  dataFimPrevista: string // vazio ('') = sem prazo final definido
  orcamentoM3: number
  orcamentoReais: number
  pecas: PecaFormData[]
}

export interface PecaFormData {
  secao?: string | null
  tipo: string
  comprimento: number
  largura: number
  volume?: number | null
  quantidade: number
}

export type AnexoCategoria = 'contrato' | 'projeto' | 'outro'

export interface Anexo {
  id: string
  obraId: string
  nome: string
  categoria: string
  path: string
  url: string
  mimeType?: string | null
  tamanho?: number | null
  createdAt: string
}

export type Viabilidade = 'viavel' | 'risco' | 'inviavel'

export interface PrevisaoResult {
  obra: Obra
  previsoes: PrevisaoEtapa[]
  dataFimEstimada: string
  // null quando a obra não tem prazo final definido (sem avaliação de viabilidade)
  viabilidade: Viabilidade | null
  percentualRisco: number
  totalPecas: number
  totalM3: number
  // null quando não há prazo final definido
  diasRestantes: number | null
  diasEstimados: number
}

export type EtapaKey =
  | 'projeto'
  | 'corte'
  | 'armacao'
  | 'forma'
  | 'concretagem'
  | 'acabamento'
  | 'expedicao'
  | 'montagem'

export const ETAPA_CORES: Record<string, string> = {
  projeto: '#8B5CF6',
  corte: '#F59E0B',
  armacao: '#EF4444',
  forma: '#3B82F6',
  concretagem: '#06B6D4',
  acabamento: '#10B981',
  expedicao: '#F97316',
  montagem: '#1D4ED8',
}

export const ETAPA_ICONES: Record<string, string> = {
  projeto: '📐',
  corte: '✂️',
  armacao: '🔩',
  forma: '📦',
  concretagem: '🏗️',
  acabamento: '✨',
  expedicao: '🚛',
  montagem: '🏛️',
}
