import NovaObraForm from '@/components/NovaObraForm'
import { PlusCircle } from 'lucide-react'

export default function NovaObraPage() {
  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 flex items-center justify-center">
            <PlusCircle size={18} className="text-orange-500" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Nova Previsão</h1>
        </div>
        <p className="text-slate-500 text-sm ml-12">
          Preencha os dados da obra para obter a estimativa de cada etapa.
        </p>
      </div>
      <NovaObraForm />
    </div>
  )
}
