'use client'

import { useState } from 'react'
import { FileDown, FileSpreadsheet, Loader2 } from 'lucide-react'
import { formatDateShort, formatCurrency, formatM3, getViabilidadeLabel } from '@/lib/utils'
import type { PrevisaoResult } from '@/types'

// A fonte padrão do jsPDF (Helvetica/WinAnsi) não tem alguns símbolos Unicode
// usados nas observações (ex.: a seta "→"), que viram "!" e ainda bagunçam a
// medição de largura do autoTable. Troca por equivalentes ASCII antes de imprimir.
const pdfText = (s: unknown): string =>
  String(s ?? '')
    .replace(/[→⟶]/g, '->')
    .replace(/[≤]/g, '<=')
    .replace(/[≥]/g, '>=')

export default function ExportButtons({ resultado }: { resultado: PrevisaoResult }) {
  const [loadingPdf,  setLoadingPdf]  = useState(false)
  const [loadingXlsx, setLoadingXlsx] = useState(false)

  const handleExportPDF = async () => {
    setLoadingPdf(true)
    try {
      const { default: jsPDF } = await import('jspdf')
      // jspdf-autotable é um plugin: importar como side-effect patcha jsPDF.prototype
      await import('jspdf-autotable')
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const autoTable = (doc as any).autoTable.bind(doc)

      // Cabeçalho
      doc.setFillColor(15, 23, 42)
      doc.rect(0, 0, 210, 40, 'F')
      doc.setTextColor(249, 115, 22)
      doc.setFontSize(22)
      doc.setFont('helvetica', 'bold')
      doc.text('PreviObra IA', 14, 18)
      doc.setFontSize(10)
      doc.setTextColor(148, 163, 184)
      doc.setFont('helvetica', 'normal')
      doc.text('Previsão de Encerramento de Obra', 14, 27)
      doc.text(`Gerado em ${formatDateShort(new Date().toISOString())}`, 14, 34)

      // Dados da obra
      doc.setTextColor(15, 23, 42)
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.text(resultado.obra.nome, 14, 52)
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(100, 116, 139)
      doc.text(`Início: ${formatDateShort(resultado.obra.dataInicio)}`, 14, 60)
      doc.text(`Prazo: ${resultado.obra.dataFimPrevista ? formatDateShort(resultado.obra.dataFimPrevista) : '—'}`, 80, 60)
      doc.text(`Orçamento: ${formatCurrency(resultado.obra.orcamentoReais)}`, 150, 60)
      doc.text(`Volume: ${formatM3(resultado.totalM3)}`, 14, 67)
      doc.text(`Total de Peças: ${resultado.totalPecas}`, 80, 67)
      doc.text(`Viabilidade: ${resultado.viabilidade ? getViabilidadeLabel(resultado.viabilidade) : '—'}`, 150, 67)

      // Tabela etapas
      autoTable({
        startY: 76,
        head: [['Etapa', 'Início', 'Fim', 'Dias', 'Taxa (un/dia)', 'Observação']],
        body: resultado.previsoes.map(p => [
          p.etapaLabel,
          formatDateShort(p.dataInicio),
          formatDateShort(p.dataFim),
          p.diasEstimados,
          p.taxaUtilizada > 0 ? Math.round(p.taxaUtilizada * 10) / 10 : '-',
          pdfText(p.observacoes ?? '-'),
        ]),
        headStyles:          { fillColor: [249, 115, 22], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles:  { fillColor: [241, 245, 249] },
        styles:              { fontSize: 9, cellPadding: 3 },
        columnStyles:        { 3: { halign: 'center' }, 4: { halign: 'center' } },
      })

      // Tabela peças
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const finalY = (doc as any).lastAutoTable.finalY + 10
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text('Peças da Obra', 14, finalY)

      autoTable({
        startY: finalY + 4,
        head: [['Seção', 'Tipo', 'Comprimento (m)', 'Largura (m)', 'Volume (m³)', 'Quantidade']],
        body: resultado.obra.pecas.map(p => [
          p.secao ?? '-', p.tipo, p.comprimento.toFixed(2), p.largura.toFixed(2),
          p.volume != null ? p.volume.toFixed(3) : '-', p.quantidade,
        ]),
        headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
        styles:     { fontSize: 9, cellPadding: 3 },
      })

      // Rodapé
      const pages = doc.getNumberOfPages()
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i)
        doc.setFontSize(8)
        doc.setTextColor(148, 163, 184)
        doc.text(`PreviObra IA · Página ${i}/${pages}`, 14, 290)
      }

      doc.save(`previobra-${resultado.obra.nome.replace(/\s+/g, '-')}.pdf`)
    } catch (err) {
      console.error('PDF error:', err)
      alert('Erro ao gerar PDF. Verifique o console para detalhes.')
    } finally {
      setLoadingPdf(false)
    }
  }

  const handleExportXLSX = async () => {
    setLoadingXlsx(true)
    try {
      const XLSX = await import('xlsx')
      const wb   = XLSX.utils.book_new()

      const wsResumo = XLSX.utils.aoa_to_sheet([
        ['PREVIOBRA IA - Previsão de Encerramento de Obra'], [],
        ['Obra',            resultado.obra.nome],
        ['Data de Início',  formatDateShort(resultado.obra.dataInicio)],
        ['Prazo Previsto',  resultado.obra.dataFimPrevista ? formatDateShort(resultado.obra.dataFimPrevista) : '—'],
        ['Fim Estimado',    formatDateShort(resultado.dataFimEstimada)],
        ['Orçamento (m³)',  resultado.totalM3],
        ['Orçamento (R$)',  resultado.obra.orcamentoReais],
        ['Total de Peças',  resultado.totalPecas],
        ['Dias Estimados',  resultado.diasEstimados],
        ['Viabilidade',     resultado.viabilidade ? getViabilidadeLabel(resultado.viabilidade) : '—'],
      ])
      wsResumo['!cols'] = [{ wch: 20 }, { wch: 30 }]
      XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo')

      const wsPrevisao = XLSX.utils.aoa_to_sheet([
        ['Etapa', 'Início', 'Fim', 'Dias Estimados', 'Taxa (un/dia)', 'Observação'],
        ...resultado.previsoes.map(p => [
          p.etapaLabel, formatDateShort(p.dataInicio), formatDateShort(p.dataFim),
          p.diasEstimados, p.taxaUtilizada, p.observacoes ?? '',
        ]),
      ])
      wsPrevisao['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 40 }]
      XLSX.utils.book_append_sheet(wb, wsPrevisao, 'Previsões por Etapa')

      const wsPecas = XLSX.utils.aoa_to_sheet([
        ['Seção', 'Tipo', 'Comprimento (m)', 'Largura (m)', 'Volume (m³)', 'Quantidade'],
        ...resultado.obra.pecas.map(p => [p.secao ?? '', p.tipo, p.comprimento, p.largura, p.volume ?? '', p.quantidade]),
      ])
      wsPecas['!cols'] = [{ wch: 18 }, { wch: 20 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 12 }]
      XLSX.utils.book_append_sheet(wb, wsPecas, 'Peças')

      XLSX.writeFile(wb, `previobra-${resultado.obra.nome.replace(/\s+/g, '-')}.xlsx`)
    } catch (err) {
      console.error('XLSX error:', err)
      alert('Erro ao gerar Excel.')
    } finally {
      setLoadingXlsx(false)
    }
  }

  return (
    <div className="flex gap-2 flex-wrap">
      <button
        onClick={handleExportPDF}
        disabled={loadingPdf}
        className="flex items-center gap-2 px-4 py-2 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-xl text-sm font-medium transition-all disabled:opacity-50 btn-press"
      >
        {loadingPdf ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
        Baixar PDF
      </button>
      <button
        onClick={handleExportXLSX}
        disabled={loadingXlsx}
        className="flex items-center gap-2 px-4 py-2 bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/30 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-500/20 rounded-xl text-sm font-medium transition-all disabled:opacity-50 btn-press"
      >
        {loadingXlsx ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />}
        Baixar Excel
      </button>
    </div>
  )
}
