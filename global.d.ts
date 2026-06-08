// Declarações de módulos para imports de CSS no Next.js
declare module '*.css' {
  const content: Record<string, string>
  export default content
}

// pdf-parse não traz tipos; usamos o subpath p/ evitar o harness de debug do index
declare module 'pdf-parse/lib/pdf-parse.js' {
  interface PDFData { text: string; numpages: number; info: unknown }
  function pdf(dataBuffer: Buffer): Promise<PDFData>
  export default pdf
}
