import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// As datas da obra são date-only gravadas à meia-noite UTC. Formatamos pelos
// componentes UTC (reinterpretados como dia local) para que o dia-calendário
// exibido seja o mesmo gravado, sem o recuo de 1 dia em fusos negativos (UTC-3).
function asUTCDay(date: string | Date): Date {
  const d = typeof date === 'string' ? parseISO(date) : date
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

export function formatDate(date: string | Date): string {
  return format(asUTCDay(date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
}

export function formatDateShort(date: string | Date): string {
  return format(asUTCDay(date), 'dd/MM/yyyy')
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatM3(value: number): string {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³`
}

export function getViabilidadeLabel(v: string): string {
  const map: Record<string, string> = {
    viavel: 'Viável',
    risco: 'Com Risco',
    inviavel: 'Inviável',
  }
  return map[v] ?? v
}

export function getViabilidadeColor(v: string): string {
  const map: Record<string, string> = {
    viavel: 'text-green-400',
    risco: 'text-yellow-400',
    inviavel: 'text-red-400',
  }
  return map[v] ?? 'text-gray-400'
}

export function getViabilidadeBg(v: string): string {
  const map: Record<string, string> = {
    viavel: 'bg-green-500/20 text-black-300 border-green-500/30',
    risco: 'bg-yellow-500/20 text-black-300 border-yellow-500/30',
    inviavel: 'bg-red-500/20 text-black-300 border-red-500/30',
  }
  return map[v] ?? 'bg-gray-500/20 text-black-300'
}

export function getStatusBg(s: string): string {
  const map: Record<string, string> = {
    em_andamento: 'bg-blue-500/20 text-black-300 border-blue-500/30',
    concluida: 'bg-green-500/20 text-black-300 border-green-500/30',
    atrasada: 'bg-red-500/20 text-black-300 border-red-500/30',
  }
  return map[s] ?? 'bg-gray-500/20 text-gray-300'
}

export function getStatusLabel(s: string): string {
  const map: Record<string, string> = {
    em_andamento: 'Em Andamento',
    concluida: 'Concluída',
    atrasada: 'Atrasada',
  }
  return map[s] ?? s
}
