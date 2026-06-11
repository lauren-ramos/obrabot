'use client'

import { useState, useRef } from 'react'
import {
  PlusCircle, Trash2, Loader2, ChevronRight,
  Building2, Calendar, DollarSign, Ruler, Hash, Layers,
  CheckCircle2, Sparkles, FileUp,
} from 'lucide-react'
import type { ObraFormData, PecaFormData, PrevisaoResult } from '@/types'
import PrevisaoView from '@/components/PrevisaoView'

const TIPOS = ['Caixa', 'Canaleta', 'Contenção', 'Duto',  'Escada','Laje', 'Meio-fio', 'Mourão', 'Painel','Passeio', 'Pilar', 'Piscina', 'Sapata', 'Tampa','Viga', 'Viga Calha', 'Viga Protendida', 'Outro']
const PECA0: PecaFormData = { secao: '', tipo: '', comprimento: 0, largura: 0, volume: 0, quantidade: 1 }

const inp = 'w-full bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500/60 transition-all duration-200'
const inpSm = 'bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-white/10 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500/60 transition-all duration-200'
const lbl = 'flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 mb-1.5 font-medium'

const STEPS = [
  { n: 1, label: 'Dados da Obra', icon: Building2 },
  { n: 2, label: 'Peças',         icon: Layers },
  { n: 3, label: 'Previsão',      icon: CheckCircle2 },
]

export default function NovaObraForm() {
  const [step,       setStep]       = useState(1)
  const [loading,    setLoading]    = useState(false)
  const [resultado,  setResultado]  = useState<PrevisaoResult | null>(null)
  const [erro,       setErro]       = useState('')
  const [form, setForm] = useState<ObraFormData>({
    nome: '', dataInicio: '', dataFimPrevista: '',
    orcamentoM3: 0, orcamentoReais: 0, pecas: [{ ...PECA0 }],
  })

  const [importando, setImportando] = useState(false)
  const [importMsg,  setImportMsg]  = useState('')
  const [importErro, setImportErro] = useState('')
  const importRef = useRef<HTMLInputElement>(null)
  const [importFile,      setImportFile]      = useState<File | null>(null)
  const [importCategoria, setImportCategoria] = useState('outro')

  const [customTipo, setCustomTipo] = useState<Set<number>>(new Set())
  const setCustom = (i: number, on: boolean) =>
    setCustomTipo(prev => { const s = new Set(prev); on ? s.add(i) : s.delete(i); return s })

  const upd = (f: keyof ObraFormData, v: unknown) => setForm(x => ({ ...x, [f]: v }))
  const addPeca   = () => setForm(x => ({ ...x, pecas: [...x.pecas, { ...PECA0 }] }))
  const delPeca   = (i: number) => {
    setForm(x => ({ ...x, pecas: x.pecas.filter((_, j) => j !== i) }))
    setCustomTipo(prev => {
      const s = new Set<number>()
      prev.forEach(idx => { if (idx < i) s.add(idx); else if (idx > i) s.add(idx - 1) })
      return s
    })
  }
  const updPeca   = (i: number, f: keyof PecaFormData, v: string | number) =>
    setForm(x => { const p = [...x.pecas]; p[i] = { ...p[i], [f]: v }; return { ...x, pecas: p } })
  const onTipo    = (i: number, val: string) => {
    if (val === 'Outro') { setCustom(i, true); updPeca(i, 'tipo', '') }
    else { setCustom(i, false); updPeca(i, 'tipo', val) }
  }

  async function handleImport(file: File) {
    setImportErro(''); setImportMsg(''); setImportando(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await fetch('/api/ai/extrair', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao analisar o arquivo')

      type PI = { secao?: string; tipo?: string; comprimento?: number; largura?: number; volume?: number | null; quantidade?: number }
      const pecas: PecaFormData[] = ((data.pecas as PI[]) || []).map((p) => ({
        secao: p.secao ?? '', tipo: p.tipo ?? '',
        comprimento: p.comprimento ?? 0, largura: p.largura ?? 0,
        volume: p.volume ?? 0, quantidade: p.quantidade ?? 1,
      }))
      const novoCustom = new Set<number>()
      pecas.forEach((p, i) => { if (p.tipo && !TIPOS.includes(p.tipo)) novoCustom.add(i) })
      setCustomTipo(novoCustom)

      // Orçamento só entra automaticamente se o documento for contrato.
      const ehContrato = data.categoria === 'contrato'
      setForm((x) => ({
        ...x,
        nome:            data.nome || x.nome,
        dataInicio:      data.dataInicio || x.dataInicio,
        dataFimPrevista: data.dataFimPrevista || x.dataFimPrevista,
        orcamentoM3:     ehContrato ? (data.orcamentoM3 ?? x.orcamentoM3) : x.orcamentoM3,
        orcamentoReais:  ehContrato ? (data.orcamentoReais ?? x.orcamentoReais) : x.orcamentoReais,
        pecas:           pecas.length ? pecas : x.pecas,
      }))

      setImportFile(file)
      setImportCategoria(data.categoria || 'outro')

      const campos: string[] = []
      if (data.nome) campos.push('nome')
      if (data.dataInicio || data.dataFimPrevista) campos.push('datas')
      if (ehContrato && (data.orcamentoM3 || data.orcamentoReais)) campos.push('orçamento')
      const tipoDoc = data.categoria && data.categoria !== 'outro' ? ` · doc: ${data.categoria}` : ''
      const doc = data.documento as { total?: number; unidade?: string } | undefined
      const totalQtd = pecas.reduce((s, p) => s + (p.quantidade || 0), 0)
      const cont = doc?.total ? ` · ${doc.total} ${doc.unidade} analisada(s)` : ''
      setImportMsg(`Importado: ${totalQtd} peça(s) em ${pecas.length} tipo(s)${cont}${campos.length ? ' · ' + campos.join(', ') : ''}${tipoDoc}. O arquivo será anexado à obra. Revise os dados antes de gerar.`)
    } catch (e) {
      setImportErro(e instanceof Error ? e.message : 'Erro ao importar arquivo')
    } finally {
      setImportando(false)
      if (importRef.current) importRef.current.value = ''
    }
  }

  const ok1 = form.nome && form.dataInicio && form.orcamentoM3 > 0
  const pecaInvalida = (p: PecaFormData) =>
    !p.tipo || p.comprimento <= 0 || p.largura <= 0 || p.quantidade <= 0
  const invalidas = form.pecas.reduce<number[]>((acc, p, i) => {
    if (pecaInvalida(p)) acc.push(i)
    return acc
  }, [])
  const ok2 = invalidas.length === 0

  async function submit() {
    setErro(''); setLoading(true)
    try {
      const res  = await fetch('/api/previsao', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao calcular')

      // Anexo é melhor-esforço: falha não bloqueia a previsão.
      const obraId = data?.obra?.id
      if (importFile && obraId) {
        try {
          const fd = new FormData()
          fd.append('file', importFile)
          fd.append('categoria', importCategoria)
          await fetch(`/api/obras/${obraId}/anexos`, { method: 'POST', body: fd })
        } catch (e) {
          console.error('[anexar arquivo importado]', e)
        }
      }

      setResultado(data); setStep(3)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro desconhecido')
    } finally { setLoading(false) }
  }

  function reset() {
    setStep(1); setResultado(null); setErro('')
    setImportFile(null); setImportCategoria('outro'); setImportMsg(''); setImportErro('')
    setForm({ nome: '', dataInicio: '', dataFimPrevista: '', orcamentoM3: 0, orcamentoReais: 0, pecas: [{ ...PECA0 }] })
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* ── Stepper ─────────────────────────────────────────────────── */}
      {step < 3 && (
        <div className="flex items-center gap-2 animate-fade-up justify-center">
          {STEPS.map((s, idx) => (
            <div key={s.n} className="flex items-center gap-2 flex-1">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-all duration-300 ${
                step > s.n  ? 'bg-green-500 text-white scale-95'
                : step === s.n ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30 scale-100'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-500 scale-90'
              }`}>
                {step > s.n ? <CheckCircle2 size={14} /> : s.n}
              </div>
              <span className={`text-sm font-medium transition-colors duration-300 ${step === s.n ? '' : 'hidden sm:inline'} ${step >= s.n ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                {s.label}
              </span>
              {idx < STEPS.length - 1 && (
                <div className="flex-1 h-px mx-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div className="h-full bg-orange-500 transition-all duration-500" style={{ width: step > idx + 1 ? '100%' : '0%' }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Step 1 ──────────────────────────────────────────────────── */}
      {step === 1 && (
        <div className="animate-scale-in bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-500/10 flex items-center justify-center">
              <Building2 size={18} className="text-orange-500" />
            </div>
            <h2 className="text-slate-900 dark:text-white font-semibold text-lg">Dados da Obra</h2>
          </div>

          {/* Importar com IA */}
          <div className="relative overflow-hidden rounded-xl border border-violet-200 dark:border-violet-500/20 bg-gradient-to-br from-violet-50 to-blue-50 dark:from-violet-500/10 dark:to-blue-600/10 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={15} className="text-violet-500" />
              <p className="text-sm font-semibold text-slate-800 dark:text-white">Preencher com IA</p>
              <span className="text-[10px] text-violet-600 dark:text-violet-300 bg-violet-100 dark:bg-violet-500/10 px-1.5 py-0.5 rounded-full">Groq</span>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Envie uma planilha (Excel/CSV) ou PDF com a lista de peças — a IA extrai e preenche o formulário.
            </p>
            <input
              ref={importRef} type="file" className="hidden"
              accept=".xlsx,.xls,.csv,.pdf"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleImport(f) }}
            />
            <button
              type="button" onClick={() => importRef.current?.click()} disabled={importando}
              className="flex items-center gap-2 px-4 py-2 bg-violet-500 hover:bg-violet-600 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition-all shadow-sm shadow-violet-500/20 btn-press"
            >
              {importando ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />}
              {importando ? 'Analisando arquivo…' : 'Importar arquivo'}
            </button>
            {importMsg && (
              <p className="mt-2 text-xs text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-lg px-3 py-2">
                {importMsg}
              </p>
            )}
            {importErro && (
              <p className="mt-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-lg px-3 py-2">
                {importErro}
              </p>
            )}
          </div>

          <div>
            <label className={lbl}><Building2 size={13} className="text-orange-500" /> Nome da Obra *</label>
            <input type="text" placeholder="Ex: Galpão Industrial Norte" value={form.nome}
              onChange={e => upd('nome', e.target.value)} className={inp} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={lbl}><Calendar size={13} className="text-blue-500" /> Data de Início *</label>
              <input type="date" value={form.dataInicio} onChange={e => upd('dataInicio', e.target.value)} className={inp} />
            </div>
            <div>
              <label className={lbl}><Calendar size={13} className="text-orange-500" /> Prazo Final <span className="text-slate-400 font-normal">(opcional)</span></label>
              <input type="date" value={form.dataFimPrevista} min={form.dataInicio}
                onChange={e => upd('dataFimPrevista', e.target.value)} className={inp} />
              <p className="text-[11px] text-slate-400 mt-1">Sem prazo, mostramos só a previsão final estimada (sem viabilidade).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={lbl}><Ruler size={13} className="text-violet-500" /> Orçamento em m³ *</label>
              <input type="number" placeholder="0.00" min="0" step="0.01" value={form.orcamentoM3 || ''}
                onChange={e => upd('orcamentoM3', parseFloat(e.target.value) || 0)} className={inp} />
            </div>
            <div>
              <label className={lbl}><DollarSign size={13} className="text-green-500" /> Orçamento em R$ *</label>
              <input type="number" placeholder="0.00" min="0" step="0.01" value={form.orcamentoReais || ''}
                onChange={e => upd('orcamentoReais', parseFloat(e.target.value) || 0)} className={inp} />
            </div>
          </div>

          <button
            onClick={() => setStep(2)} disabled={!ok1}
            className="w-full flex items-center justify-center gap-2 py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 text-white font-semibold rounded-xl transition-all shadow-md shadow-orange-500/20 btn-press"
          >
            Próximo: Peças <ChevronRight size={18} />
          </button>
        </div>
      )}

      {/* ── Step 2 ──────────────────────────────────────────────────── */}
      {step === 2 && (
        <div className="animate-scale-in bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-white/5 rounded-2xl p-6 space-y-5">

          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-500/10 flex items-center justify-center">
                <Layers size={18} className="text-blue-500" />
              </div>
              <div>
                <h2 className="text-slate-900 dark:text-white font-semibold text-lg leading-tight">Peças da Obra</h2>
                <p className="text-slate-400 text-xs">Informe dimensões e quantidade de cada peça</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 px-3 py-1.5 rounded-xl">
                {form.pecas.reduce((s, p) => s + (p.quantidade || 0), 0)} peças
              </span>
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
                {form.pecas.length} {form.pecas.length === 1 ? 'tipo' : 'tipos'}
              </span>
            </div>
          </div>

          {/* Cards de peças */}
          <div className="space-y-3">
            {form.pecas.map((peca, i) => (
              <div
                key={i}
                className={`animate-fade-up relative bg-slate-50 dark:bg-[#0F172A] border rounded-xl p-4 transition-all ${
                  pecaInvalida(peca)
                    ? 'border-red-300 dark:border-red-500/40'
                    : 'border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10'
                }`}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                {/* Número da peça + botão delete */}
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    <div className="w-5 h-5 rounded-md bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      {i + 1}
                    </div>
                    Peça
                  </span>
                  <button
                    onClick={() => delPeca(i)}
                    disabled={form.pecas.length === 1}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 disabled:opacity-20 disabled:cursor-not-allowed transition-colors px-2 py-1 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg btn-press"
                  >
                    <Trash2 size={12} /> Remover
                  </button>
                </div>

                {/* Seção + Tipo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Tipo de Peça *
                    </label>
                    {customTipo.has(i) ? (
                      <div className="flex gap-2">
                        <input
                          type="text" placeholder="Digite o tipo da peça…" autoFocus
                          value={peca.tipo}
                          onChange={e => updPeca(i, 'tipo', e.target.value)}
                          className={inpSm + ' w-full'}
                        />
                        <button
                          type="button"
                          onClick={() => { setCustom(i, false); updPeca(i, 'tipo', '') }}
                          className="flex-shrink-0 px-3 rounded-xl border border-slate-300 dark:border-white/10 text-xs text-slate-500 hover:text-orange-500 hover:border-orange-400 transition-all btn-press"
                          title="Voltar à lista de tipos"
                        >
                          Lista
                        </button>
                      </div>
                    ) : (
                      <select
                        value={peca.tipo}
                        onChange={e => onTipo(i, e.target.value)}
                        className={inpSm + ' w-full'}
                      >
                        <option value="">Selecione o tipo…</option>
                        {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Seção
                    </label>
                    <input
                      type="text" placeholder="Ex: Bloco A, Térreo…"
                      value={peca.secao ?? ''}
                      onChange={e => updPeca(i, 'secao', e.target.value)}
                      className={inpSm + ' w-full'}
                    />
                  </div>
                </div>

                {/* Dimensões + Qtd em linha */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Comprimento (m) *
                    </label>
                    <input
                      type="number" placeholder="0.00" min="0" step="0.01"
                      value={peca.comprimento || ''}
                      onChange={e => updPeca(i, 'comprimento', parseFloat(e.target.value) || 0)}
                      className={inpSm + ' w-full'}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Largura (m) *
                    </label>
                    <input
                      type="number" placeholder="0.00" min="0" step="0.01"
                      value={peca.largura || ''}
                      onChange={e => updPeca(i, 'largura', parseFloat(e.target.value) || 0)}
                      className={inpSm + ' w-full'}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Volume teórico (m) *
                    </label>
                    <input
                      type="number" placeholder="0.00" min="0" step="0.01"
                      value={peca.volume || ''}
                      onChange={e => updPeca(i, 'volume', parseFloat(e.target.value) || 0)}
                      className={inpSm + ' w-full'}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
                      Quantidade *
                    </label>
                    <input
                      type="number" placeholder="1" min="1"
                      value={peca.quantidade || ''}
                      onChange={e => updPeca(i, 'quantidade', parseInt(e.target.value) || 0)}
                      className={inpSm + ' w-full'}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Adicionar peça */}
          <button
            onClick={addPeca}
            className="w-full flex items-center justify-center gap-2 py-2.5 border-2 border-dashed border-slate-200 dark:border-white/10 hover:border-orange-400 dark:hover:border-orange-500/50 text-slate-400 hover:text-orange-500 rounded-xl transition-all text-sm font-medium btn-press"
          >
            <PlusCircle size={16} /> Adicionar outra peça
          </button>

          {!ok2 && (
            <p className="animate-scale-in text-amber-700 dark:text-amber-300 text-sm bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl px-4 py-3">
              {invalidas.length} peça{invalidas.length !== 1 ? 's' : ''} com campos obrigatórios
              incompletos (tipo, comprimento, largura ou quantidade):{' '}
              {invalidas.slice(0, 10).map(i => `#${i + 1}`).join(', ')}
              {invalidas.length > 10 ? '…' : ''}. Corrija ou remova para gerar a previsão.
            </p>
          )}

          {erro && (
            <p className="animate-scale-in text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl px-4 py-3">
              {erro}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <button
              onClick={() => setStep(1)}
              className="flex-1 py-3 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 font-semibold rounded-xl transition-all btn-press"
            >
              Voltar
            </button>
            <button
              onClick={submit} disabled={!ok2 || loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 text-white font-semibold rounded-xl transition-all shadow-md shadow-orange-500/20 btn-press"
            >
              {loading
                ? <><Loader2 size={18} className="animate-spin" /> Calculando…</>
                : <>Gerar Previsão <ChevronRight size={18} /></>
              }
            </button>
          </div>
        </div>
      )}

      {/* ── Step 3 ──────────────────────────────────────────────────── */}
      {step === 3 && resultado && (
        <div className="animate-fade-up">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={20} className="text-green-500 animate-bounce-in" />
              <h2 className="text-slate-900 dark:text-white font-semibold text-xl">Previsão Gerada</h2>
            </div>
            <button onClick={reset} className="text-sm text-orange-500 hover:text-orange-600 transition-colors font-medium btn-press">
              + Nova Previsão
            </button>
          </div>
          <PrevisaoView resultado={resultado} />
        </div>
      )}
    </div>
  )
}
