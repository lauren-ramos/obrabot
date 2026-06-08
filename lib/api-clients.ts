const PLANNIX_URL =
  'http://179.124.195.91:1890/ADM_PreInfra/api/bi/informacaoGlobalPeca?somenteAtivas=true'
const PROGRAMACAO_URL = 'https://programacao-de-fabrica.vercel.app/api/quadro'
const MONTAGEM_URL = 'https://rdo-five.vercel.app/api/exportar-rdos'

async function safeFetch(url: string): Promise<unknown> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    clearTimeout(timeout)
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function fetchPlannix(): Promise<unknown> {
  return safeFetch(PLANNIX_URL)
}

export async function fetchProgramacao(): Promise<unknown> {
  return safeFetch(PROGRAMACAO_URL)
}

export async function fetchMontagem(): Promise<unknown> {
  return safeFetch(MONTAGEM_URL)
}

export async function fetchAllExternalData() {
  const [plannix, programacao, montagem] = await Promise.all([
    fetchPlannix(),
    fetchProgramacao(),
    fetchMontagem(),
  ])
  return { plannix, programacao, montagem }
}
