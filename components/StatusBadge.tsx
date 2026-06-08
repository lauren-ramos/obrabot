import { cn } from '@/lib/utils'
import {
  getViabilidadeBg,
  getViabilidadeLabel,
  getStatusBg,
  getStatusLabel,
} from '@/lib/utils'

export function ViabilidadeBadge({ value }: { value: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border',
        getViabilidadeBg(value)
      )}
    >
      <span
        className={cn(
          'w-1.5 h-1.5 rounded-full',
          value === 'viavel' ? 'bg-green-400' : value === 'risco' ? 'bg-yellow-400' : 'bg-red-400'
        )}
      />
      {getViabilidadeLabel(value)}
    </span>
  )
}

export function StatusBadge({ value }: { value: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border',
        getStatusBg(value)
      )}
    >
      {getStatusLabel(value)}
    </span>
  )
}
